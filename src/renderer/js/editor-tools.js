'use strict';

/*
 * Herramientas de edición sobre el <textarea>: botones de formato, listas que
 * continúan al pulsar Enter e inserción de texto en el cursor.
 *
 * Todo se inserta con document.execCommand('insertText'), que es lo que mantiene
 * el historial de deshacer (Ctrl+Z) del textarea funcionando con estos cambios.
 */
(function () {
  function replaceRange(textarea, start, end, text) {
    textarea.focus();
    textarea.setSelectionRange(start, end);
    if (!document.execCommand('insertText', false, text)) {
      // Plan B por si execCommand no estuviese disponible.
      textarea.setRangeText(text, start, end, 'end');
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }

  function insertAtCursor(textarea, text) {
    replaceRange(textarea, textarea.selectionStart, textarea.selectionEnd, text);
  }

  /** Envuelve la selección (o un texto de ejemplo) y deja seleccionado el interior. */
  function wrap(textarea, before, after, placeholder) {
    const { selectionStart: start, selectionEnd: end, value } = textarea;
    const selected = value.slice(start, end);

    // Si ya está envuelto, lo quitamos (los botones funcionan como interruptor).
    if (
      selected &&
      value.slice(start - before.length, start) === before &&
      value.slice(end, end + after.length) === after
    ) {
      replaceRange(textarea, start - before.length, end + after.length, selected);
      textarea.setSelectionRange(start - before.length, end - before.length);
      return;
    }

    const inner = selected || placeholder;
    replaceRange(textarea, start, end, before + inner + after);
    textarea.setSelectionRange(start + before.length, start + before.length + inner.length);
  }

  /** Añade o quita un prefijo en cada línea de la selección. */
  function toggleLinePrefix(textarea, prefix, pattern) {
    const { value } = textarea;
    const lineStart = value.lastIndexOf('\n', textarea.selectionStart - 1) + 1;
    let lineEnd = value.indexOf('\n', textarea.selectionEnd);
    if (lineEnd === -1) lineEnd = value.length;

    const lines = value.slice(lineStart, lineEnd).split('\n');
    const allHave = lines.every((line) => pattern.test(line));
    const updated = lines
      .map((line) => {
        const stripped = line.replace(pattern, '');
        if (allHave) return stripped;
        // Quitamos otros prefijos de bloque para no acabar con "> - # texto".
        return prefix + stripped.replace(/^(#{1,6}\s|[-*+]\s(\[[ xX]\]\s)?|>\s?|\d+\.\s)/, '');
      })
      .join('\n');

    replaceRange(textarea, lineStart, lineEnd, updated);
    textarea.setSelectionRange(lineStart, lineStart + updated.length);
  }

  const TABLE = '\n| Columna 1 | Columna 2 | Columna 3 |\n|-----------|-----------|-----------|\n| Dato      | Dato      | Dato      |\n';

  const ACTIONS = {
    bold: (t) => wrap(t, '**', '**', 'texto en negrita'),
    italic: (t) => wrap(t, '*', '*', 'texto en cursiva'),
    heading: (t) => toggleLinePrefix(t, '## ', /^#{1,6}\s/),
    list: (t) => toggleLinePrefix(t, '- ', /^[-*+]\s(?!\[[ xX]\])/),
    task: (t) => toggleLinePrefix(t, '- [ ] ', /^[-*+]\s\[[ xX]\]\s/),
    quote: (t) => toggleLinePrefix(t, '> ', /^>\s?/),
    code: (t) => {
      const selected = t.value.slice(t.selectionStart, t.selectionEnd);
      if (selected.includes('\n')) wrap(t, '```\n', '\n```', '');
      else wrap(t, '`', '`', 'código');
    },
    link: (t) => {
      const start = t.selectionStart;
      const text = t.value.slice(start, t.selectionEnd) || 'texto del enlace';
      const url = 'https://';
      insertAtCursor(t, `[${text}](${url})`);
      const urlStart = start + text.length + 3;
      t.setSelectionRange(urlStart, urlStart + url.length);
    },
    table: (t) => insertAtCursor(t, TABLE),
  };

  function apply(textarea, action) {
    const fn = ACTIONS[action];
    if (fn) fn(textarea);
  }

  /**
   * Enter dentro de una lista crea el siguiente elemento ("- ", "1. ", "- [ ] ").
   * Enter en un elemento vacío termina la lista. Devuelve true si lo ha gestionado.
   */
  function handleEnter(textarea, event) {
    if (event.shiftKey || event.altKey || event.metaKey || event.ctrlKey || event.isComposing) return false;
    const { value, selectionStart: pos, selectionEnd } = textarea;
    if (pos !== selectionEnd) return false;

    const lineStart = value.lastIndexOf('\n', pos - 1) + 1;
    const line = value.slice(lineStart, pos);
    const match = /^(\s*)([-*+]\s\[[ xX]\]\s|[-*+]\s|(\d+)\.\s|>\s)/.exec(line);
    if (!match) return false;

    event.preventDefault();
    if (line.trim() === match[2].trim()) {
      // Elemento vacío: salimos de la lista.
      replaceRange(textarea, lineStart, pos, '');
      return true;
    }
    let marker = match[2];
    if (match[3]) marker = `${Number(match[3]) + 1}. `;
    if (/\[[xX]\]/.test(marker)) marker = marker.replace(/\[[xX]\]/, '[ ]');
    insertAtCursor(textarea, `\n${match[1]}${marker}`);
    return true;
  }

  window.EditorTools = { apply, handleEnter, insertAtCursor };
})();
