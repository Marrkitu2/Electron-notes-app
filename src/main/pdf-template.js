'use strict';

const { marked } = require('marked');

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[char]);
}

/** Sustituye las rutas de imágenes de la app ("assets/x.png") por data URIs. */
function inlineAssets(html, dataUris) {
  return html.replace(
    /(<img[^>]*?\ssrc=")(?:\.\.\/)?assets\/([^"]+)"/g,
    (match, prefix, name) => (dataUris[name] ? `${prefix}${dataUris[name]}"` : match)
  );
}

/**
 * Genera el HTML que se imprime a PDF. La ventana de impresión tiene
 * JavaScript desactivado, así que un <script> dentro de la nota no se ejecuta.
 */
function buildPdfHtml(note, dataUris = {}) {
  const body = inlineAssets(marked.parse(note.content, { gfm: true, breaks: true }), dataUris);
  const date = new Date(note.updatedAt).toLocaleString('es-ES');
  const folder = note.folder ? ` · ${escapeHtml(note.folder)}` : '';
  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">
<title>${escapeHtml(note.title)}</title>
<style>
  body { font-family: -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; color: #1f2328; line-height: 1.6; font-size: 12pt; }
  h1, h2, h3 { line-height: 1.25; margin-top: 1.4em; }
  h1 { border-bottom: 1px solid #d0d7de; padding-bottom: .3em; }
  code { font-family: "SFMono-Regular", Consolas, monospace; background: #f3f4f6; padding: .1em .35em; border-radius: 4px; font-size: 90%; }
  pre { background: #f6f8fa; padding: 12px 14px; border-radius: 6px; overflow: hidden; white-space: pre-wrap; }
  pre code { background: none; padding: 0; }
  blockquote { margin: 0; padding: 0 1em; color: #59636e; border-left: 4px solid #d0d7de; }
  table { border-collapse: collapse; } th, td { border: 1px solid #d0d7de; padding: 6px 12px; }
  img { max-width: 100%; border-radius: 6px; }
  a { color: #0969da; }
  ul:has(input[type="checkbox"]) { list-style: none; padding-left: .4em; }
  .meta { color: #6e7781; font-size: 9pt; margin-bottom: 1.5em; }
</style>
</head>
<body>
<div class="meta">Exportado desde Electron Notes${folder} · Última edición: ${escapeHtml(date)}</div>
${body}
</body>
</html>`;
}

module.exports = { buildPdfHtml, escapeHtml, inlineAssets };
