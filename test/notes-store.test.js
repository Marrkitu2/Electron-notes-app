'use strict';

const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { NotesStore, searchNotes } = require('../src/main/notes-store');
const { buildPdfHtml } = require('../src/main/pdf-template');

let dir;
let store;

beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'notes-test-'));
  store = new NotesStore(dir);
  await store.init();
});

afterEach(async () => {
  await fs.rm(dir, { recursive: true, force: true });
});

test('crea una nota y la guarda como fichero .md', async () => {
  const note = await store.create('# Lista de la compra\n\n- pan');
  assert.equal(note.title, 'Lista de la compra');
  const file = await fs.readFile(path.join(dir, `${note.id}.md`), 'utf8');
  assert.equal(file, '# Lista de la compra\n\n- pan');
});

test('guarda cambios y actualiza el título', async () => {
  const note = await store.create();
  const saved = await store.save(note.id, '# Título nuevo\ntexto');
  assert.equal(saved.title, 'Título nuevo');
  assert.equal((await store.read(note.id)).content, '# Título nuevo\ntexto');
});

test('lista las notas de la más reciente a la más antigua', async () => {
  const a = await store.create('# A');
  const b = await store.create('# B');
  const past = new Date(Date.now() - 60_000);
  await fs.utimes(path.join(dir, `${a.id}.md`), past, past);
  const notes = await store.list();
  assert.deepEqual(notes.map((n) => n.id), [b.id, a.id]);
});

test('elimina una nota', async () => {
  const note = await store.create();
  await store.remove(note.id);
  assert.equal((await store.list()).length, 0);
});

test('rechaza ids que intentan salir de la carpeta de notas', async () => {
  await assert.rejects(() => store.read('../../etc/passwd'), /no válido/);
  await assert.rejects(() => store.save('../fuera', 'x'), /no válido/);
});

test('ignora ficheros que no son notas de la app', async () => {
  await fs.writeFile(path.join(dir, 'README.txt'), 'hola');
  await fs.writeFile(path.join(dir, 'Mal Nombre.md'), 'hola');
  await store.create('# Válida');
  const notes = await store.list();
  assert.equal(notes.length, 1);
});

test('título por defecto cuando la nota está vacía', () => {
  assert.equal(NotesStore.titleFrom(''), 'Sin título');
  assert.equal(NotesStore.titleFrom('\n\n   \n'), 'Sin título');
  assert.equal(NotesStore.titleFrom('##   '), 'Sin título');
});

test('la búsqueda ignora mayúsculas y acentos y exige todos los términos', () => {
  const notes = [
    { title: 'Reunión', content: 'Revisar el presupuesto con Ana' },
    { title: 'Compra', content: 'Pan, leche y café' },
  ];
  assert.equal(searchNotes(notes, 'reunion').length, 1);
  assert.equal(searchNotes(notes, 'CAFE').length, 1);
  assert.equal(searchNotes(notes, 'presupuesto ana').length, 1);
  assert.equal(searchNotes(notes, 'presupuesto leche').length, 0);
  assert.equal(searchNotes(notes, '   ').length, 2);
});

test('el HTML del PDF escapa el título y desactiva scripts mediante CSP', () => {
  const html = buildPdfHtml({ title: '<b>x</b>', content: '# Hola', updatedAt: Date.now() });
  assert.match(html, /<title>&lt;b&gt;x&lt;\/b&gt;<\/title>/);
  assert.match(html, /default-src 'none'/);
  assert.match(html, /<h1>Hola<\/h1>/);
});
