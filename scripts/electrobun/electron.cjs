const { app, BrowserWindow } = require('electron');
app.setPath('userData', process.env.LAB_PROFILE);
app.dock?.hide();
let win;
void app.whenReady().then(() => {
  win = new BrowserWindow({
    width: 1280,
    height: 800,
    show: false,
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  if (process.platform === 'win32' && process.env.GITHUB_ACTIONS) win.showInactive();
  return win.loadURL(process.env.LAB_URL);
});
