'use strict';

const path = require('node:path');
const fs = require('node:fs/promises');
const { app, BrowserWindow, ipcMain, dialog, shell, Menu } = require('electron');
const { NotesStore, searchNotes } = require('./notes-store');
const { buildPdfHtml } = require('./pdf-template');

// Permite arrancar con una carpeta de datos distinta (útil para pruebas y demos).
if (process.env.NOTES_USER_DATA) {
  app.setPath('userData', path.resolve(process.env.NOTES_USER_DATA));
}

let mainWindow = null;
let store = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 780,
    minWidth: 760,
    minHeight: 480,
    title: 'Electron Notes',
    backgroundColor: '#1e1f24',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'preload.js'),
      // El renderer no tiene acceso a Node: solo a la API que expone el preload.
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  mainWindow.once('ready-to-show', () => mainWindow.show());

  // Los enlaces de las notas se abren en el navegador del sistema, nunca dentro de la app.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (url !== mainWindow.webContents.getURL()) {
      event.preventDefault();
      if (/^https?:\/\//.test(url)) shell.openExternal(url);
    }
  });
}

function sendToRenderer(channel) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel);
  }
}

function buildMenu() {
  const isMac = process.platform === 'darwin';
  const template = [
    ...(isMac ? [{ role: 'appMenu' }] : []),
    {
      label: 'Archivo',
      submenu: [
        { label: 'Nueva nota', accelerator: 'CmdOrCtrl+N', click: () => sendToRenderer('menu:new-note') },
        { label: 'Exportar a PDF…', accelerator: 'CmdOrCtrl+P', click: () => sendToRenderer('menu:export-pdf') },
        { type: 'separator' },
        { label: 'Abrir carpeta de notas', click: () => shell.openPath(store.directory) },
        { type: 'separator' },
        isMac ? { role: 'close', label: 'Cerrar' } : { role: 'quit', label: 'Salir' },
      ],
    },
    {
      label: 'Editar',
      submenu: [
        { role: 'undo', label: 'Deshacer' },
        { role: 'redo', label: 'Rehacer' },
        { type: 'separator' },
        { role: 'cut', label: 'Cortar' },
        { role: 'copy', label: 'Copiar' },
        { role: 'paste', label: 'Pegar' },
        { role: 'selectAll', label: 'Seleccionar todo' },
        { type: 'separator' },
        { label: 'Buscar', accelerator: 'CmdOrCtrl+F', click: () => sendToRenderer('menu:focus-search') },
      ],
    },
    {
      label: 'Ver',
      submenu: [
        { label: 'Cambiar vista (editor / dividida / vista previa)', accelerator: 'CmdOrCtrl+E', click: () => sendToRenderer('menu:toggle-view') },
        { type: 'separator' },
        { role: 'zoomIn', label: 'Ampliar' },
        { role: 'zoomOut', label: 'Reducir' },
        { role: 'resetZoom', label: 'Tamaño original' },
        { type: 'separator' },
        { role: 'toggleDevTools', label: 'Herramientas de desarrollo' },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

async function exportPdf(id) {
  const note = await store.read(id);
  const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
    title: 'Exportar nota a PDF',
    defaultPath: `${note.title.replace(/[\\/:*?"<>|]/g, '_')}.pdf`,
    filters: [{ name: 'PDF', extensions: ['pdf'] }],
  });
  if (canceled || !filePath) return { canceled: true };

  // Ventana invisible sin JavaScript: solo sirve para maquetar el HTML e imprimirlo.
  const printWindow = new BrowserWindow({
    show: false,
    webPreferences: { javascript: false, sandbox: true },
  });
  try {
    const html = buildPdfHtml(note);
    await printWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
    const pdf = await printWindow.webContents.printToPDF({
      pageSize: 'A4',
      printBackground: true,
      margins: { marginType: 'default' },
    });
    await fs.writeFile(filePath, pdf);
    return { canceled: false, filePath };
  } finally {
    printWindow.destroy();
  }
}

function registerIpcHandlers() {
  ipcMain.handle('notes:list', () => store.list());
  ipcMain.handle('notes:search', async (_event, query) => searchNotes(await store.list(), String(query ?? '')));
  ipcMain.handle('notes:create', () => store.create());
  ipcMain.handle('notes:save', (_event, id, content) => store.save(id, content));
  ipcMain.handle('notes:delete', async (_event, id) => {
    const note = await store.read(id);
    const { response } = await dialog.showMessageBox(mainWindow, {
      type: 'warning',
      buttons: ['Eliminar', 'Cancelar'],
      defaultId: 1,
      cancelId: 1,
      message: `¿Eliminar «${note.title}»?`,
      detail: 'Esta acción no se puede deshacer.',
    });
    if (response !== 0) return false;
    await store.remove(id);
    return true;
  });
  ipcMain.handle('notes:export-pdf', (_event, id) => exportPdf(id));
}

app.whenReady().then(async () => {
  store = new NotesStore(path.join(app.getPath('userData'), 'notes'));
  await store.init();

  // Primera ejecución: una nota de bienvenida que enseña lo que hace la app.
  if ((await store.list()).length === 0) {
    const welcome = await fs.readFile(path.join(__dirname, 'welcome.md'), 'utf8');
    await store.create(welcome);
  }

  registerIpcHandlers();
  buildMenu();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
