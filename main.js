const { app, BrowserWindow, ipcMain, Tray, nativeImage, Menu, dialog, session, desktopCapturer } = require('electron');
const fs = require('fs');
const path = require('path');

process.on('uncaughtException', (err) => {
  dialog.showErrorBox('Ошибка запуска sero', err.stack || String(err));
});

// Регистрация протокола sero:// в Windows для запуска по внешним ссылкам
if (process.defaultApp) {
  if (process.argv.length >= 2) {
    app.setAsDefaultProtocolClient('sero', process.execPath, [path.resolve(process.argv.at(1))]);
  }
} else {
  app.setAsDefaultProtocolClient('sero');
}

function extractSeroDeepLink(argv) {
  if (!Array.isArray(argv)) return null;
  return argv.find((arg) => typeof arg === 'string' && arg.startsWith('sero://')) || null;
}

let win = null;
let reloadTimer = null;
let pendingDeepLink = extractSeroDeepLink(process.argv);

const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', (event, commandLine) => {
    const deepUrl = extractSeroDeepLink(commandLine);
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
      if (deepUrl && !win.isDestroyed()) {
        win.webContents.send('sero-deep-link', deepUrl);
      }
    } else if (deepUrl) {
      pendingDeepLink = deepUrl;
    }
  });
}

function createWindow() {
  Menu.setApplicationMenu(null);

  win = new BrowserWindow({
    width: 1360,
    height: 860,
    title: 'sero',
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false
    }
  });

  win.setMenu(null);
  win.removeMenu();

  win.webContents.on('before-input-event', (event, input) => {
    if (input.key === 'F12' && input.type === 'keyDown') {
      win.webContents.toggleDevTools();
      event.preventDefault();
    }
  });

  win.webContents.on('did-finish-load', () => {
    if (pendingDeepLink && win && !win.isDestroyed()) {
      const urlToSend = pendingDeepLink;
      pendingDeepLink = null;
      setTimeout(() => {
        if (win && !win.isDestroyed()) {
          win.webContents.send('sero-deep-link', urlToSend);
        }
      }, 600);
    }
  });

  win.webContents.session.clearCache().finally(function(){ win.maximize(); 
  
ipcMain.handle('sero-get-sources', async function(){
  const srcs=await desktopCapturer.getSources({types:['screen','window'], thumbnailSize:{width:320,height:180}});
  return srcs.map(function(s){ return {id:s.id, name:s.name, thumb:s.thumbnail.toDataURL()}; });
});
ipcMain.on('sero-pick-source', function(e, id){ global._seroPickedSourceId=id; });
  session.defaultSession.setDisplayMediaRequestHandler(function(req, cb){
    desktopCapturer.getSources({ types: ['screen', 'window'] }).then(function(sources){
      if(sources.length) cb({ video: (sources.find(function(x){return x.id===global._seroPickedSourceId;}) || sources[0]), audio: 'loopback' });
      else cb({});
    }).catch(function(){ cb({}); });
  });
  
let tray = null;
let isQuitting = false;
app.on('before-quit', function(){ isQuitting = true; });
function createTray(){
  if(tray) return;
  var icPath = path.join(__dirname, '');
  var img = fs.existsSync(icPath) ? nativeImage.createFromPath(icPath) : nativeImage.createEmpty();
  tray = new Tray(img);
  tray.setToolTip('sero - мессенджер');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Открыть sero', click: function(){ if(win){ win.show(); win.focus(); } } },
    { type: 'separator' },
    { label: 'Выйти полностью', click: function(){ isQuitting = true; app.quit(); } }
  ]));
  tray.on('click', function(){ if(win){ if(win.isVisible()){ win.focus(); } else { win.show(); } } });
}
  createTray();
  win.on('close', function(e){ if(!isQuitting){ e.preventDefault(); win.hide(); } });
  win.loadURL("https://sero-chat-b983e.web.app").catch(function(){ win.loadFile("index.html"); }); });

  if (!app.isPackaged) {
    fs.watch(__dirname, { recursive: false }, (eventType, filename) => {
      if (!filename || !/\.(html|css|js)$/i.test(filename)) return;
      clearTimeout(reloadTimer);
      reloadTimer = setTimeout(() => {
        if (win && !win.isDestroyed()) {
          win.webContents.reloadIgnoringCache();
        }
      }, 150);
    });
  }
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
