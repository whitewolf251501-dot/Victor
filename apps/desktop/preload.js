const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('victorDesktop', {
  openCockpit: () => ipcRenderer.send('open-cockpit'),
  closeCockpit: () => ipcRenderer.send('close-cockpit'),
});
