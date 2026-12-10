'use strict';

const { test, describe, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {
  NotesStore,
  searchNotes,
  titleFrom,
  parseKey,
  validateFolderName,
  rebaseAssetLinks,
  assetNamesIn,
} = require('../src/main/notes-store');

// PNG de 1x1 píxel para las pruebas de imágenes.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64'
);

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

describe('notas', () => {
  test('crea una nota y la guarda como fichero .md', async () => {
    const note = await store.create('', '# Lista de la compra\n\n- pan');
    assert.equal(note.title, 'Lista de la compra');
    assert.equal(note.folder, '');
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
    const a = await store.create('', '# A');
    const b = await store.create('', '# B');
    const past = new Date(Date.now() - 60_000);
    await fs.utimes(path.join(dir, `${a.id}.md`), past, past);
    const { notes } = await store.list();
    assert.deepEqual(notes.map((n) => n.id), [b.id, a.id]);
  });

  test('elimina una nota', async () => {
    const note = await store.create();
    await store.remove(note.id);
    assert.equal((await store.list()).notes.length, 0);
  });

  test('rechaza claves que intentan salir de la carpeta de notas', async () => {
    await assert.rejects(() => store.read('../../etc/passwd'), /no válido/);
    await assert.rejects(() => store.read('../abcdefgh1234'), /punto/);
    await assert.rejects(() => store.save('../fuera', 'x'), /no válido/);
    await assert.rejects(() => store.read('../secreto/abcdefgh1234'), /no válido|no puede/);
  });

  test('ignora ficheros que no son notas de la app', async () => {
    await fs.writeFile(path.join(dir, 'README.txt'), 'hola');
    await fs.writeFile(path.join(dir, 'Mal Nombre.md'), 'hola');
    await store.create('', '# Válida');
    assert.equal((await store.list()).notes.length, 1);
  });

  test('título por defecto cuando la nota está vacía', () => {
    assert.equal(titleFrom(''), 'Sin título');
    assert.equal(titleFrom('\n\n   \n'), 'Sin título');
    assert.equal(titleFrom('##   '), 'Sin título');
  });
});

describe('carpetas', () => {
  test('crea una carpeta y una nota dentro', async () => {
    await store.createFolder('Trabajo');
    const note = await store.create('Trabajo', '# Reunión');
    assert.equal(note.id, `Trabajo/${note.id.split('/')[1]}`);
    assert.equal(note.folder, 'Trabajo');
    const { folders, notes } = await store.list();
    assert.deepEqual(folders, [{ name: 'Trabajo', count: 1 }]);
    assert.equal(notes[0].folder, 'Trabajo');
  });

  test('no permite carpetas duplicadas (sin distinguir mayúsculas)', async () => {
    await store.createFolder('Ideas');
    await assert.rejects(() => store.createFolder('ideas'), /Ya existe/);
  });

  test('valida los nombres de carpeta', () => {
    assert.equal(validateFolderName('  Recetas  '), 'Recetas');
    assert.throws(() => validateFolderName(''), /vacío/);
    assert.throws(() => validateFolderName('a/b'), /no puede contener/);
    assert.throws(() => validateFolderName('..'), /punto/);
    assert.throws(() => validateFolderName('assets'), /reservado/);
    assert.throws(() => validateFolderName('x'.repeat(61)), /60/);
  });

  test('la carpeta de imágenes no aparece como carpeta de notas', async () => {
    assert.deepEqual((await store.list()).folders, []);
  });

  test('renombra una carpeta conservando sus notas', async () => {
    await store.createFolder('Viejo');
    const note = await store.create('Viejo', '# Dentro');
    await store.renameFolder('Viejo', 'Nuevo');
    const { folders, notes } = await store.list();
    assert.deepEqual(folders.map((f) => f.name), ['Nuevo']);
    assert.equal(notes[0].id, `Nuevo/${note.id.split('/')[1]}`);
  });

  test('permite cambiar solo las mayúsculas de una carpeta', async () => {
    await store.createFolder('trabajo');
    assert.equal(await store.renameFolder('trabajo', 'Trabajo'), 'Trabajo');
  });

  test('elimina una carpeta con sus notas', async () => {
    await store.createFolder('Temporal');
    await store.create('Temporal');
    await store.deleteFolder('Temporal');
    const { folders, notes } = await store.list();
    assert.equal(folders.length, 0);
    assert.equal(notes.length, 0);
  });

  test('mueve una nota entre carpetas', async () => {
    await store.createFolder('Destino');
    const note = await store.create('', '# Para mover');
    const moved = await store.move(note.id, 'Destino');
    assert.equal(moved.folder, 'Destino');
    assert.equal(moved.content, '# Para mover');
    await assert.rejects(() => store.read(note.id));
  });

  test('no mueve a una carpeta que no existe', async () => {
    const note = await store.create();
    await assert.rejects(() => store.move(note.id, 'NoExiste'), /no existe/);
  });

  test('ordena las carpetas alfabéticamente', async () => {
    for (const name of ['zeta', 'Alfa', 'beta']) await store.createFolder(name);
    assert.deepEqual(await store.listFolders(), ['Alfa', 'beta', 'zeta']);
  });

  test('parseKey separa carpeta e id', () => {
    assert.deepEqual(parseKey('abcdefgh1234'), { folder: '', id: 'abcdefgh1234' });
    assert.deepEqual(parseKey('Mis notas/abcdefgh1234'), { folder: 'Mis notas', id: 'abcdefgh1234' });
  });
});

describe('imágenes', () => {
  test('guarda una imagen en assets con un nombre seguro', async () => {
    const name = await store.saveAsset(PNG, 'png');
    assert.match(name, /^[a-z0-9]+-[a-f0-9]{8}\.png$/);
    assert.deepEqual(await fs.readFile(path.join(dir, 'assets', name)), PNG);
  });

  test('normaliza .jpeg a .jpg y rechaza formatos no soportados', async () => {
    assert.match(await store.saveAsset(PNG, 'JPEG'), /\.jpg$/);
    await assert.rejects(() => store.saveAsset(PNG, 'svg'), /no soportado/);
    await assert.rejects(() => store.saveAsset(PNG, 'exe'), /no soportado/);
  });

  test('no sirve rutas que no son imágenes de la app', () => {
    assert.throws(() => store.assetPath('../notes.md'), /no válida/);
    assert.throws(() => store.assetPath('foto.png'), /no válida/);
  });

  test('al mover una nota se ajustan las rutas relativas de sus imágenes', async () => {
    await store.createFolder('Fotos');
    const name = await store.saveAsset(PNG, 'png');
    const note = await store.create('', `# Viaje\n\n![playa](assets/${name})`);
    const moved = await store.move(note.id, 'Fotos');
    assert.match(moved.content, new RegExp(`\\(\\.\\./assets/${name}\\)`));
    const back = await store.move(moved.id, '');
    assert.match(back.content, new RegExp(`\\(assets/${name}\\)`));
  });

  test('rebaseAssetLinks solo cambia la profundidad cuando hace falta', () => {
    const md = '![a](assets/x-1a2b3c4d.png) <img src="assets/y-1a2b3c4d.png">';
    assert.equal(rebaseAssetLinks(md, '', ''), md);
    assert.equal(
      rebaseAssetLinks(md, '', 'Carpeta'),
      '![a](../assets/x-1a2b3c4d.png) <img src="../assets/y-1a2b3c4d.png">'
    );
    assert.equal(rebaseAssetLinks(rebaseAssetLinks(md, '', 'A'), 'A', 'B'), rebaseAssetLinks(md, '', 'B'));
  });

  test('convierte las imágenes de una nota a data URIs para el PDF', async () => {
    const name = await store.saveAsset(PNG, 'png');
    assert.deepEqual(assetNamesIn(`![x](../assets/${name}) ![y](https://ejemplo.com/a.png)`), [name]);
    const uris = await store.assetsAsDataUris(`![x](assets/${name})`);
    assert.match(uris[name], /^data:image\/png;base64,/);
  });
});

describe('búsqueda', () => {
  const notes = [
    { title: 'Reunión', folder: 'Trabajo', content: 'Revisar el presupuesto con Ana' },
    { title: 'Compra', folder: '', content: 'Pan, leche y café' },
  ];

  test('ignora mayúsculas y acentos y exige todos los términos', () => {
    assert.equal(searchNotes(notes, 'reunion').length, 1);
    assert.equal(searchNotes(notes, 'CAFE').length, 1);
    assert.equal(searchNotes(notes, 'presupuesto ana').length, 1);
    assert.equal(searchNotes(notes, 'presupuesto leche').length, 0);
    assert.equal(searchNotes(notes, '   ').length, 2);
  });

  test('también busca por nombre de carpeta', () => {
    assert.deepEqual(searchNotes(notes, 'trabajo').map((n) => n.title), ['Reunión']);
  });
});
