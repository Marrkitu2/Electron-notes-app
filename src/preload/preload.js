'use strict';

const { contextBridge, ipcRenderer } = require('electron');

// Puente seguro entre procesos: el renderer solo puede llamar a estas funciones,
// nunca a ipcRenderer ni a Node directamente.
const MENU_EVENTS = [
  'menu:new-note',
  'menu:new-folder',
  'menu:insert-image',
  'menu:export-pdf',
  'menu:focus-search',
  'menu:toggle-view',
  'menu:toggle-sidebar',
  'menu:settings',
  'menu:shortcuts',
  'menu:format',
];

// Electron añade "Error invoking remote method '...': Error: " al mensaje;
// lo quitamos para mostrar al usuario solo el texto útil.
async function invoke(channel, ...args) {
  try {
    return await ipcRenderer.invoke(channel, ...args);
  } catch (error) {
    const message = String(error.message).replace(/^Error invoking remote method '[^']+': (\w*Error: )?/, '');
    throw new Error(message, { cause: error });
  }
}

contextBridge.exposeInMainWorld('notesApi', {
  init: () => invoke('app:init'),

  list: () => invoke('notes:list'),
  search: (query) => invoke('notes:search', query),
  create: (folder) => invoke('notes:create', folder),
  save: (key, content) => invoke('notes:save', key, content),
  move: (key, folder) => invoke('notes:move', key, folder),
  remove: (key) => invoke('notes:delete', key),
  exportPdf: (key) => invoke('notes:export-pdf', key),

  createFolder: (name) => invoke('folders:create', name),
  renameFolder: (oldName, newName) => invoke('folders:rename', oldName, newName),
  deleteFolder: (name) => invoke('folders:delete', name),

  saveImage: (bytes, extension) => invoke('assets:save', bytes, extension),
  pickImages: () => invoke('assets:pick'),

  setSettings: (partial) => invoke('settings:set', partial),
  openNotesFolder: () => invoke('shell:open-notes-folder'),

  onMenu: (eventName, callback) => {
    if (!MENU_EVENTS.includes(eventName)) {
      throw new Error(`Evento de menú desconocido: ${eventName}`);
    }
    const listener = (_event, ...args) => callback(...args);
    ipcRenderer.on(eventName, listener);
    return () => ipcRenderer.removeListener(eventName, listener);
  },
});
