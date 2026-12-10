'use strict';


/*
 * Convierte Markdown en HTML seguro para la vista previa.
 *  1. marked genera el HTML.
 *  2. DOMPurify elimina scripts, eventos on* y cualquier HTML peligroso.
 *  3. Las imágenes guardadas por la app ("assets/x.png" o "../assets/x.png")
 *     se reescriben al protocolo notes-asset://, que sirve el proceso principal.
 */
(function () {
  marked.setOptions({ gfm: true, breaks: true });

  const ASSET_SRC = /^(?:\.\.\/)?assets\/([a-z0-9]+-[a-f0-9]{8}\.(?:png|jpe?g|gif|webp))$/;

  function render(text) {
    const html = DOMPurify.sanitize(marked.parse(text));
    const template = document.createElement('template');
    template.innerHTML = html;

    template.content.querySelectorAll('img').forEach((img) => {
      const match = ASSET_SRC.exec(img.getAttribute('src') || '');
      if (match) img.src = `notes-asset://local/${match[1]}`;
      img.loading = 'lazy';
      img.addEventListener('error', () => img.classList.add('img--broken'), { once: true });
    });

    template.content.querySelectorAll('a[href]').forEach((a) => {
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
    });

    return template.content;
  }

  /** Ruta que se escribe en el Markdown para una imagen, relativa a la nota. */
  function imagePath(name, folder) {
    return `${folder ? '../' : ''}assets/${name}`;
  }

  window.Markdown = { render, imagePath };
})();
