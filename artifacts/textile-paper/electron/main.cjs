const { app, BrowserWindow, shell } = require('electron');
const path = require('node:path');

const webRoot = path.join(__dirname, '..', 'dist', 'public');
app.setName('Textile Paper Builder');
app.setPath('userData', path.join(app.getPath('appData'), 'Textile Paper Builder'));
const hasLock = app.requestSingleInstanceLock();
if (!hasLock) app.quit();

function createWindow() {
  const window = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1080,
    minHeight: 680,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#f4f6f8',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });

  window.once('ready-to-show', () => window.show());
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });
  window.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('file://')) event.preventDefault();
  });
  void window.loadFile(path.join(webRoot, 'index.html'));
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
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
