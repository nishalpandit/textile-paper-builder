const { app, BrowserWindow, shell, ipcMain } = require('electron');
const path = require('node:path');
const accounts = require('./desktop-account.cjs');

const webRoot = path.join(__dirname, '..', 'dist', 'public');
app.setName('Textile Paper Builder');
app.setPath('userData', path.join(app.getPath('appData'), 'Textile Paper Builder'));
const hasLock = app.requestSingleInstanceLock();
if (!hasLock) app.quit();

let currentWindow = null;
let leaseTimer = null;
function createWindow(partition) {
  const window = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1080,
    minHeight: 680,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#f4f6f8',
    webPreferences: {
      ...(partition && partition !== 'legacy' ? { partition } : {}),
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });
  const oldWindow = currentWindow;
  currentWindow = window;
  window.on('closed', () => { if (currentWindow === window) currentWindow = null; });
  if (oldWindow && !oldWindow.isDestroyed()) oldWindow.close();

  window.once('ready-to-show', () => window.show());
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });
  window.webContents.on('will-navigate', (event, url) => {
    // Neither the login window nor the editor can navigate to another local
    // file to bypass the main-process account gate.
    if (url !== window.webContents.getURL()) event.preventDefault();
  });
  return window;
}

async function showEditor(session) {
  const partition = await accounts.windowPartition(currentWindow, session.user.id);
  if (partition === null) return;
  const window = createWindow(partition);
  await window.loadFile(path.join(webRoot, 'index.html'));
}
async function showLogin() {
  const window = createWindow();
  await window.loadFile(accounts.loginPage);
}
function notify() {
  if (currentWindow && !currentWindow.isDestroyed()) currentWindow.webContents.send('account:changed');
}
function verifiedCaller(event) {
  return currentWindow && event.sender === currentWindow.webContents
    && event.senderFrame === currentWindow.webContents.mainFrame
    && event.senderFrame.url.startsWith('file://');
}

app.on('second-instance', () => {
  const [window] = BrowserWindow.getAllWindows();
  if (window) {
    if (window.isMinimized()) window.restore();
    window.focus();
  }
});

if (hasLock) app.whenReady().then(() => {
  app.setAppUserModelId('com.textilepaper.builder');
  ipcMain.handle('account:state', event => verifiedCaller(event) ? accounts.publicState() : null);
  ipcMain.handle('loom-shed:sync', async (event, method, data) => {
    if (!verifiedCaller(event) || !currentWindow.webContents.getURL().endsWith('/index.html')) return { error: 'Open your signed-in workspace.', status: 403 };
    return accounts.loomShedRequest(method, data);
  });
  ipcMain.handle('company-module:sync', async (event, moduleId, method, data) => {
    if (!verifiedCaller(event) || !currentWindow.webContents.getURL().endsWith('/index.html')) return { error: 'Open your signed-in workspace.', status: 403 };
    return accounts.companyModuleRequest(moduleId, method, data);
  });
  ipcMain.handle('account:signin', async (event, mode) => {
    if (!verifiedCaller(event) || !currentWindow.webContents.getURL().endsWith('/sign-in.html')) return { error: 'Invalid sign-in request.' };
    try { await accounts.startLogin(mode, showEditor, notify); return { ok: true }; }
    catch (error) { return { error: error.message }; }
  });
  ipcMain.handle('account:signout', async event => {
    if (!verifiedCaller(event)) return;
    accounts.logout();
    await showLogin();
  });
  ipcMain.handle('account:cancel', event => {
    if (!verifiedCaller(event) || !currentWindow.webContents.getURL().endsWith('/sign-in.html')) return;
    accounts.stopPending();
    notify();
  });
  void (async () => {
    await showLogin();
    const session = await accounts.restore();
    if (session) await showEditor(session);
    else notify();
  })();
  leaseTimer = setInterval(() => {
    if (currentWindow && !currentWindow.isDestroyed()
      && !currentWindow.webContents.getURL().endsWith('/sign-in.html') && !accounts.leaseIsValid()) {
      accounts.logout();
      void showLogin();
    }
  }, 30_000);
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) void showLogin();
  });
});

app.on('before-quit', () => {
  accounts.stopPending();
  if (leaseTimer) clearInterval(leaseTimer);
});
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
