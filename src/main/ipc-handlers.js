'use strict';

const fs = require('node:fs/promises');
const { BrowserWindow, dialog, ipcMain, nativeTheme, shell } = require('electron');
const { searchNotes } = require('./notes-store');
const { ACCENTS } = require('./settings-store');
const { buildPdfHtml } = require('./pdf-template');

const MAX_IMAGE_BYTES = 20 * 1024 * 1024;
const APP_VERSION = require('../../package.json').version;

/**
 * Todos los canales IPC que puede usar el renderer. Cada handler valida lo que
 * recibe (los stores lanzan StoreError con un mensaje pensado para el usuario).
 */
function registerIpcHandlers(context) {
  const { store, settings } = context;
  const win = () => context.mainWindow;

  // ---------- Arranque ----------

  ipcMain.handle('app:init', () => ({
    settings: settings.get(),
    accents: ACCENTS,
    version: APP_VERSION,
    platform: process.platform,
    notesDirectory: store.directory,
  }));

  // ---------- Notas ----------

  ipcMain.handle('notes:list', () => store.list());

  ipcMain.handle('notes:search', async (_event, query) => {
    const { notes } = await store.list();
    return searchNotes(notes, String(query ?? ''));
  });

  ipcMain.handle('notes:create', (_event, folder) => store.create(folder || ''));

  ipcMain.handle('notes:save', (_event, key, content) => store.save(key, content));

  ipcMain.handle('notes:move', (_event, key, folder) => store.move(key, folder || ''));

  ipcMain.handle('notes:delete', async (_event, key) => {
    const note = await store.read(key);
    const { response } = await dialog.showMessageBox(win(), {
      type: 'warning',
      buttons: ['Eliminar', 'Cancelar'],
      defaultId: 1,
      cancelId: 1,
      message: `¿Eliminar «${note.title}»?`,
      detail: 'Esta acción no se puede deshacer.',
    });
    if (response !== 0) return false;
    await store.remove(key);
    return true;
  });

  ipcMain.handle('notes:export-pdf', async (_event, key) => {
    const note = await store.read(key);
    const { canceled, filePath } = await dialog.showSaveDialog(win(), {
      title: 'Exportar nota a PDF',
      defaultPath: `${note.title.replace(/[\\/:*?"<>|]/g, '_')}.pdf`,
      filters: [{ name: 'PDF', extensions: ['pdf'] }],
    });
    if (canceled || !filePath) return { canceled: true };

    // Ventana invisible sin JavaScript: solo sirve para maquetar el HTML e imprimirlo.
    const printWindow = new BrowserWindow({ show: false, webPreferences: { javascript: false, sandbox: true } });
    try {
      const html = buildPdfHtml(note, await store.assetsAsDataUris(note.content));
      await printWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
      const pdf = await printWindow.webContents.printToPDF({ pageSize: 'A4', printBackground: true });
      await fs.writeFile(filePath, pdf);
      return { canceled: false, filePath };
    } finally {
      printWindow.destroy();
    }
  });

  // ---------- Carpetas ----------

  ipcMain.handle('folders:create', (_event, name) => store.createFolder(name));

  ipcMain.handle('folders:rename', (_event, oldName, newName) => store.renameFolder(oldName, newName));

  ipcMain.handle('folders:delete', async (_event, name) => {
    const { notes } = await store.list();
    const count = notes.filter((note) => note.folder === name).length;
    const { response } = await dialog.showMessageBox(win(), {
      type: 'warning',
      buttons: ['Eliminar carpeta', 'Cancelar'],
      defaultId: 1,
      cancelId: 1,
      message: `¿Eliminar la carpeta «${name}»?`,
      detail:
        count === 0
          ? 'La carpeta está vacía.'
          : `También se eliminarán las ${count} nota${count === 1 ? '' : 's'} que contiene. Esta acción no se puede deshacer.`,
    });
    if (response !== 0) return false;
    await store.deleteFolder(name);
    return true;
  });

  // ---------- Imágenes ----------

  ipcMain.handle('assets:save', (_event, data, extension) => {
    if (!(data instanceof Uint8Array) || data.byteLength === 0) throw new Error('Imagen vacía');
    if (data.byteLength > MAX_IMAGE_BYTES) throw new Error('La imagen supera los 20 MB');
    return store.saveAsset(Buffer.from(data), extension);
  });

  ipcMain.handle('assets:pick', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog(win(), {
      title: 'Insertar imagen',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Imágenes', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp'] }],
    });
    if (canceled) return [];
    const names = [];
    for (const file of filePaths) {
      const stats = await fs.stat(file);
      if (stats.size > MAX_IMAGE_BYTES) throw new Error('La imagen supera los 20 MB');
      names.push(await store.importAsset(file));
    }
    return names;
  });

  // ---------- Ajustes y sistema ----------

  ipcMain.handle('settings:set', async (_event, partial) => {
    const next = await settings.set(partial);
    nativeTheme.themeSource = next.theme;
    return next;
  });

  ipcMain.handle('shell:open-notes-folder', () => shell.openPath(store.directory));
}

module.exports = { registerIpcHandlers };
