# Electron Notes

Aplicación de escritorio multiplataforma para tomar notas en **Markdown**, con vista previa en directo, buscador en todas las notas y exportación a **PDF**. Construida con Electron y JavaScript sin frameworks de interfaz.

![Editor con vista dividida](docs/editor.png)

## Funcionalidades

- **Editor Markdown con vista previa en directo**: tres modos (editor, dividida o vista previa) que se cambian con `Ctrl + E`.
- **Guardado automático**: los cambios se guardan medio segundo después de dejar de escribir, sin botón de guardar.
- **Buscador**: busca en el título y el contenido de todas las notas, sin distinguir mayúsculas ni acentos (`Ctrl + F`).
- **Exportación a PDF**: genera un PDF A4 maquetado de la nota actual (`Ctrl + P`).
- **Notas como ficheros `.md`**: cada nota es un fichero Markdown normal en la carpeta de datos de la app, que se puede abrir con cualquier editor.
- **Atajos de teclado y menú nativo** en Windows, macOS y Linux.

| Vista previa | PDF exportado |
|---|---|
| ![Vista previa](docs/preview.png) | ![PDF exportado](docs/pdf.png) |

## Arquitectura

La app sigue el modelo de procesos de Electron, con el renderer aislado de Node.js:

```
src/
├── main/                 Proceso principal (Node.js)
│   ├── main.js           Ventana, menú, handlers IPC y exportación a PDF
│   ├── notes-store.js    Lectura/escritura de notas en disco y búsqueda
│   ├── pdf-template.js   HTML que se imprime a PDF
│   └── welcome.md        Nota de bienvenida de la primera ejecución
├── preload/
│   └── preload.js        Puente seguro (contextBridge) entre main y renderer
└── renderer/             Interfaz (HTML, CSS y JS sin frameworks)
    ├── index.html
    ├── styles.css
    └── app.js
```

**Flujo de una acción**: el renderer llama a `window.notesApi.save(id, contenido)`, que expone el preload. El preload lo envía por IPC (`ipcRenderer.invoke`) al proceso principal, donde `ipcMain.handle('notes:save')` escribe en disco con `NotesStore` y devuelve la nota actualizada.

### Decisiones de seguridad

- `contextIsolation: true`, `nodeIntegration: false` y `sandbox: true`: el código de la interfaz no tiene acceso a Node ni al sistema de ficheros.
- El preload expone una API mínima y una lista cerrada de eventos de menú, nunca `ipcRenderer` directamente.
- El Markdown se renderiza con `marked` y se limpia con `DOMPurify` antes de insertarlo, para que una nota no pueda ejecutar scripts.
- Content Security Policy estricta en la interfaz y en la plantilla del PDF. La ventana que imprime el PDF tiene JavaScript desactivado.
- Los ids de nota se validan con una expresión regular, así que una petición IPC no puede leer ni escribir fuera de la carpeta de notas (path traversal).
- Los enlaces se abren en el navegador del sistema, nunca dentro de la app.
- Las escrituras son atómicas (fichero temporal + `rename`), para no dejar una nota a medias si la app se cierra mientras guarda.

## Instalación y uso

Requisitos: [Node.js](https://nodejs.org/) 20 o superior.

```bash
git clone https://github.com/Marrkitu2/Electron-notes-app.git
cd Electron-notes-app
npm install
npm start
```

### Otros comandos

```bash
npm test     # tests del almacenamiento, la búsqueda y la plantilla del PDF (node:test)
npm run dist # genera el instalador para tu sistema operativo en dist/ (electron-builder)
```

### Atajos de teclado

| Atajo | Acción |
|---|---|
| `Ctrl/Cmd + N` | Nueva nota |
| `Ctrl/Cmd + F` | Buscar |
| `Ctrl/Cmd + E` | Cambiar vista |
| `Ctrl/Cmd + P` | Exportar a PDF |
| `Esc` en el buscador | Limpiar búsqueda |

Las notas se guardan en la carpeta de datos de usuario de Electron (`%APPDATA%/electron-notes-app/notes` en Windows, `~/Library/Application Support/electron-notes-app/notes` en macOS y `~/.config/electron-notes-app/notes` en Linux). También se puede abrir desde **Archivo → Abrir carpeta de notas**.

## Tecnologías

- [Electron](https://www.electronjs.org/): aplicación de escritorio.
- [marked](https://marked.js.org/): conversión de Markdown a HTML.
- [DOMPurify](https://github.com/cure53/DOMPurify): limpieza del HTML generado.
- `node:test`: tests sin dependencias externas.
- [electron-builder](https://www.electron.build/): empaquetado e instaladores.

## Licencia

MIT
