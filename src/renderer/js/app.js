'use strict';


/*
 * Lógica de la interfaz. Todo el acceso a disco pasa por window.notesApi
 * (definida en el preload), que habla con el proceso principal por IPC.
 */

const api = window.notesApi;

const SAVE_DELAY_MS = 500;
const SEARCH_DELAY_MS = 150;
const VIEWS = ['editor', 'split', 'preview'];
const ROOT = ''; // carpeta raíz ("Sin carpeta")

const state = {
  notes: [],
  folders: [],
  results: null, // resultados de búsqueda, o null si no se está buscando
  query: '',
  current: null, // la nota abierta
  targetFolder: ROOT, // carpeta donde se crearán las notas nuevas
  settings: null,
  accents: [],
  saveTimer: null,
  pendingSave: null,
  dragKey: null,
};

const $ = (selector) => document.querySelector(selector);
const els = {
  app: $('#app'),
  tree: $('#tree'),
  count: $('#note-count'),
  search: $('#search'),
  editor: $('#editor'),
  preview: $('#preview'),
  panes: $('#panes'),
  editorArea: $('#editor-area'),
  emptyState: $('#empty-state'),
  saveStatus: $('#save-status'),
  crumbFolder: $('#crumb-folder'),
  crumbTitle: $('#crumb-title'),
  moveSelect: $('#move-select'),
  stats: $('#stats'),
  updatedAt: $('#updated-at'),
  dropHint: $('#drop-hint'),
  toast: $('#toast'),
};

// =====================================================================
// Utilidades
// =====================================================================

function debounce(fn, delay) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

function relativeDate(timestamp) {
  const diff = Date.now() - timestamp;
  const minute = 60 * 1000;
  const hour = 60 * minute;
  const day = 24 * hour;
  if (diff < minute) return 'ahora';
  if (diff < hour) return `hace ${Math.floor(diff / minute)} min`;
  if (diff < day) return `hace ${Math.floor(diff / hour)} h`;
  if (diff < 7 * day) return `hace ${Math.floor(diff / day)} d`;
  return new Date(timestamp).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
}

function snippet(note) {
  const body = note.content.split(/\r?\n/).slice(1).join(' ');
  const plain = body
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ') // imágenes
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1') // enlaces -> su texto
    .replace(/[#>*_`|~-]|\[[ xX]\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return plain.slice(0, 90) || 'Sin contenido adicional';
}

function plural(n, singular, pluralForm = `${singular}s`) {
  return `${n} ${n === 1 ? singular : pluralForm}`;
}

let toastTimer;
function showToast(message, type = 'info') {
  els.toast.textContent = message;
  els.toast.dataset.type = type;
  els.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.hidden = true;
  }, 3200);
}

function notifyError(prefix, error) {
  showToast(`${prefix}: ${error.message}`, 'error');
}

function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key === 'html') node.innerHTML = value;
    else if (key.startsWith('data-')) node.setAttribute(key, value);
    else node[key] = value;
  }
  node.append(...children);
  return node;
}

// =====================================================================
// Ajustes y apariencia
// =====================================================================

function applySettings() {
  const s = state.settings;
  const root = document.documentElement.style;
  root.setProperty('--accent', s.accent);
  root.setProperty('--editor-font-size', `${s.editorFontSize}px`);
  document.body.dataset.editorFont = s.editorFont;
  els.editor.spellcheck = s.spellcheck;
  els.app.classList.toggle('app--sidebar-hidden', s.sidebarCollapsed);
  els.panes.dataset.view = s.view;
  document.querySelectorAll('[data-view]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.view === s.view);
  });
}

async function updateSettings(partial) {
  try {
    state.settings = await api.setSettings(partial);
    applySettings();
    renderSettingsDialog();
  } catch (error) {
    notifyError('No se pudieron guardar los ajustes', error);
  }
}

function setView(view) {
  updateSettings({ view });
  if (view !== 'preview') els.editor.focus();
}

// =====================================================================
// Barra lateral: árbol de carpetas y notas
// =====================================================================

function isCollapsed(folder) {
  return state.settings.collapsedFolders.includes(folder);
}

async function toggleFolder(folder) {
  const collapsed = new Set(state.settings.collapsedFolders);
  if (collapsed.has(folder)) collapsed.delete(folder);
  else collapsed.add(folder);
  await updateSettings({ collapsedFolders: [...collapsed] });
  renderTree();
}

function noteItem(note, { showFolder = false } = {}) {
  const active = state.current && note.id === state.current.id;
  const item = el('li', {
    class: `note-item${active ? ' is-active' : ''}`,
    tabIndex: 0,
    draggable: true,
    'data-key': note.id,
  });
  const meta = el('div', { class: 'note-item__meta' }, [
    el('span', { class: 'note-item__date', text: relativeDate(note.updatedAt) }),
    el('span', { class: 'note-item__snippet', text: snippet(note) }),
  ]);
  item.append(el('div', { class: 'note-item__title', text: note.title }), meta);
  if (showFolder && note.folder) {
    item.append(el('div', { class: 'note-item__folder', html: Icons.svg('folder', 12) }, [document.createTextNode(note.folder)]));
  }
  return item;
}

function folderGroup({ name, label, icon, notes, removable }) {
  const collapsed = isCollapsed(name) && notes.length > 0;
  const isTarget = state.targetFolder === name;
  const group = el('section', { class: `folder${collapsed ? ' is-collapsed' : ''}`, 'data-folder': name });

  const header = el('div', {
    class: `folder__header${isTarget ? ' is-target' : ''}`,
    tabIndex: 0,
    'data-folder-toggle': name,
    title: removable ? `Carpeta «${label}»` : 'Notas que no están en ninguna carpeta',
  });
  header.innerHTML = `<span class="folder__chevron">${Icons.svg('chevron', 14)}</span><span class="folder__icon">${Icons.svg(
    collapsed ? icon : icon === 'folder' ? 'folderOpen' : icon,
    16
  )}</span>`;
  header.append(el('span', { class: 'folder__name', text: label }), el('span', { class: 'folder__count', text: String(notes.length) }));

  const actions = el('span', { class: 'folder__actions' });
  actions.append(
    el('button', { class: 'mini-button', title: 'Nueva nota aquí', 'data-folder-action': 'new', html: Icons.svg('plus', 14) })
  );
  if (removable) {
    actions.append(
      el('button', { class: 'mini-button', title: 'Renombrar carpeta', 'data-folder-action': 'rename', html: Icons.svg('pencil', 14) }),
      el('button', { class: 'mini-button mini-button--danger', title: 'Eliminar carpeta', 'data-folder-action': 'delete', html: Icons.svg('trash', 14) })
    );
  }
  header.append(actions);
  group.append(header);

  const list = el('ul', { class: 'folder__notes' });
  if (notes.length === 0) {
    list.append(el('li', { class: 'folder__empty', text: removable ? 'Carpeta vacía · arrastra notas aquí' : 'Sin notas sueltas' }));
  } else {
    notes.forEach((note) => list.append(noteItem(note)));
  }
  group.append(list);
  return group;
}

function renderTree() {
  const scroll = els.tree.scrollTop;
  els.tree.replaceChildren();

  if (state.results) {
    const list = el('ul', { class: 'results' });
    if (state.results.length === 0) {
      list.append(el('li', { class: 'tree__empty', text: 'Ninguna nota coincide con la búsqueda.' }));
    }
    state.results.forEach((note) => list.append(noteItem(note, { showFolder: true })));
    els.tree.append(el('div', { class: 'tree__label', text: 'Resultados' }), list);
    els.count.textContent = plural(state.results.length, 'resultado');
    return;
  }

  if (state.folders.length > 0) {
    els.tree.append(el('div', { class: 'tree__label', text: 'Carpetas' }));
    state.folders.forEach((folder) => {
      els.tree.append(
        folderGroup({
          name: folder.name,
          label: folder.name,
          icon: 'folder',
          notes: state.notes.filter((note) => note.folder === folder.name),
          removable: true,
        })
      );
    });
  }

  els.tree.append(
    folderGroup({
      name: ROOT,
      label: 'Sin carpeta',
      icon: 'inbox',
      notes: state.notes.filter((note) => !note.folder),
      removable: false,
    })
  );

  els.tree.scrollTop = scroll;
  const folders = state.folders.length;
  els.count.textContent = `${plural(state.notes.length, 'nota')} · ${plural(folders, 'carpeta')}`;
}

// =====================================================================
// Editor, vista previa y barra de estado
// =====================================================================

function renderMoveSelect() {
  const select = els.moveSelect;
  select.replaceChildren(
    el('option', { value: ROOT, text: 'Sin carpeta' }),
    ...state.folders.map((folder) => el('option', { value: folder.name, text: folder.name }))
  );
  select.value = state.current ? state.current.folder : ROOT;
}

function renderEditor() {
  const note = state.current;
  els.editorArea.hidden = !note;
  els.emptyState.hidden = Boolean(note);
  if (!note) return;

  if (els.editor.value !== note.content) {
    els.editor.value = note.content;
    els.editor.scrollTop = 0;
  }
  renderPreview();
  renderHeader();
  renderMoveSelect();
}

function renderHeader() {
  const note = state.current;
  if (!note) return;
  els.crumbFolder.textContent = note.folder || 'Sin carpeta';
  els.crumbTitle.textContent = note.title;
  document.title = `${note.title} · Electron Notes`;
  renderStatusBar();
}

function renderPreview() {
  els.preview.replaceChildren(Markdown.render(els.editor.value));
}

function renderStatusBar() {
  const text = els.editor.value;
  const words = (text.trim().match(/\S+/g) || []).length;
  const minutes = Math.max(1, Math.round(words / 200));
  els.stats.textContent = `${plural(words, 'palabra')} · ${plural(text.length, 'carácter', 'caracteres')} · ${minutes} min de lectura`;
  els.updatedAt.textContent = state.current ? `Editada ${relativeDate(state.current.updatedAt)}` : '';
}

function setSaveStatus(text, kind = '') {
  els.saveStatus.textContent = text;
  els.saveStatus.dataset.kind = kind;
}

// =====================================================================
// Datos
// =====================================================================

async function refresh() {
  const { notes, folders } = await api.list();
  state.notes = notes;
  state.folders = folders;
  if (state.query) state.results = await api.search(state.query);
  // Si la nota abierta cambió de clave (carpeta renombrada...), la reemplazamos.
  if (state.current) {
    state.current = notes.find((note) => note.id === state.current.id) || state.current;
  }
  renderTree();
  renderMoveSelect();
}

function setCurrent(note) {
  state.current = note || null;
  if (note) state.targetFolder = note.folder;
  setSaveStatus('');
  renderTree();
  renderEditor();
}

async function flushSave() {
  if (!state.pendingSave) return;
  clearTimeout(state.saveTimer);
  const { key, content } = state.pendingSave;
  state.pendingSave = null;
  try {
    const saved = await api.save(key, content);
    const index = state.notes.findIndex((note) => note.id === key);
    if (index !== -1) state.notes[index] = saved;
    state.notes.sort((a, b) => b.updatedAt - a.updatedAt);
    if (state.current && state.current.id === key) state.current = saved;
    setSaveStatus('Guardado', 'ok');
    renderTree();
    renderHeader();
  } catch (error) {
    setSaveStatus('Error al guardar', 'error');
    notifyError('No se pudo guardar', error);
  }
}

function scheduleSave() {
  if (!state.current) return;
  state.pendingSave = { key: state.current.id, content: els.editor.value };
  setSaveStatus('Guardando…');
  clearTimeout(state.saveTimer);
  state.saveTimer = setTimeout(flushSave, SAVE_DELAY_MS);
}

// =====================================================================
// Acciones de notas
// =====================================================================

async function openNote(key) {
  if (state.current && state.current.id === key) return;
  await flushSave();
  const note = state.notes.find((n) => n.id === key) || (state.results || []).find((n) => n.id === key);
  setCurrent(note);
}

async function createNote(folder = state.targetFolder) {
  await flushSave();
  try {
    if (state.query) clearSearch(false);
    const note = await api.create(folder);
    if (folder) await updateSettings({ collapsedFolders: state.settings.collapsedFolders.filter((f) => f !== folder) });
    await refresh();
    setCurrent(note);
    if (state.settings.view === 'preview') setView('split');
    els.editor.focus();
    // Selecciona "Nueva nota" para poder escribir el título directamente.
    const end = els.editor.value.indexOf('\n');
    els.editor.setSelectionRange(2, end === -1 ? els.editor.value.length : end);
  } catch (error) {
    notifyError('No se pudo crear la nota', error);
  }
}

async function deleteCurrentNote() {
  if (!state.current) return;
  await flushSave();
  try {
    const deleted = await api.remove(state.current.id);
    if (!deleted) return;
    const visible = state.results || state.notes;
    const index = visible.findIndex((note) => note.id === state.current.id);
    await refresh();
    const list = state.results || state.notes;
    setCurrent(list[Math.min(index, list.length - 1)] || null);
    showToast('Nota eliminada');
  } catch (error) {
    notifyError('No se pudo eliminar', error);
  }
}

async function moveNote(key, folder) {
  if (state.current && state.current.id === key) await flushSave();
  try {
    const moved = await api.move(key, folder);
    const wasCurrent = state.current && state.current.id === key;
    await refresh();
    if (wasCurrent) setCurrent(moved);
    showToast(`Nota movida a «${folder || 'Sin carpeta'}»`, 'success');
  } catch (error) {
    notifyError('No se pudo mover la nota', error);
    renderMoveSelect();
  }
}

async function exportCurrentNote() {
  if (!state.current) return;
  await flushSave();
  try {
    const result = await api.exportPdf(state.current.id);
    if (!result.canceled) showToast(`PDF guardado en ${result.filePath}`, 'success');
  } catch (error) {
    notifyError('No se pudo exportar', error);
  }
}

// =====================================================================
// Acciones de carpetas
// =====================================================================

async function createFolder() {
  await flushSave();
  const name = await Dialogs.askText({
    title: 'Nueva carpeta',
    confirmLabel: 'Crear',
    onSubmit: (value) => api.createFolder(value),
  });
  if (!name) return;
  state.targetFolder = name;
  await refresh();
  showToast(`Carpeta «${name}» creada`, 'success');
}

async function renameFolder(oldName) {
  await flushSave();
  const name = await Dialogs.askText({
    title: `Renombrar «${oldName}»`,
    value: oldName,
    confirmLabel: 'Renombrar',
    onSubmit: (value) => api.renameFolder(oldName, value),
  });
  if (!name || name === oldName) return;
  if (state.current && state.current.folder === oldName) {
    state.current = { ...state.current, folder: name, id: `${name}/${state.current.id.split('/')[1]}` };
  }
  if (state.targetFolder === oldName) state.targetFolder = name;
  const collapsed = state.settings.collapsedFolders.map((f) => (f === oldName ? name : f));
  await updateSettings({ collapsedFolders: collapsed });
  await refresh();
  renderEditor();
}

async function deleteFolder(name) {
  await flushSave();
  try {
    const deleted = await api.deleteFolder(name);
    if (!deleted) return;
    if (state.targetFolder === name) state.targetFolder = ROOT;
    await refresh();
    if (state.current && state.current.folder === name) setCurrent(state.notes[0] || null);
    showToast(`Carpeta «${name}» eliminada`);
  } catch (error) {
    notifyError('No se pudo eliminar la carpeta', error);
  }
}

// =====================================================================
// Imágenes
// =====================================================================

const MIME_EXTENSION = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp' };

function insertImages(names, alt = 'imagen') {
  if (!state.current || names.length === 0) return;
  const folder = state.current.folder;
  const markdown = names.map((name) => `![${alt}](${Markdown.imagePath(name, folder)})`).join('\n');
  // Las imágenes van siempre en su propia línea.
  const before = els.editor.value.slice(0, els.editor.selectionStart);
  const prefix = before === '' || before.endsWith('\n') ? '' : '\n\n';
  EditorTools.insertAtCursor(els.editor, `${prefix}${markdown}\n`);
}

async function saveImageFiles(files) {
  const images = [...files].filter((file) => MIME_EXTENSION[file.type]);
  if (images.length === 0) return false;
  try {
    const names = [];
    for (const file of images) {
      const bytes = new Uint8Array(await file.arrayBuffer());
      names.push(await api.saveImage(bytes, MIME_EXTENSION[file.type]));
    }
    const alt = images.length === 1 && images[0].name ? images[0].name.replace(/\.[^.]+$/, '') : 'imagen';
    insertImages(names, alt);
    showToast(images.length === 1 ? 'Imagen añadida' : `${images.length} imágenes añadidas`, 'success');
  } catch (error) {
    notifyError('No se pudo añadir la imagen', error);
  }
  return true;
}

async function pickImages() {
  if (!state.current) return;
  try {
    insertImages(await api.pickImages());
  } catch (error) {
    notifyError('No se pudo añadir la imagen', error);
  }
}

// =====================================================================
// Búsqueda
// =====================================================================

const runSearch = debounce(async () => {
  await flushSave();
  state.query = els.search.value.trim();
  state.results = state.query ? await api.search(state.query) : null;
  renderTree();
}, SEARCH_DELAY_MS);

function clearSearch(render = true) {
  els.search.value = '';
  state.query = '';
  state.results = null;
  if (render) renderTree();
}

// =====================================================================
// Diálogos de ajustes y atajos
// =====================================================================

const settingsDialog = $('#settings-dialog');

function renderSettingsDialog() {
  const s = state.settings;
  if (!s) return;
  document.querySelectorAll('#theme-options [data-theme]').forEach((b) => b.classList.toggle('is-active', b.dataset.theme === s.theme));
  document.querySelectorAll('#font-options [data-font]').forEach((b) => b.classList.toggle('is-active', b.dataset.font === s.editorFont));
  document.querySelectorAll('#accent-options [data-accent]').forEach((b) => {
    b.classList.toggle('is-active', b.dataset.accent === s.accent);
    b.setAttribute('aria-checked', String(b.dataset.accent === s.accent));
  });
  $('#font-size').value = s.editorFontSize;
  $('#font-size-value').textContent = `${s.editorFontSize} px`;
  $('#spellcheck').checked = s.spellcheck;
}

function buildSettingsDialog(info) {
  const swatches = $('#accent-options');
  info.accents.forEach((color) => {
    swatches.append(
      el('button', { class: 'swatch', title: color, 'data-accent': color, role: 'radio', style: `--swatch:${color}` })
    );
  });
  swatches.querySelectorAll('.swatch').forEach((b) => b.style.setProperty('--swatch', b.dataset.accent));
  $('#notes-path').textContent = info.notesDirectory;
  $('#notes-path').title = info.notesDirectory;
  $('#about-line').textContent = `Electron Notes ${info.version} · Hecho con Electron, marked y DOMPurify`;

  $('#theme-options').addEventListener('click', (e) => {
    const b = e.target.closest('[data-theme]');
    if (b) updateSettings({ theme: b.dataset.theme });
  });
  $('#font-options').addEventListener('click', (e) => {
    const b = e.target.closest('[data-font]');
    if (b) updateSettings({ editorFont: b.dataset.font });
  });
  swatches.addEventListener('click', (e) => {
    const b = e.target.closest('[data-accent]');
    if (b) updateSettings({ accent: b.dataset.accent });
  });
  $('#font-size').addEventListener('input', (e) => {
    const size = Number(e.target.value);
    document.documentElement.style.setProperty('--editor-font-size', `${size}px`);
    $('#font-size-value').textContent = `${size} px`;
  });
  $('#font-size').addEventListener('change', (e) => updateSettings({ editorFontSize: Number(e.target.value) }));
  $('#spellcheck').addEventListener('change', (e) => updateSettings({ spellcheck: e.target.checked }));
  $('#open-notes-folder').addEventListener('click', () => api.openNotesFolder());
}

function openSettings() {
  renderSettingsDialog();
  settingsDialog.showModal();
  document.activeElement.blur();
}

function buildShortcuts(platform) {
  const mod = platform === 'darwin' ? '⌘' : 'Ctrl';
  const alt = platform === 'darwin' ? '⌥' : 'Alt';
  const rows = [
    [`${mod} N`, 'Nueva nota'],
    [`${mod} ⇧ N`, 'Nueva carpeta'],
    [`${mod} F`, 'Buscar en todas las notas'],
    [`${mod} E`, 'Cambiar vista: editor, dividida o lectura'],
    [`${mod} \\`, 'Mostrar u ocultar la barra lateral'],
    [`${mod} B`, 'Negrita'],
    [`${mod} I`, 'Cursiva'],
    [`${mod} K`, 'Enlace'],
    [`${mod} ${alt} 1`, 'Título'],
    [`${mod} ${alt} C`, 'Código'],
    [`${mod} ⇧ I`, 'Insertar imagen (también puedes pegarla o arrastrarla)'],
    [`${mod} P`, 'Exportar la nota a PDF'],
    ['Enter en una lista', 'Continúa la lista (Enter dos veces para salir)'],
    ['Tab', 'Sangría de dos espacios'],
    ['Esc en el buscador', 'Limpiar la búsqueda'],
  ];
  const table = $('#shortcuts-table');
  rows.forEach(([keys, action]) => {
    table.append(el('tr', {}, [el('td', {}, [el('kbd', { text: keys })]), el('td', { text: action })]));
  });
  $('#search-kbd').textContent = `${mod} F`;
}

// =====================================================================
// Eventos
// =====================================================================

const updatePreview = debounce(renderPreview, 80);

els.editor.addEventListener('input', () => {
  updatePreview();
  renderStatusBar();
  scheduleSave();
});

els.editor.addEventListener('keydown', (event) => {
  if (event.key === 'Tab' && !event.shiftKey) {
    event.preventDefault();
    EditorTools.insertAtCursor(els.editor, '  ');
  } else if (event.key === 'Enter') {
    EditorTools.handleEnter(els.editor, event);
  }
});

// Pegar imágenes desde el portapapeles (capturas de pantalla, por ejemplo).
els.editor.addEventListener('paste', async (event) => {
  const files = event.clipboardData && event.clipboardData.files;
  if (files && files.length > 0 && [...files].some((f) => MIME_EXTENSION[f.type])) {
    event.preventDefault();
    await saveImageFiles(files);
  }
});

// Arrastrar imágenes al editor.
const editorWrap = els.editor.parentElement;
editorWrap.addEventListener('dragover', (event) => {
  if (event.dataTransfer.types.includes('Files')) {
    event.preventDefault();
    els.dropHint.hidden = false;
  }
});
editorWrap.addEventListener('dragleave', (event) => {
  if (!editorWrap.contains(event.relatedTarget)) els.dropHint.hidden = true;
});
editorWrap.addEventListener('drop', async (event) => {
  els.dropHint.hidden = true;
  if (event.dataTransfer.files.length > 0) {
    event.preventDefault();
    await saveImageFiles(event.dataTransfer.files);
  }
});
// Evita que soltar un fichero fuera del editor haga navegar a la ventana.
window.addEventListener('dragover', (event) => event.preventDefault());
window.addEventListener('drop', (event) => event.preventDefault());

// Barra lateral: clics en notas y carpetas.
els.tree.addEventListener('click', (event) => {
  const action = event.target.closest('[data-folder-action]');
  if (action) {
    event.stopPropagation();
    const folder = action.closest('[data-folder]').dataset.folder;
    if (action.dataset.folderAction === 'new') createNote(folder);
    if (action.dataset.folderAction === 'rename') renameFolder(folder);
    if (action.dataset.folderAction === 'delete') deleteFolder(folder);
    return;
  }
  const toggle = event.target.closest('[data-folder-toggle]');
  if (toggle) {
    state.targetFolder = toggle.dataset.folderToggle;
    toggleFolder(toggle.dataset.folderToggle);
    return;
  }
  const item = event.target.closest('.note-item');
  if (item) openNote(item.dataset.key);
});

els.tree.addEventListener('keydown', (event) => {
  const item = event.target.closest('.note-item, .folder__header');
  if (!item) return;
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    item.click();
  }
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    const focusable = [...els.tree.querySelectorAll('.note-item, .folder__header')].filter((n) => n.offsetParent);
    const next = focusable[focusable.indexOf(item) + (event.key === 'ArrowDown' ? 1 : -1)];
    if (next) next.focus();
  }
});

// Arrastrar notas a otra carpeta.
els.tree.addEventListener('dragstart', (event) => {
  const item = event.target.closest('.note-item');
  if (!item) return;
  state.dragKey = item.dataset.key;
  event.dataTransfer.effectAllowed = 'move';
  event.dataTransfer.setData('text/plain', item.dataset.key);
  item.classList.add('is-dragging');
});
els.tree.addEventListener('dragend', () => {
  state.dragKey = null;
  els.tree.querySelectorAll('.is-dragging, .is-drop-target').forEach((n) => n.classList.remove('is-dragging', 'is-drop-target'));
});
els.tree.addEventListener('dragover', (event) => {
  const folder = event.target.closest('[data-folder]');
  if (!state.dragKey || !folder) return;
  event.preventDefault();
  els.tree.querySelectorAll('.is-drop-target').forEach((n) => n.classList.remove('is-drop-target'));
  folder.classList.add('is-drop-target');
});
els.tree.addEventListener('drop', (event) => {
  const folder = event.target.closest('[data-folder]');
  if (!state.dragKey || !folder) return;
  event.preventDefault();
  event.stopPropagation();
  const note = state.notes.find((n) => n.id === state.dragKey);
  if (note && note.folder !== folder.dataset.folder) moveNote(note.id, folder.dataset.folder);
});

// Botones.
$('#new-note').addEventListener('click', () => createNote());
$('#empty-new-note').addEventListener('click', () => createNote());
$('#new-folder').addEventListener('click', createFolder);
$('#delete-note').addEventListener('click', deleteCurrentNote);
$('#export-pdf').addEventListener('click', exportCurrentNote);
$('#insert-image').addEventListener('click', pickImages);
$('#open-settings').addEventListener('click', openSettings);
$('#toggle-sidebar').addEventListener('click', () => updateSettings({ sidebarCollapsed: !state.settings.sidebarCollapsed }));
els.moveSelect.addEventListener('change', () => {
  if (state.current) moveNote(state.current.id, els.moveSelect.value);
});
document.querySelectorAll('.topbar [data-view]').forEach((btn) => btn.addEventListener('click', () => setView(btn.dataset.view)));
document.querySelectorAll('[data-format]').forEach((btn) => {
  btn.addEventListener('mousedown', (event) => event.preventDefault()); // no robar el foco al editor
  btn.addEventListener('click', () => applyFormat(btn.dataset.format));
});

function applyFormat(action) {
  if (!state.current) return;
  if (state.settings.view === 'preview') setView('split');
  EditorTools.apply(els.editor, action);
}

els.search.addEventListener('input', runSearch);
els.search.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    clearSearch();
    els.search.blur();
  }
});

// Menú nativo.
api.onMenu('menu:new-note', () => createNote());
api.onMenu('menu:new-folder', createFolder);
api.onMenu('menu:insert-image', pickImages);
api.onMenu('menu:export-pdf', exportCurrentNote);
api.onMenu('menu:settings', openSettings);
api.onMenu('menu:shortcuts', () => {
  $('#shortcuts-dialog').showModal();
  document.activeElement.blur();
});
api.onMenu('menu:toggle-sidebar', () => updateSettings({ sidebarCollapsed: !state.settings.sidebarCollapsed }));
api.onMenu('menu:format', applyFormat);
api.onMenu('menu:toggle-view', () => setView(VIEWS[(VIEWS.indexOf(state.settings.view) + 1) % VIEWS.length]));
api.onMenu('menu:focus-search', () => {
  if (state.settings.sidebarCollapsed) updateSettings({ sidebarCollapsed: false });
  els.search.focus();
  els.search.select();
});

// Guarda lo pendiente si se cierra la ventana justo después de escribir.
window.addEventListener('beforeunload', () => {
  if (state.pendingSave) api.save(state.pendingSave.key, state.pendingSave.content);
});

// Las fechas relativas ("hace 3 min") se actualizan cada minuto.
setInterval(() => {
  if (!document.querySelector('.is-dragging')) renderTree();
  renderStatusBar();
}, 60 * 1000);

// =====================================================================
// Arranque
// =====================================================================

(async function init() {
  Icons.hydrate();
  const info = await api.init();
  state.settings = info.settings;
  state.accents = info.accents;
  document.body.dataset.platform = info.platform;
  buildSettingsDialog(info);
  buildShortcuts(info.platform);
  applySettings();
  await refresh();
  setCurrent(state.notes[0] || null);
})();
