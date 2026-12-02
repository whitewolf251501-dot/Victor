const { app, BrowserWindow, screen, ipcMain } = require('electron');
const path = require('path');

let petWindow = null;
let cockpitWindow = null;

function createPetWindow() {
  const primaryDisplay = screen.getPrimaryDisplay();
  const { width, height } = primaryDisplay.workAreaSize;

  petWindow = new BrowserWindow({
    width: 380,
    height: 440,
    x: width - 420,
    y: height - 480,
    transparent: true,
    frame: false,
    alwaysOnTop: true,
    hasShadow: false,
    resizable: false,
    skipTaskbar: true,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false,
      webSecurity: false
    }
  });

  petWindow.loadFile(path.join(__dirname, 'index.html'));
  petWindow.setAlwaysOnTop(true, 'screen-saver');

  petWindow.on('closed', () => {
    petWindow = null;
  });
}

function createCockpitWindow() {
  if (cockpitWindow) {
    cockpitWindow.show();
    cockpitWindow.focus();
    return;
  }

  const primaryDisplay = screen.getPrimaryDisplay();
  const { width, height } = primaryDisplay.workAreaSize;

  cockpitWindow = new BrowserWindow({
    width: 900,
    height: 650,
    x: Math.round((width - 900) / 2),
    y: Math.round((height - 650) / 2),
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    hasShadow: true,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false
    }
  });

  cockpitWindow.loadFile(path.join(__dirname, 'cockpit.html'));

  cockpitWindow.on('closed', () => {
    cockpitWindow = null;
  });
}

ipcMain.on('open-cockpit', () => {
  createCockpitWindow();
});

ipcMain.on('close-cockpit', () => {
  if (cockpitWindow) {
    cockpitWindow.close();
  }
});

app.whenReady().then(() => {
  createPetWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createPetWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
