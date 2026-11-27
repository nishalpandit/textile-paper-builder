// Online edition: the published web app supplies authentication and all five
// workspaces. No Node or native-account bridge is exposed to remote content.
const { app, BrowserWindow, shell, dialog, session } = require('electron');
const path = require('node:path');
const { readFileSync } = require('node:fs');

function publishedOrigin(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash
      || url.pathname !== '/' || url.hostname.endsWith('.replit.dev')
      || url.hostname === 'localhost' || url.hostname === '127.0.0.1') {
    throw new Error('A permanent HTTPS application origin is required.');
  }
  return url.origin;
}

function sameOrigin(value, origin) {
  try { return new URL(value).origin === origin; } catch { return false; }
}

async function launch() {
  const origin = publishedOrigin(JSON.parse(readFileSync(path.join(__dirname, 'online-config.json'), 'utf8')).accountUrl);
  // A separate directory preserves every paper and login in older offline installs.
  app.setName('Textile Paper Builder Online');
  app.setPath('userData', path.join(app.getPath('appData'), 'Textile Paper Builder Online'));
  if (!app.requestSingleInstanceLock()) { app.quit(); return; }
  await app.whenReady();
  app.setAppUserModelId('com.textilepaper.builder.online');
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  session.defaultSession.setPermissionCheckHandler(() => false);
  let window;
  let handlingFailure = false;
  async function openWorkspace() {
    if (!window || window.isDestroyed()) return;
    handlingFailure = false;
    try {
      // Always use the current published app rather than an outdated bundled copy.
      await window.loadURL(`${origin}/sign-in`);
    } catch {
      if (handlingFailure || window.isDestroyed()) return;
      handlingFailure = true;
      await window.loadFile(path.join(__dirname, 'online-offline.html'));
    }
  }
  function createWindow() {
    window = new BrowserWindow({
      width: 1440, height: 920, minWidth: 900, minHeight: 640,
      show: false, autoHideMenuBar: true, backgroundColor: '#f4f6f8',
      webPreferences: {
        contextIsolation: true, nodeIntegration: false, sandbox: true,
        webSecurity: true, webviewTag: false, allowRunningInsecureContent: false,
      },
    });
    window.once('ready-to-show', () => window.show());
    window.webContents.on('will-attach-webview', event => event.preventDefault());
    window.webContents.setWindowOpenHandler(({ url }) => {
      // Login and app links within this origin stay in this app. OAuth/external
      // sites use the system browser; they never receive a privileged window.
      if (sameOrigin(url, origin)) void window.loadURL(url).catch(() => openWorkspace());
      else if (url.startsWith('https://')) void shell.openExternal(url).catch(() => {});
      return { action: 'deny' };
    });
    const guardNavigation = (event, url) => {
      if (sameOrigin(url, origin)) return;
      event.preventDefault();
      if (url.startsWith('https://')) void shell.openExternal(url).catch(() => {});
    };
    window.webContents.on('will-navigate', (event, url) => {
      if (window.webContents.getURL().startsWith('file:') && url === `${origin}/sign-in`) {
        event.preventDefault(); void openWorkspace(); return;
      }
      guardNavigation(event, url);
    });
    window.webContents.on('will-redirect', guardNavigation);
    window.on('closed', () => { window = null; });
    void openWorkspace();
  }
  app.on('second-instance', () => {
    if (window && !window.isDestroyed()) {
      if (window.isMinimized()) window.restore();
      window.focus();
    }
  });
  app.on('activate', () => { if (!window) createWindow(); });
  app.on('window-all-closed', () => app.quit());
  createWindow();
}

if (require.main === module) launch().catch(error => {
  dialog.showErrorBox('Textile Paper Builder could not start', error.message);
  app.quit();
});
module.exports = { publishedOrigin, sameOrigin, launch };
