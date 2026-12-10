# Electron Notes

[![CI](https://github.com/Marrkitu2/Electron-notes-app/actions/workflows/ci.yml/badge.svg)](https://github.com/Marrkitu2/Electron-notes-app/actions/workflows/ci.yml)
![Electron](https://img.shields.io/badge/Electron-45-47848F?logo=electron&logoColor=white)
![Licencia MIT](https://img.shields.io/badge/licencia-MIT-green)

Aplicación de escritorio para tomar notas en **Markdown**, organizadas en **carpetas**, con **imágenes**, vista previa en directo, buscador, exportación a **PDF**, tema claro y oscuro y guardado automático. Está hecha con Electron y JavaScript sin frameworks de interfaz, y funciona en Windows, macOS y Linux.

![Electron Notes en tema oscuro](docs/screenshot-dark.png)

## Índice

1. [Funcionalidades](#funcionalidades)
2. [Instalación](#instalación)
3. [Cómo se usa](#1-cómo-se-usa)
4. [Cómo funciona por dentro](#2-cómo-funciona-por-dentro)
5. [Estructura del proyecto](#estructura-del-proyecto)
6. [Calidad: tests, linter y CI](#calidad-tests-linter-y-ci)
7. [Tecnologías](#tecnologías)

## Funcionalidades

| | |
|---|---|
| **Editor Markdown** | Vista previa en directo y tres modos: editor, dividida y lectura. Barra de formato con negrita, cursiva, títulos, listas, tareas, citas, código, enlaces, tablas e imágenes. |
| **Carpetas** | Crea, renombra y elimina carpetas. Para mover una nota, arrástrala a otra carpeta o usa el selector de carpeta. |
| **Imágenes** | Pega una captura (`Ctrl+V`), arrastra una imagen al editor o insértala desde un archivo. Se guardan junto a las notas y también salen en el PDF. |
| **Buscador** | Busca en el título, el contenido y el nombre de la carpeta de todas las notas, sin distinguir mayúsculas ni tildes. |
| **Exportar a PDF** | Genera un PDF A4 maquetado, con las imágenes incluidas. |
| **Guardado automático** | Guarda la nota medio segundo después de dejar de escribir. La escritura es atómica para que una nota nunca quede a medias. |
| **Personalización** | Tema claro, oscuro o el del sistema, seis colores de acento, tamaño y tipo de letra del editor y corrector ortográfico. |
| **Escritorio de verdad** | Menú nativo, atajos de teclado, icono propio y la ventana recuerda su tamaño y posición. |
| **Tus datos son tuyos** | Cada nota es un fichero `.md` normal que puedes abrir con VS Code, Obsidian o cualquier otro editor. |

| Tema claro | Modo lectura |
|---|---|
| ![Tema claro](docs/screenshot-light.png) | ![Modo lectura](docs/reading-light.png) |

## Instalación

Requisitos: [Node.js](https://nodejs.org/) 20 o superior.

```bash
git clone https://github.com/Marrkitu2/Electron-notes-app.git
cd Electron-notes-app
npm install
npm start
```

Para generar un instalador para tu sistema operativo (`.dmg`, `.exe` o `.AppImage`) en la carpeta `dist/`:

```bash
npm run dist
```

---

## 1. Cómo se usa

### Notas

- **Nueva nota**: pulsa el botón **+** de arriba a la izquierda o `Ctrl+N` (`Cmd+N` en macOS). La nota se crea en la carpeta que tengas seleccionada y el título queda seleccionado para que lo escribas directamente.
- **Título**: es la primera línea de la nota. Si empieza por `#`, se quita el símbolo.
- **Guardar**: no hace falta. Junto al título verás *Guardando…* y después *Guardado*.
- **Eliminar**: con el icono de la papelera de arriba a la derecha. La app pide confirmación antes de borrar.

### Carpetas

- **Crear**: con el botón de carpeta junto al **+**, o con `Ctrl+Shift+N`.
- **Acciones de una carpeta**: pasa el ratón por encima de ella para ver sus botones: crear una nota dentro, renombrarla o eliminarla. Si eliminas una carpeta, también se eliminan sus notas, y la app te avisa de cuántas son antes de hacerlo.
- **Mover una nota**: arrástrala desde la lista hasta otra carpeta, o elige la carpeta en el selector de la derecha de la barra de formato.
- **Plegar y desplegar**: haz clic en el nombre de la carpeta. La app recuerda qué carpetas dejaste plegadas.
- Las notas que no están en ninguna carpeta aparecen en **Sin carpeta**.

### Imágenes

![Arrastrar una imagen al editor](docs/images.png)

Hay tres formas de añadir una imagen a la nota:

1. **Pegarla** con `Ctrl+V`, por ejemplo después de hacer una captura de pantalla.
2. **Arrastrarla** desde el escritorio o el explorador de archivos hasta el editor.
3. Usar el **botón de imagen** de la barra de formato, o `Ctrl+Shift+I`, para elegir uno o varios archivos.

Se admiten PNG, JPG, GIF y WEBP de hasta 20 MB.

#### ¿Dónde se guardan las imágenes?

La imagen **se copia** a la carpeta `assets` que está dentro de la carpeta de notas, con un nombre único generado por la app (por ejemplo `mxht3svj4a2e0158-42ea2055.png`). En la nota se escribe un enlace Markdown normal **relativo a la nota**:

```markdown
![captura](assets/mxht3svj4a2e0158-42ea2055.png)       ← nota sin carpeta
![captura](../assets/mxht3svj4a2e0158-42ea2055.png)    ← nota dentro de una carpeta
```

Como la ruta es relativa, la imagen también se ve si abres el `.md` en otro editor. Si mueves una nota de carpeta, la app corrige estas rutas automáticamente. Al ser una copia, puedes borrar o mover el archivo original sin que la nota pierda la imagen.

### Buscar

`Ctrl+F` lleva el cursor al buscador. Mientras buscas, la lista muestra los resultados de todas las carpetas, cada uno con el nombre de su carpeta. Se pueden escribir varias palabras, y entonces solo salen las notas que contienen todas. `Esc` limpia la búsqueda.

![Resultados de búsqueda](docs/search.png)

### Exportar a PDF

Pulsa el icono de descarga o `Ctrl+P` y elige dónde guardar el archivo. El PDF incluye el texto con formato, las tablas, el código y las imágenes.

<img src="docs/pdf-export.png" alt="PDF exportado" width="360">

### Ajustes

Ábrelos con el engranaje de abajo a la izquierda, o con `Cmd+,` en macOS (`Ctrl+,` en Windows y Linux). Desde aquí puedes cambiar:

- El tema: Sistema, Claro u Oscuro.
- El color de acento.
- El tamaño y el tipo de letra del editor.
- El corrector ortográfico.

También muestra **la ruta de tu carpeta de notas**, con un botón para abrirla.

![Ajustes](docs/settings.png)

### ¿Dónde se guardan las notas?

En la carpeta de datos de la aplicación:

| Sistema | Carpeta |
|---|---|
| Windows | `%APPDATA%\Electron Notes\notes` |
| macOS | `~/Library/Application Support/Electron Notes/notes` |
| Linux | `~/.config/Electron Notes/notes` |

```
notes/
├── assets/                          ← imágenes de todas las notas
│   └── mxht3svj4a2e0158-42ea2055.png
├── Clase · DAW/                     ← una carpeta = una carpeta real del disco
│   ├── mxht1mq5feb7319f.md
│   └── mxht1mq6556222ef.md
└── mxht3t0b1c2d3e4f.md              ← nota sin carpeta
```

Las preferencias se guardan en `settings.json`, en la misma carpeta de datos. También puedes abrir la carpeta de notas desde **Archivo → Abrir carpeta de notas**.

### Atajos de teclado

En macOS se usa `Cmd` en lugar de `Ctrl`. La lista completa está en **Ayuda → Atajos de teclado**.

| Atajo | Acción |
|---|---|
| `Ctrl+N` / `Ctrl+Shift+N` | Nueva nota / nueva carpeta |
| `Ctrl+F` | Buscar |
| `Ctrl+E` | Cambiar vista (editor, dividida o lectura) |
| `Ctrl+\` | Mostrar u ocultar la barra lateral |
| `Ctrl+B` / `Ctrl+I` / `Ctrl+K` | Negrita / cursiva / enlace |
| `Ctrl+Shift+I` | Insertar imagen |
| `Ctrl+P` | Exportar a PDF |
| `Enter` en una lista | Continúa la lista. Si el elemento está vacío, termina la lista |

---

## 2. Cómo funciona por dentro

### Los tres procesos de Electron

Una app de Electron tiene un **proceso principal** con Node.js, que puede acceder al disco y al sistema operativo, y uno o varios **procesos renderer**, que son la página web que ves. En esta app la interfaz **no tiene acceso a Node.js**. Todo lo que toca el disco pasa por un puente controlado, el **preload**:

```mermaid
flowchart LR
    subgraph R["Renderer (interfaz)"]
        UI["app.js<br/>HTML · CSS · JS"]
    end
    subgraph P["Preload"]
        API["window.notesApi<br/>(contextBridge)"]
    end
    subgraph M["Proceso principal (Node.js)"]
        IPC["ipc-handlers.js"]
        NS["NotesStore<br/>notas, carpetas e imágenes"]
        SS["SettingsStore<br/>settings.json"]
        PDF["pdf-template.js"]
    end
    DISK[("Disco<br/>notes/*.md<br/>notes/assets/")]

    UI -- "notesApi.save(id, texto)" --> API
    API -- "ipcRenderer.invoke('notes:save')" --> IPC
    IPC --> NS --> DISK
    IPC --> SS
    IPC --> PDF
```

### Qué ocurre cuando escribes

```mermaid
sequenceDiagram
    participant U as Usuario
    participant R as Renderer (app.js)
    participant P as Preload
    participant M as Main (NotesStore)
    participant D as Disco

    U->>R: escribe en el editor
    R->>R: actualiza la vista previa (marked + DOMPurify)
    R->>R: espera 500 ms sin escribir (debounce)
    R->>P: notesApi.save(id, contenido)
    P->>M: invoke('notes:save')
    M->>D: escribe nota.md.tmp y la renombra a nota.md
    M-->>R: nota actualizada (título, fecha)
    R->>U: «Guardado» y la lista se reordena
```

### Piezas principales

| Archivo | Responsabilidad |
|---|---|
| `src/main/main.js` | Arranca la app: crea la ventana, carga los ajustes y registra el protocolo de imágenes. |
| `src/main/ipc-handlers.js` | Define los canales IPC (`notes:*`, `folders:*`, `assets:*`, `settings:*`) que puede usar la interfaz. |
| `src/main/notes-store.js` | Lee y escribe notas, carpetas e imágenes en disco, y contiene la búsqueda. Es la parte cubierta por tests. |
| `src/main/settings-store.js` | Carga y guarda las preferencias, validando cada valor. |
| `src/main/pdf-template.js` | Genera el HTML que se imprime a PDF, con las imágenes incrustadas. |
| `src/main/menu.js` | Construye el menú nativo y reenvía sus acciones a la interfaz. |
| `src/preload/preload.js` | Expone `window.notesApi`, la única API que ve la interfaz. |
| `src/renderer/js/app.js` | Gestiona el estado de la interfaz: lista, editor, guardado, carpetas y ajustes. |
| `src/renderer/js/markdown.js` | Convierte Markdown en HTML seguro y resuelve las imágenes. |
| `src/renderer/js/editor-tools.js` | Implementa los botones de formato y las listas que continúan con Enter, sin romper `Ctrl+Z`. |

### Cómo se muestran las imágenes sin abrir el disco a la interfaz

La interfaz no puede cargar `file://`. El proceso principal registra un **protocolo propio**, `notes-asset://`, que solo sirve ficheros de la carpeta `assets` cuyo nombre coincide con el formato que genera la app. Al renderizar la nota, `markdown.js` cambia `../assets/x.png` por `notes-asset://local/x.png`. Si alguien escribe en una nota algo como `notes-asset://local/../../secreto`, la app no lo sirve.

Para el PDF, las imágenes se leen en el proceso principal y se incrustan como `data:` URIs, porque la ventana que imprime no tiene acceso al protocolo ni a JavaScript.

### Seguridad

- `contextIsolation`, `sandbox` y sin `nodeIntegration`: la interfaz no puede ejecutar código de Node.
- El preload expone una API mínima y una lista cerrada de eventos de menú.
- El Markdown pasa por **DOMPurify** antes de mostrarse, así que una nota no puede ejecutar scripts.
- Hay una **Content Security Policy** estricta en la interfaz y en el PDF, y la ventana que imprime el PDF tiene JavaScript desactivado.
- Todo lo que llega por IPC se **valida en el proceso principal**: los ids de nota, los nombres de carpeta (sin `/`, `..` ni caracteres reservados), los nombres y tamaños de las imágenes y los valores de los ajustes. Así se evita el *path traversal*.
- Los enlaces de las notas se abren en el navegador del sistema, nunca dentro de la app.

### Decisiones de diseño

- **Un fichero por nota, una carpeta real por carpeta.** No hay una base de datos que pueda corromperse y las notas siguen siendo tuyas fuera de la app.
- **Escritura atómica** (fichero temporal + `rename`). Si la app se cierra a mitad de un guardado, la nota anterior sigue intacta.
- **Debounce de 500 ms** en el guardado y de 150 ms en la búsqueda, para no escribir en disco en cada tecla.
- **`execCommand('insertText')`** en los botones de formato, para que `Ctrl+Z` deshaga también esos cambios.
- **Sin frameworks en la interfaz.** El objetivo es demostrar que se domina el DOM, los eventos y el estado sin depender de React o Vue.

## Estructura del proyecto

```
├── build/                 icono de la app (SVG y PNG) para electron-builder
├── docs/                  capturas del README
├── src/
│   ├── main/              proceso principal (Node.js)
│   ├── preload/           puente seguro entre procesos
│   └── renderer/          interfaz: index.html, styles.css y js/
├── test/                  tests con node:test
├── eslint.config.js
└── .github/workflows/     integración continua
```

## Calidad: tests, linter y CI

```bash
npm test       # 31 tests: notas, carpetas, imágenes, búsqueda, ajustes y PDF
npm run lint   # ESLint
```

Los tests usan el runner nativo de Node (`node:test`) y trabajan sobre una carpeta temporal. Comprueban, entre otras cosas, que no se puede salir de la carpeta de notas, que no se pueden crear carpetas duplicadas, que las rutas de las imágenes se corrigen al mover una nota y que los ajustes no válidos se descartan.

Cada `push` ejecuta el linter y los tests en **GitHub Actions** con Node 20 y 22.

## Tecnologías

- [Electron](https://www.electronjs.org/): aplicación de escritorio multiplataforma.
- [marked](https://marked.js.org/): conversión de Markdown a HTML.
- [DOMPurify](https://github.com/cure53/DOMPurify): limpieza del HTML.
- [electron-builder](https://www.electron.build/): instaladores para Windows, macOS y Linux.
- `node:test` y [ESLint](https://eslint.org/): tests y calidad de código.

## Licencia

MIT © Marcos López Medina
