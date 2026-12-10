'use strict';

const { app, Menu, shell } = require('electron');

const REPO_URL = 'https://github.com/Marrkitu2/Electron-notes-app';

/** Menú nativo. Las acciones de la interfaz se reenvían al renderer por IPC. */
function buildMenu({ sendToRenderer, openNotesFolder }) {
  const isMac = process.platform === 'darwin';
  const send = (channel) => () => sendToRenderer(channel);

  const template = [
    ...(isMac
      ? [
          {
            label: app.name,
            submenu: [
              { role: 'about', label: 'Acerca de Electron Notes' },
              { type: 'separator' },
              { label: 'Ajustes…', accelerator: 'Cmd+,', click: send('menu:settings') },
              { type: 'separator' },
              { role: 'hide', label: 'Ocultar Electron Notes' },
              { role: 'hideOthers', label: 'Ocultar otros' },
              { role: 'unhide', label: 'Mostrar todo' },
              { type: 'separator' },
              { role: 'quit', label: 'Salir de Electron Notes' },
            ],
          },
        ]
      : []),
    {
      label: 'Archivo',
      submenu: [
        { label: 'Nueva nota', accelerator: 'CmdOrCtrl+N', click: send('menu:new-note') },
        { label: 'Nueva carpeta', accelerator: 'CmdOrCtrl+Shift+N', click: send('menu:new-folder') },
        { type: 'separator' },
        { label: 'Insertar imagen…', accelerator: 'CmdOrCtrl+Shift+I', click: send('menu:insert-image') },
        { label: 'Exportar a PDF…', accelerator: 'CmdOrCtrl+P', click: send('menu:export-pdf') },
        { type: 'separator' },
        { label: 'Abrir carpeta de notas', click: openNotesFolder },
        ...(isMac
          ? []
          : [
              { type: 'separator' },
              { label: 'Ajustes…', accelerator: 'Ctrl+,', click: send('menu:settings') },
              { type: 'separator' },
              { role: 'quit', label: 'Salir' },
            ]),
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
        { label: 'Buscar', accelerator: 'CmdOrCtrl+F', click: send('menu:focus-search') },
      ],
    },
    {
      label: 'Formato',
      submenu: [
        { label: 'Negrita', accelerator: 'CmdOrCtrl+B', click: () => sendToRenderer('menu:format', 'bold') },
        { label: 'Cursiva', accelerator: 'CmdOrCtrl+I', click: () => sendToRenderer('menu:format', 'italic') },
        { label: 'Título', accelerator: 'CmdOrCtrl+Alt+1', click: () => sendToRenderer('menu:format', 'heading') },
        { label: 'Enlace', accelerator: 'CmdOrCtrl+K', click: () => sendToRenderer('menu:format', 'link') },
        { label: 'Código', accelerator: 'CmdOrCtrl+Alt+C', click: () => sendToRenderer('menu:format', 'code') },
        { type: 'separator' },
        { label: 'Lista', click: () => sendToRenderer('menu:format', 'list') },
        { label: 'Lista de tareas', click: () => sendToRenderer('menu:format', 'task') },
        { label: 'Cita', click: () => sendToRenderer('menu:format', 'quote') },
        { label: 'Tabla', click: () => sendToRenderer('menu:format', 'table') },
      ],
    },
    {
      label: 'Ver',
      submenu: [
        { label: 'Cambiar vista (editor / dividida / vista previa)', accelerator: 'CmdOrCtrl+E', click: send('menu:toggle-view') },
        { label: 'Mostrar u ocultar barra lateral', accelerator: 'CmdOrCtrl+\\', click: send('menu:toggle-sidebar') },
        { type: 'separator' },
        { role: 'zoomIn', label: 'Ampliar' },
        { role: 'zoomOut', label: 'Reducir' },
        { role: 'resetZoom', label: 'Tamaño original' },
        { type: 'separator' },
        { role: 'togglefullscreen', label: 'Pantalla completa' },
        { role: 'toggleDevTools', label: 'Herramientas de desarrollo' },
      ],
    },
    {
      role: 'help',
      label: 'Ayuda',
      submenu: [
        { label: 'Atajos de teclado', click: send('menu:shortcuts') },
        { label: 'Ver el código en GitHub', click: () => shell.openExternal(REPO_URL) },
        ...(isMac ? [] : [{ role: 'about', label: 'Acerca de Electron Notes' }]),
      ],
    },
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

module.exports = { buildMenu };
