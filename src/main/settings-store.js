'use strict';

const fs = require('node:fs/promises');

/*
 * Preferencias del usuario guardadas en settings.json. Todo lo que llega del
 * renderer pasa por sanitize(), así un valor raro nunca llega a guardarse.
 */

const ACCENTS = ['#7c8cff', '#4cc38a', '#f5a524', '#ff6b8b', '#38bdf8', '#a78bfa'];

const DEFAULTS = Object.freeze({
  theme: 'system', // 'system' | 'dark' | 'light'
  accent: ACCENTS[0],
  editorFontSize: 15,
  editorFont: 'mono', // 'mono' | 'sans'
  spellcheck: true,
  view: 'split', // 'editor' | 'split' | 'preview'
  sidebarCollapsed: false,
  collapsedFolders: [],
  windowBounds: null,
});

const VALIDATORS = {
  theme: (v) => ['system', 'dark', 'light'].includes(v),
  accent: (v) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v),
  editorFontSize: (v) => Number.isInteger(v) && v >= 12 && v <= 22,
  editorFont: (v) => ['mono', 'sans'].includes(v),
  spellcheck: (v) => typeof v === 'boolean',
  view: (v) => ['editor', 'split', 'preview'].includes(v),
  sidebarCollapsed: (v) => typeof v === 'boolean',
  collapsedFolders: (v) => Array.isArray(v) && v.length <= 500 && v.every((f) => typeof f === 'string' && f.length <= 60),
  windowBounds: (v) =>
    v === null ||
    (typeof v === 'object' &&
      ['x', 'y', 'width', 'height'].every((k) => Number.isFinite(v[k])) &&
      v.width >= 400 &&
      v.height >= 300),
};

/** Se queda solo con las claves conocidas y con valores válidos. */
function sanitize(partial) {
  const clean = {};
  if (!partial || typeof partial !== 'object') return clean;
  for (const [key, value] of Object.entries(partial)) {
    if (VALIDATORS[key] && VALIDATORS[key](value)) clean[key] = value;
  }
  return clean;
}

class SettingsStore {
  constructor(file) {
    this.file = file;
    this.values = { ...DEFAULTS };
  }

  async load() {
    try {
      const raw = JSON.parse(await fs.readFile(this.file, 'utf8'));
      this.values = { ...DEFAULTS, ...sanitize(raw) };
    } catch {
      this.values = { ...DEFAULTS };
    }
    return this.get();
  }

  get() {
    return { ...this.values };
  }

  async set(partial) {
    this.values = { ...this.values, ...sanitize(partial) };
    const tmp = `${this.file}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(this.values, null, 2), 'utf8');
    await fs.rename(tmp, this.file);
    return this.get();
  }
}

module.exports = { SettingsStore, DEFAULTS, ACCENTS, sanitize };
