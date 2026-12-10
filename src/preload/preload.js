'use strict';

const { contextBridge, ipcRenderer } = require('electron');

// Puente seguro entre procesos: el renderer solo puede llamar a estas funciones,
// nunca a ipcRenderer ni a Node directamente.
const MENU_EVENTS = ['menu:new-note', 'menu:export-pdf', 'menu:focus-search', 'menu:toggle-view'];

contextBridge.exposeInMainWorld('notesApi', {
  list: () => ipcRenderer.invoke('notes:list'),
  search: (query) => ipcRenderer.invoke('notes:search', query),
  create: () => ipcRenderer.invoke('notes:create'),
  save: (id, content) => ipcRenderer.invoke('notes:save', id, content),
  remove: (id) => ipcRenderer.invoke('notes:delete', id),
  exportPdf: (id) => ipcRenderer.invoke('notes:export-pdf', id),
  onMenu: (eventName, callback) => {
    if (!MENU_EVENTS.includes(eventName)) {
      throw new Error(`Evento de menú desconocido: ${eventName}`);
    }
    const listener = () => callback();
    ipcRenderer.on(eventName, listener);
    return () => ipcRenderer.removeListener(eventName, listener);
  },
});
