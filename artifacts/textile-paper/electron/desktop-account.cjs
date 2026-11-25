const { app, safeStorage, shell, dialog } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');

const sessionPath = () => path.join(app.getPath('userData'), 'online-account.bin');
const settingsPath = () => path.join(app.getPath('userData'), 'account-workspaces.json');
const loginPage = path.join(__dirname, 'sign-in.html');
let activeSession = null;
let pendingServer = null;
let pendingTimer = null;
let errorMessage = '';
let serviceUrl = '';

function readSettings() {
  if (!fs.existsSync(settingsPath())) return { everSignedIn: false, accounts: {} };
  const value = JSON.parse(fs.readFileSync(settingsPath(), 'utf8'));
  if (!value || typeof value.accounts !== 'object') throw new Error('Workspace settings could not be read. No paper data was changed.');
  return value;
}

function writeSettings(settings) {
  fs.mkdirSync(app.getPath('userData'), { recursive: true });
  fs.writeFileSync(`${settingsPath()}.tmp`, JSON.stringify(settings), { mode: 0o600 });
  fs.renameSync(`${settingsPath()}.tmp`, settingsPath());
}

function loadServiceUrl() {
  const configPath = path.join(__dirname, 'online-config.json');
  if (!fs.existsSync(configPath)) return '';
  const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  const url = new URL(config.accountUrl);
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.pathname !== '/'
    || url.hostname.endsWith('.replit.dev')) {
    throw new Error('Configure a permanent HTTPS account service, not a development preview.');
  }
  return url.origin;
}

function saveSession(session) {
  if (!safeStorage.isEncryptionAvailable()) throw new Error('Windows secure credential storage is unavailable. Your password was not saved.');
  const bytes = safeStorage.encryptString(JSON.stringify(session));
  fs.mkdirSync(app.getPath('userData'), { recursive: true });
  fs.writeFileSync(`${sessionPath()}.tmp`, bytes, { mode: 0o600 });
  fs.renameSync(`${sessionPath()}.tmp`, sessionPath());
}

function readSession() {
  if (!fs.existsSync(sessionPath()) || !safeStorage.isEncryptionAvailable()) return null;
  const value = JSON.parse(safeStorage.decryptString(fs.readFileSync(sessionPath())));
  if (value.serviceUrl !== serviceUrl || !value.user?.id || typeof value.token !== 'string'
    || !Number.isFinite(value.expiresAt) || !Number.isFinite(value.offlineUntil)) return null;
  return value;
}

async function serviceRequest(route, options = {}) {
  const response = await fetch(`${serviceUrl}/api/desktop/${route}`, {
    ...options, signal: AbortSignal.timeout(15_000),
    headers: { 'Content-Type': 'application/json', ...options.headers },
    redirect: 'error',
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(body.error || 'Online sign-in is temporarily unavailable.');
    error.status = response.status;
    throw error;
  }
  if (!body.user?.id || !body.token || !Number.isFinite(body.expiresAt) || !Number.isFinite(body.offlineUntil)) {
    throw new Error('The account service returned an invalid session.');
  }
  return { ...body, serviceUrl };
}

async function windowPartition(window, userId) {
  const settings = readSettings();
  if (!settings.accounts[userId]) {
    const legacyExists = !settings.legacyOwner
      && (fs.existsSync(path.join(app.getPath('userData'), 'Local Storage'))
        || fs.existsSync(path.join(app.getPath('userData'), 'IndexedDB')));
    let legacy = false;
    if (legacyExists) {
      const result = await dialog.showMessageBox(window, {
        type: 'question', title: 'Your existing papers are safe',
        message: 'Do the existing papers on this computer belong to you?',
        detail: 'Link the existing workspace to this account or create a separate workspace. Neither option deletes the existing papers.',
        buttons: ['Link my existing papers', 'Create a separate workspace', 'Go back'],
        defaultId: 2, cancelId: 2,
      });
      if (result.response === 2) return null;
      legacy = result.response === 0;
    }
    const partition = legacy ? 'legacy' : `persist:account-${crypto.createHash('sha256').update(userId).digest('hex').slice(0, 32)}`;
    if (legacy) settings.legacyOwner = userId;
    settings.accounts[userId] = partition;
    settings.everSignedIn = true;
    writeSettings(settings);
  }
  if (settings.accounts[userId] === 'legacy' && settings.legacyOwner !== userId) {
    throw new Error('The old workspace belongs to another account.');
  }
  return settings.accounts[userId];
}

function publicState() {
  return {
    configured: Boolean(serviceUrl),
    user: activeSession?.user ?? null,
    offlineUntil: activeSession?.offlineUntil ?? null,
    error: errorMessage,
    waiting: Boolean(pendingServer),
    everSignedIn: readSettings().everSignedIn,
  };
}

function stopPending() {
  if (pendingTimer) clearTimeout(pendingTimer);
  pendingTimer = null;
  if (pendingServer) pendingServer.close();
  pendingServer = null;
}

async function restore() {
  try {
    serviceUrl = loadServiceUrl();
    if (!serviceUrl) { errorMessage = 'This installer does not have a published account service address configured.'; return null; }
    const saved = readSession();
    if (!saved || saved.expiresAt <= Date.now()) return null;
    try {
      activeSession = await serviceRequest('session', { headers: { Authorization: `Bearer ${saved.token}` } });
      saveSession(activeSession);
      return activeSession;
    } catch (error) {
      if (error.status === 401 || error.status === 403) {
        fs.rmSync(sessionPath(), { force: true });
        errorMessage = 'Sign in to your main account again.';
      } else if (saved.offlineUntil > Date.now()) {
        // A bounded, OS-encrypted offline lease is usable only after a verified online login.
        activeSession = saved;
        return saved;
      } else errorMessage = 'Connect to the internet to verify your sign-in. Your local papers were not deleted.';
    }
  } catch {
    errorMessage = 'Could not read the saved account information. Your papers were not changed.';
  }
  return null;
}

async function startLogin(mode, onComplete, onStateChange) {
  if (!serviceUrl) throw new Error('The published account service has not been configured for this installer.');
  stopPending();
  errorMessage = '';
  const verifier = crypto.randomBytes(32).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  const state = crypto.randomBytes(32).toString('base64url');
  let exchanging = false;
  const server = http.createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const port = server.address()?.port;
    if (req.method !== 'GET' || req.headers.host !== `127.0.0.1:${port}`) { res.writeHead(400); res.end('Invalid callback.'); return; }
    const url = new URL(req.url, `http://127.0.0.1:${port}`);
    if (url.pathname !== '/callback' || url.searchParams.get('state') !== state || !url.searchParams.get('code') || exchanging) {
      res.writeHead(400); res.end('Invalid or expired connection. Please return to Textile Paper Builder.'); return;
    }
    exchanging = true;
    try {
      activeSession = await serviceRequest('exchange', {
        method: 'POST', body: JSON.stringify({ code: url.searchParams.get('code'), verifier }),
      });
      saveSession(activeSession);
      const settings = readSettings();
      settings.everSignedIn = true;
      writeSettings(settings);
      res.end('You are signed in. Return to Textile Paper Builder. You can close this browser tab.');
      stopPending();
      await onComplete(activeSession);
    } catch (error) {
      activeSession = null;
      errorMessage = error.message;
      res.writeHead(503); res.end('Could not complete sign-in. Return to the app and try again.');
      stopPending();
      onStateChange();
    }
  });
  pendingServer = server;
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  }).catch(error => { stopPending(); throw error; });
  const link = new URL(`${serviceUrl}/desktop-connect`);
  link.searchParams.set('challenge', challenge);
  link.searchParams.set('state', state);
  link.searchParams.set('port', String(server.address().port));
  link.searchParams.set('mode', mode === 'signup' ? 'signup' : 'login');
  pendingTimer = setTimeout(() => {
    stopPending(); errorMessage = 'The sign-in link expired. Try again.'; onStateChange();
  }, 5 * 60_000);
  await shell.openExternal(link.href).catch(error => { stopPending(); throw error; });
  onStateChange();
}

function logout() {
  stopPending();
  activeSession = null;
  errorMessage = '';
  fs.rmSync(sessionPath(), { force: true });
}

function leaseIsValid() {
  return Boolean(activeSession && activeSession.expiresAt > Date.now() && activeSession.offlineUntil > Date.now());
}

async function loomShedRequest(method, data) {
  return documentRequest('loom-shed', method, data);
}
async function companyModuleRequest(moduleId, method, data) {
  if (!['matching', 'costing'].includes(moduleId)) return { error: 'Invalid company module.', status: 400 };
  return documentRequest(`modules/${moduleId}`, method, data);
}
async function documentRequest(route, method, data) {
  if (!leaseIsValid() || !serviceUrl) return { error: 'Sign in to your main account again. Local machines remain safe.', status: 401 };
  if (!['GET', 'PUT'].includes(method) || (method === 'PUT' && (typeof data?.content !== 'string'
    || data.content.length > 4000000 || !Number.isSafeInteger(data.expectedRevision) || data.expectedRevision < 0))) {
    return { error: 'Invalid Loom Shed sync request.', status: 400 };
  }
  try {
    const response = await fetch(`${serviceUrl}/api/desktop/${route}`, {
      method, redirect: 'error', signal: AbortSignal.timeout(15000),
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${activeSession.token}` },
      ...(method === 'PUT' ? { body: JSON.stringify({ content: data.content, expectedRevision: data.expectedRevision }) } : {}),
    });
    const result = await response.json();
    // Session credentials stay in the main process, never in the renderer.
    return response.ok ? { copy: result } : { error: result.error || 'Loom Shed sync failed.', status: response.status, code: result.code };
  } catch {
    return { error: 'Cannot reach the account service. Machines are saved on this PC.', status: 0 };
  }
}

module.exports = { loginPage, publicState, restore, startLogin, stopPending, logout, windowPartition, leaseIsValid, loomShedRequest, companyModuleRequest };
