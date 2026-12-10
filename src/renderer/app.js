'use strict';

/* global marked, DOMPurify */

const api = window.notesApi;

const SAVE_DELAY_MS = 500;
const SEARCH_DELAY_MS = 150;
const VIEWS = ['editor', 'split', 'preview'];

const state = {
  notes: [],
  activeId: null,
  current: null, // la nota abierta, aunque no aparezca en los resultados de búsqueda
  query: '',
  view: localStorage.getItem('view') || 'split',
  saveTimer: null,
  pendingSave: null,
};

const $ = (selector) => document.querySelector(selector);
const els = {
  list: $('#note-list'),
  count: $('#note-count'),
  search: $('#search'),
  editor: $('#editor'),
  preview: $('#preview'),
  panes: $('#panes'),
  editorArea: $('#editor-area'),
  emptyState: $('#empty-state'),
  saveStatus: $('#save-status'),
  wordCount: $('#word-count'),
  updatedAt: $('#updated-at'),
  toast: $('#toast'),
};

marked.setOptions({ gfm: true, breaks: true });

// ---------- Utilidades ----------

function debounce(fn, delay) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

function renderMarkdown(text) {
  // DOMPurify elimina scripts y atributos peligrosos antes de insertar el HTML.
  return DOMPurify.sanitize(marked.parse(text));
}

function relativeDate(timestamp) {
  const diff = Date.now() - timestamp;
  const minute = 60 * 1000;
  const hour = 60 * minute;
  const day = 24 * hour;
  if (diff < minute) return 'ahora mismo';
  if (diff < hour) return `hace ${Math.floor(diff / minute)} min`;
  if (diff < day) return `hace ${Math.floor(diff / hour)} h`;
  if (diff < 7 * day) return `hace ${Math.floor(diff / day)} d`;
  return new Date(timestamp).toLocaleDateString('es-ES');
}

function snippet(note) {
  const body = note.content.split(/\r?\n/).slice(1).join(' ');
  const plain = body.replace(/[#>*_`\-[\]()|]/g, ' ').replace(/\s+/g, ' ').trim();
  return plain.slice(0, 90) || 'Sin contenido adicional';
}

function countWords(text) {
  const words = text.trim().match(/\S+/g);
  return words ? words.length : 0;
}

let toastTimer;
function showToast(message, type = 'info') {
  els.toast.textContent = message;
  els.toast.dataset.type = type;
  els.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { els.toast.hidden = true; }, 3000);
}

function setSaveStatus(text) {
  els.saveStatus.textContent = text;
}

// ---------- Renderizado ----------

function renderList() {
  els.list.replaceChildren();
  for (const note of state.notes) {
    const item = document.createElement('li');
    item.className = 'note-item';
    item.dataset.id = note.id;
    item.tabIndex = 0;
    if (note.id === state.activeId) item.classList.add('note-item--active');

    const title = document.createElement('div');
    title.className = 'note-item__title';
    title.textContent = note.title;

    const meta = document.createElement('div');
    meta.className = 'note-item__meta';
    const date = document.createElement('span');
    date.className = 'note-item__date';
    date.textContent = relativeDate(note.updatedAt);
    const text = document.createElement('span');
    text.className = 'note-item__snippet';
    text.textContent = snippet(note);
    meta.append(date, text);

    item.append(title, meta);
    els.list.append(item);
  }

  if (state.notes.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'note-list__empty';
    empty.textContent = state.query ? 'Ninguna nota coincide con la búsqueda.' : 'Todavía no tienes notas.';
    els.list.append(empty);
  }

  const total = state.notes.length;
  els.count.textContent = state.query
    ? `${total} resultado${total === 1 ? '' : 's'}`
    : `${total} nota${total === 1 ? '' : 's'}`;
}

function activeNote() {
  return state.current;
}

function setActive(note) {
  state.current = note || null;
  state.activeId = note ? note.id : null;
}

function renderEditor() {
  const note = activeNote();
  els.editorArea.hidden = !note;
  els.emptyState.hidden = Boolean(note);
  if (!note) return;

  if (els.editor.value !== note.content) {
    els.editor.value = note.content;
  }
  renderPreview();
  renderStatusBar();
}

function renderPreview() {
  els.preview.innerHTML = renderMarkdown(els.editor.value);
}

function renderStatusBar() {
  const note = activeNote();
  const words = countWords(els.editor.value);
  els.wordCount.textContent = `${words} palabra${words === 1 ? '' : 's'} · ${els.editor.value.length} caracteres`;
  els.updatedAt.textContent = note ? `Editada ${relativeDate(note.updatedAt)}` : '';
}

function applyView() {
  els.panes.dataset.view = state.view;
  document.querySelectorAll('.view-switch__btn').forEach((btn) => {
    btn.classList.toggle('view-switch__btn--active', btn.dataset.view === state.view);
  });
  localStorage.setItem('view', state.view);
}

// ---------- Datos ----------

async function refreshNotes() {
  state.notes = state.query ? await api.search(state.query) : await api.list();
  renderList();
}

async function flushSave() {
  if (!state.pendingSave) return;
  clearTimeout(state.saveTimer);
  const { id, content } = state.pendingSave;
  state.pendingSave = null;
  try {
    const saved = await api.save(id, content);
    const index = state.notes.findIndex((note) => note.id === id);
    if (index !== -1) state.notes[index] = saved;
    if (state.current && state.current.id === id) state.current = saved;
    // La nota editada pasa a ser la más reciente.
    state.notes.sort((a, b) => b.updatedAt - a.updatedAt);
    setSaveStatus('Guardado');
    renderList();
    renderStatusBar();
  } catch (error) {
    setSaveStatus('Error al guardar');
    showToast(`No se pudo guardar: ${error.message}`, 'error');
  }
}

function scheduleSave() {
  if (!state.activeId) return;
  state.pendingSave = { id: state.activeId, content: els.editor.value };
  setSaveStatus('Guardando…');
  clearTimeout(state.saveTimer);
  state.saveTimer = setTimeout(flushSave, SAVE_DELAY_MS);
}

async function selectNote(id) {
  if (id === state.activeId) return;
  await flushSave();
  setActive(state.notes.find((note) => note.id === id));
  setSaveStatus('');
  renderList();
  renderEditor();
}

async function createNote() {
  await flushSave();
  if (state.query) {
    state.query = '';
    els.search.value = '';
  }
  const note = await api.create();
  await refreshNotes();
  setActive(note);
  renderList();
  renderEditor();
  if (state.view === 'preview') {
    state.view = 'split';
    applyView();
  }
  els.editor.focus();
  // Selecciona el título por defecto para poder escribir encima directamente.
  const firstLineEnd = els.editor.value.indexOf('\n');
  els.editor.setSelectionRange(2, firstLineEnd === -1 ? els.editor.value.length : firstLineEnd);
}

async function deleteActiveNote() {
  if (!state.activeId) return;
  await flushSave();
  const deleted = await api.remove(state.activeId);
  if (!deleted) return;
  const index = state.notes.findIndex((note) => note.id === state.activeId);
  await refreshNotes();
  const next = state.notes[Math.min(index, state.notes.length - 1)];
  setActive(next);
  renderList();
  renderEditor();
  showToast('Nota eliminada');
}

async function exportActiveNote() {
  if (!state.activeId) return;
  await flushSave();
  try {
    const result = await api.exportPdf(state.activeId);
    if (!result.canceled) showToast(`PDF guardado en ${result.filePath}`, 'success');
  } catch (error) {
    showToast(`No se pudo exportar: ${error.message}`, 'error');
  }
}

function cycleView() {
  const next = VIEWS[(VIEWS.indexOf(state.view) + 1) % VIEWS.length];
  state.view = next;
  applyView();
}

// ---------- Eventos ----------

const runSearch = debounce(async () => {
  await flushSave();
  state.query = els.search.value.trim();
  await refreshNotes();
}, SEARCH_DELAY_MS);

const updatePreview = debounce(renderPreview, 80);

els.editor.addEventListener('input', () => {
  updatePreview();
  renderStatusBar();
  scheduleSave();
});

// Tab inserta dos espacios en lugar de saltar al siguiente control.
els.editor.addEventListener('keydown', (event) => {
  if (event.key === 'Tab' && !event.shiftKey) {
    event.preventDefault();
    document.execCommand('insertText', false, '  ');
  }
});

els.search.addEventListener('input', runSearch);
els.search.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    els.search.value = '';
    runSearch();
  }
});

els.list.addEventListener('click', (event) => {
  const item = event.target.closest('.note-item');
  if (item) selectNote(item.dataset.id);
});
els.list.addEventListener('keydown', (event) => {
  const item = event.target.closest('.note-item');
  if (!item) return;
  if (event.key === 'Enter') selectNote(item.dataset.id);
  if (event.key === 'ArrowDown') item.nextElementSibling?.focus();
  if (event.key === 'ArrowUp') item.previousElementSibling?.focus();
});

document.querySelectorAll('.view-switch__btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    state.view = btn.dataset.view;
    applyView();
  });
});

$('#new-note').addEventListener('click', createNote);
$('#empty-new-note').addEventListener('click', createNote);
$('#delete-note').addEventListener('click', deleteActiveNote);
$('#export-pdf').addEventListener('click', exportActiveNote);

api.onMenu('menu:new-note', createNote);
api.onMenu('menu:export-pdf', exportActiveNote);
api.onMenu('menu:toggle-view', cycleView);
api.onMenu('menu:focus-search', () => {
  els.search.focus();
  els.search.select();
});

// Guarda lo pendiente si se cierra la ventana justo después de escribir.
window.addEventListener('beforeunload', () => {
  if (state.pendingSave) {
    const { id, content } = state.pendingSave;
    api.save(id, content);
  }
});

// Las fechas relativas ("hace 3 min") se actualizan cada minuto.
setInterval(() => {
  renderList();
  renderStatusBar();
}, 60 * 1000);

// ---------- Arranque ----------

(async function init() {
  applyView();
  await refreshNotes();
  setActive(state.notes[0]);
  renderList();
  renderEditor();
})();
