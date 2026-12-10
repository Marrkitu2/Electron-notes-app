'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');

// Solo aceptamos ids generados por la propia app: evita rutas tipo "../../etc".
const ID_PATTERN = /^[a-z0-9]{8,40}$/;

/**
 * Guarda cada nota como un fichero .md independiente dentro de una carpeta.
 * Así las notas son legibles y portables fuera de la aplicación.
 */
class NotesStore {
  constructor(directory) {
    this.directory = directory;
  }

  async init() {
    await fs.mkdir(this.directory, { recursive: true });
  }

  static isValidId(id) {
    return typeof id === 'string' && ID_PATTERN.test(id);
  }

  static titleFrom(content) {
    const firstLine = content
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => line.length > 0);
    if (!firstLine) return 'Sin título';
    const title = firstLine.replace(/^#+\s*/, '').trim();
    return title.slice(0, 80) || 'Sin título';
  }

  filePath(id) {
    if (!NotesStore.isValidId(id)) {
      throw new Error(`Id de nota no válido: ${id}`);
    }
    return path.join(this.directory, `${id}.md`);
  }

  async list() {
    const entries = await fs.readdir(this.directory, { withFileTypes: true });
    const notes = await Promise.all(
      entries
        .filter((entry) => entry.isFile() && entry.name.endsWith('.md'))
        .map((entry) => entry.name.slice(0, -3))
        .filter(NotesStore.isValidId)
        .map((id) => this.read(id))
    );
    return notes.sort((a, b) => b.updatedAt - a.updatedAt);
  }

  async read(id) {
    const file = this.filePath(id);
    const [content, stats] = await Promise.all([fs.readFile(file, 'utf8'), fs.stat(file)]);
    return {
      id,
      title: NotesStore.titleFrom(content),
      content,
      updatedAt: stats.mtimeMs,
    };
  }

  async create(content = '# Nueva nota\n\n') {
    const id = Date.now().toString(36) + crypto.randomBytes(4).toString('hex');
    await fs.writeFile(this.filePath(id), content, 'utf8');
    return this.read(id);
  }

  async save(id, content) {
    if (typeof content !== 'string') {
      throw new Error('El contenido de la nota debe ser texto');
    }
    // Escritura atómica: primero a un temporal y luego rename, para no
    // dejar una nota a medias si la app se cierra mientras guarda.
    const file = this.filePath(id);
    const tmp = `${file}.tmp`;
    await fs.writeFile(tmp, content, 'utf8');
    await fs.rename(tmp, file);
    return this.read(id);
  }

  async remove(id) {
    await fs.rm(this.filePath(id), { force: true });
  }
}

/**
 * Búsqueda sencilla sin distinguir mayúsculas ni acentos.
 * Devuelve las notas cuyo título o contenido contiene todos los términos.
 */
function normalize(text) {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
}

function searchNotes(notes, query) {
  const terms = normalize(query).split(/\s+/).filter(Boolean);
  if (terms.length === 0) return notes;
  return notes.filter((note) => {
    const haystack = normalize(`${note.title}\n${note.content}`);
    return terms.every((term) => haystack.includes(term));
  });
}

module.exports = { NotesStore, searchNotes, normalize };
