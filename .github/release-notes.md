## Descarga

| Sistema | Archivo |
|---|---|
| **Windows 10/11** (64 bits) | `Electron-Notes-…-Setup.exe` |
| **macOS** con Apple Silicon (M1, M2, M3, M4…) | `Electron-Notes-…-mac-arm64.dmg` |
| **macOS** con Intel | `Electron-Notes-…-mac-x64.dmg` |
| **Linux** (64 bits) | `Electron-Notes-…-linux-x86_64.AppImage` |

## Primera vez que la abres

La app no está firmada con un certificado de pago, así que el sistema avisa la primera vez:

- **macOS**: abre el `.dmg` y arrastra *Electron Notes* a *Aplicaciones*. Al abrirla, si macOS dice que no puede verificar al desarrollador, ve a **Ajustes del Sistema → Privacidad y seguridad** y pulsa **Abrir igualmente**.
- **Windows**: si aparece *Windows protegió su PC*, pulsa **Más información → Ejecutar de todas formas**.
- **Linux**: da permiso de ejecución al archivo (`chmod +x Electron-Notes-*.AppImage`) y ábrelo.

Las instrucciones completas están en el [README](https://github.com/Marrkitu2/Electron-notes-app#descargar-e-instalar). `SHA256SUMS.txt` permite comprobar que los archivos no se han modificado.

## Novedades de la 1.1

- Carpetas para organizar las notas (crear, renombrar, eliminar y arrastrar notas entre ellas)
- Imágenes en las notas: pegar, arrastrar o insertar; también salen en el PDF
- Tema claro, oscuro o del sistema, colores de acento y ajustes del editor
- Barra de formato, listas que continúan con Enter y menú de atajos de teclado
- Icono propio y la ventana recuerda su tamaño y posición
