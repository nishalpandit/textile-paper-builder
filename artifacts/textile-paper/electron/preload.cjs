const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('textileAccount', {
  getState: () => ipcRenderer.invoke('account:state'),
  loomShedSync: (method, data) => ipcRenderer.invoke('loom-shed:sync', method, data),
  companyModuleSync: (moduleId, method, data) => ipcRenderer.invoke('company-module:sync', moduleId, method, data),
  signIn: mode => ipcRenderer.invoke('account:signin', mode === 'signup' ? 'signup' : 'login'),
  signOut: () => ipcRenderer.invoke('account:signout'),
  cancel: () => ipcRenderer.invoke('account:cancel'),
  onChange: callback => {
    const handler = () => callback();
    ipcRenderer.on('account:changed', handler);
    return () => ipcRenderer.removeListener('account:changed', handler);
  },
});
