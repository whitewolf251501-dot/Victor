const { app, BrowserWindow, screen, ipcMain } = require('electron');
const path = require('path');
const { pathToFileURL } = require('url');

let petWindow = null;
let cockpitWindow = null;

const PET_FILE_URL = pathToFileURL(path.join(__dirname, 'index.html')).href;
const COCKPIT_FILE_URL = pathToFileURL(path.join(__dirname, 'cockpit.html')).href;

function hardenWindowNavigation(win, allowedFileUrl) {
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event, targetUrl) => {
    if (targetUrl !== allowedFileUrl) {
      event.preventDefault();
    }
  });
}

function isAuthorizedIpcSender(event, expectedFileUrl) {
  const senderUrl = event?.senderFrame?.url || '';
  return senderUrl === expectedFileUrl;
}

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
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: true,
      sandbox: true
    }
  });

  hardenWindowNavigation(petWindow, PET_FILE_URL);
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
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: true,
      sandbox: true
    }
  });

  hardenWindowNavigation(cockpitWindow, COCKPIT_FILE_URL);
  cockpitWindow.loadFile(path.join(__dirname, 'cockpit.html'));

  cockpitWindow.on('closed', () => {
    cockpitWindow = null;
  });
}

ipcMain.on('open-cockpit', (event) => {
  if (!isAuthorizedIpcSender(event, PET_FILE_URL)) return;
  createCockpitWindow();
});

ipcMain.on('close-cockpit', (event) => {
  if (!isAuthorizedIpcSender(event, COCKPIT_FILE_URL)) return;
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
