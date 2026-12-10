'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { SettingsStore, DEFAULTS, sanitize } = require('../src/main/settings-store');
const { buildPdfHtml } = require('../src/main/pdf-template');

describe('ajustes', () => {
  test('descarta claves desconocidas y valores no válidos', () => {
    assert.deepEqual(
      sanitize({ theme: 'light', accent: 'rojo', editorFontSize: 99, hack: true, spellcheck: false }),
      { theme: 'light', spellcheck: false }
    );
    assert.deepEqual(sanitize(null), {});
  });

  test('usa los valores por defecto si el fichero no existe o está corrupto', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'settings-test-'));
    const file = path.join(dir, 'settings.json');
    const settings = new SettingsStore(file);
    assert.deepEqual(await settings.load(), DEFAULTS);

    await fs.writeFile(file, '{ no es json');
    assert.deepEqual(await settings.load(), DEFAULTS);
    await fs.rm(dir, { recursive: true, force: true });
  });

  test('guarda y vuelve a cargar los cambios', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'settings-test-'));
    const file = path.join(dir, 'settings.json');
    await new SettingsStore(file).set({ theme: 'dark', editorFontSize: 18 });
    const reloaded = await new SettingsStore(file).load();
    assert.equal(reloaded.theme, 'dark');
    assert.equal(reloaded.editorFontSize, 18);
    await fs.rm(dir, { recursive: true, force: true });
  });
});

describe('PDF', () => {
  test('escapa el título y bloquea scripts con CSP', () => {
    const html = buildPdfHtml({ title: '<b>x</b>', content: '# Hola', updatedAt: Date.now(), folder: '' });
    assert.match(html, /<title>&lt;b&gt;x&lt;\/b&gt;<\/title>/);
    assert.match(html, /default-src 'none'/);
    assert.match(html, /<h1>Hola<\/h1>/);
  });

  test('incrusta las imágenes de la nota como data URIs', () => {
    const name = 'abc123-1a2b3c4d.png';
    const html = buildPdfHtml(
      { title: 'Fotos', content: `![foto](../assets/${name})`, updatedAt: Date.now(), folder: 'Viajes' },
      { [name]: 'data:image/png;base64,AAAA' }
    );
    assert.match(html, /<img src="data:image\/png;base64,AAAA"/);
    assert.match(html, /Viajes/);
  });
});
