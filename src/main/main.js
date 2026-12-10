'use strict';

const path = require('node:path');
const fs = require('node:fs/promises');
const { pathToFileURL } = require('node:url');
const { app, BrowserWindow, nativeTheme, net, protocol, screen, shell } = require('electron');
const { NotesStore } = require('./notes-store');
const { SettingsStore } = require('./settings-store');
const { registerIpcHandlers } = require('./ipc-handlers');
const { buildMenu } = require('./menu');

const ASSET_SCHEME = 'notes-asset';
const ICON_PATH = path.join(__dirname, '..', '..', 'build', 'icon.png');

// Permite arrancar con una carpeta de datos distinta (útil para pruebas y demos).
if (process.env.NOTES_USER_DATA) {
  app.setPath('userData', path.resolve(process.env.NOTES_USER_DATA));
}

app.setName('Electron Notes');

// Protocolo propio para mostrar las imágenes de las notas en el renderer sin
// darle acceso a file:// (ver registerAssetProtocol). Debe declararse antes de "ready".
protocol.registerSchemesAsPrivileged([
  { scheme: ASSET_SCHEME, privileges: { standard: true, secure: true } },
]);

const context = {
  mainWindow: null,
  store: null,
  settings: null,
};

function registerAssetProtocol() {
  // notes-asset://local/<nombre> -> notes/assets/<nombre>
  // Solo se sirven nombres generados por la app, nunca rutas arbitrarias.
  protocol.handle(ASSET_SCHEME, (request) => {
    const name = decodeURIComponent(new URL(request.url).pathname.replace(/^\//, ''));
    if (!NotesStore.isValidAssetName(name)) {
      return new Response('Not found', { status: 404 });
    }
    return net.fetch(pathToFileURL(context.store.assetPath(name)).toString());
  });
}

function sendToRenderer(channel, ...args) {
  const win = context.mainWindow;
  if (win && !win.isDestroyed()) win.webContents.send(channel, ...args);
}

/** Recupera tamaño y posición de la última sesión si siguen cabiendo en pantalla. */
function restoredBounds() {
  const saved = context.settings.get().windowBounds;
  if (!saved) return { width: 1240, height: 800 };
  const area = screen.getDisplayMatching(saved).workArea;
  const visible =
    saved.x < area.x + area.width - 100 &&
    saved.y < area.y + area.height - 100 &&
    saved.x + saved.width > area.x + 100 &&
    saved.y >= area.y - 10;
  return visible ? saved : { width: saved.width, height: saved.height };
}

function createWindow() {
  const win = new BrowserWindow({
    ...restoredBounds(),
    minWidth: 820,
    minHeight: 520,
    title: 'Electron Notes',
    icon: ICON_PATH,
    show: false,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#1b1c21' : '#f7f7f5',
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    trafficLightPosition: { x: 16, y: 18 },
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'preload.js'),
      // El renderer no tiene acceso a Node: solo a la API que expone el preload.
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
    },
  });
  context.mainWindow = win;

  win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  win.once('ready-to-show', () => win.show());

  // Guardamos tamaño y posición al cerrar para restaurarlos la próxima vez.
  win.on('close', () => {
    if (!win.isMaximized() && !win.isFullScreen()) {
      context.settings.set({ windowBounds: win.getBounds() });
    }
  });
  win.on('closed', () => {
    context.mainWindow = null;
  });

  // Los enlaces de las notas se abren en el navegador del sistema, nunca dentro de la app.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    if (url !== win.webContents.getURL()) {
      event.preventDefault();
      if (/^https?:\/\//.test(url)) shell.openExternal(url);
    }
  });
}

/**
 * La versión 1.0 guardaba los datos en la carpeta "electron-notes-app". Desde la
 * 1.1 la app se llama "Electron Notes": si existen datos antiguos y aún no hay
 * nuevos, los copiamos para que nadie pierda sus notas al actualizar.
 */
async function migrateLegacyData() {
  if (process.env.NOTES_USER_DATA) return;
  const legacy = path.join(app.getPath('appData'), 'electron-notes-app', 'notes');
  const current = path.join(app.getPath('userData'), 'notes');
  if (legacy === current) return;
  try {
    await fs.access(legacy);
  } catch {
    return; // no hay datos antiguos
  }
  try {
    await fs.access(current);
    return; // ya hay datos nuevos: no tocamos nada
  } catch {
    await fs.cp(legacy, current, { recursive: true });
  }
}

async function seedFirstRun(store) {
  const { notes, folders } = await store.list();
  if (notes.length > 0 || folders.length > 0) return;
  const welcome = await fs.readFile(path.join(__dirname, 'welcome.md'), 'utf8');
  await store.create('', welcome);
}

app.whenReady().then(async () => {
  context.settings = new SettingsStore(path.join(app.getPath('userData'), 'settings.json'));
  await context.settings.load();
  nativeTheme.themeSource = context.settings.get().theme;

  await migrateLegacyData();
  context.store = new NotesStore(path.join(app.getPath('userData'), 'notes'));
  await context.store.init();
  await seedFirstRun(context.store);

  if (process.platform === 'darwin' && app.dock) {
    app.dock.setIcon(ICON_PATH);
  }
  app.setAboutPanelOptions({
    applicationName: 'Electron Notes',
    applicationVersion: require('../../package.json').version,
    copyright: '© 2026 Marcos López Medina · Licencia MIT',
    website: 'https://github.com/Marrkitu2/Electron-notes-app',
    iconPath: ICON_PATH,
  });

  registerAssetProtocol();
  registerIpcHandlers(context);
  buildMenu({ sendToRenderer, openNotesFolder: () => shell.openPath(context.store.directory) });
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

