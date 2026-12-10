'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');

/*
 * Estructura en disco (todo dentro de la carpeta de datos de la app):
 *
 *   notes/
 *   ├── assets/                 imágenes pegadas o insertadas en las notas
 *   │   └── lk3j2a9f-1c2d3e4f.png
 *   ├── Trabajo/                una carpeta creada por el usuario
 *   │   └── lk3j1x0a4b5c6d7e.md
 *   └── lk3j0p2b8a9b0c1d.md     nota sin carpeta
 *
 * Cada nota es un fichero .md normal, así que se pueden abrir y editar con
 * cualquier otro editor (VS Code, Obsidian, Typora...).
 *
 * Una nota se identifica por su "clave": "id" si está en la raíz o
 * "Carpeta/id" si está dentro de una carpeta.
 */

const ASSETS_DIR = 'assets';
const NOTE_ID = /^[a-z0-9]{8,40}$/;
const ASSET_NAME = /^[a-z0-9]+-[a-f0-9]{8}\.(png|jpe?g|gif|webp)$/;
const IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp']);
const FORBIDDEN_FOLDER_CHARS = /[\\/:*?"<>|\u0000-\u001f]/;
const MAX_FOLDER_NAME = 60;

class StoreError extends Error {}

function newId() {
  return Date.now().toString(36) + crypto.randomBytes(4).toString('hex');
}

function titleFrom(content) {
  const firstLine = content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line.length > 0);
  if (!firstLine) return 'Sin título';
  const title = firstLine.replace(/^#+\s*/, '').trim();
  return title.slice(0, 80) || 'Sin título';
}

/** Valida y normaliza el nombre de una carpeta. Devuelve el nombre limpio. */
function validateFolderName(name) {
  if (typeof name !== 'string') throw new StoreError('El nombre de la carpeta debe ser texto');
  const clean = name.trim();
  if (!clean) throw new StoreError('El nombre de la carpeta no puede estar vacío');
  if (clean.length > MAX_FOLDER_NAME) {
    throw new StoreError(`El nombre no puede superar los ${MAX_FOLDER_NAME} caracteres`);
  }
  if (FORBIDDEN_FOLDER_CHARS.test(clean)) {
    throw new StoreError('El nombre no puede contener \\ / : * ? " < > |');
  }
  if (clean.startsWith('.')) throw new StoreError('El nombre no puede empezar por un punto');
  if (clean.toLowerCase() === ASSETS_DIR) {
    throw new StoreError(`"${ASSETS_DIR}" es un nombre reservado para las imágenes`);
  }
  return clean;
}

/** Separa una clave "Carpeta/id" en sus partes y las valida. */
function parseKey(key) {
  if (typeof key !== 'string') throw new StoreError('Clave de nota no válida');
  const slash = key.indexOf('/');
  const folder = slash === -1 ? '' : key.slice(0, slash);
  const id = slash === -1 ? key : key.slice(slash + 1);
  if (!NOTE_ID.test(id)) throw new StoreError(`Id de nota no válido: ${key}`);
  if (folder) validateFolderName(folder);
  return { folder, id };
}

function makeKey(folder, id) {
  return folder ? `${folder}/${id}` : id;
}

/**
 * Las imágenes se enlazan con rutas relativas a la nota ("assets/x.png" desde
 * la raíz y "../assets/x.png" desde una carpeta), para que también se vean al
 * abrir el .md en otro editor. Al mover una nota cambiamos esa ruta.
 */
function rebaseAssetLinks(content, fromFolder, toFolder) {
  if (Boolean(fromFolder) === Boolean(toFolder)) return content;
  const pattern = /(\]\(|src=["'])(\.\.\/)?assets\//g;
  return content.replace(pattern, (_match, prefix) => `${prefix}${toFolder ? '../' : ''}assets/`);
}

/** Nombres de las imágenes de la app que aparecen en una nota. */
function assetNamesIn(content) {
  const names = new Set();
  const pattern = /(?:\.\.\/)?assets\/([a-z0-9]+-[a-f0-9]{8}\.(?:png|jpe?g|gif|webp))/g;
  for (const match of content.matchAll(pattern)) names.add(match[1]);
  return [...names];
}

class NotesStore {
  constructor(directory) {
    this.directory = directory;
    this.assetsDirectory = path.join(directory, ASSETS_DIR);
  }

  async init() {
    await fs.mkdir(this.assetsDirectory, { recursive: true });
  }

  folderPath(folder) {
    return folder ? path.join(this.directory, validateFolderName(folder)) : this.directory;
  }

  notePath(key) {
    const { folder, id } = parseKey(key);
    return path.join(this.folderPath(folder), `${id}.md`);
  }

  async exists(file) {
    try {
      await fs.access(file);
      return true;
    } catch {
      return false;
    }
  }

  // ---------- Notas ----------

  async readNotesIn(folder) {
    const entries = await fs.readdir(this.folderPath(folder), { withFileTypes: true });
    const ids = entries
      .filter((entry) => entry.isFile() && entry.name.endsWith('.md'))
      .map((entry) => entry.name.slice(0, -3))
      .filter((id) => NOTE_ID.test(id));
    return Promise.all(ids.map((id) => this.read(makeKey(folder, id))));
  }

  /** Devuelve todas las carpetas y todas las notas (más recientes primero). */
  async list() {
    const folders = await this.listFolders();
    const groups = await Promise.all(['', ...folders].map((folder) => this.readNotesIn(folder)));
    const notes = groups.flat().sort((a, b) => b.updatedAt - a.updatedAt);
    return {
      folders: folders.map((name) => ({
        name,
        count: notes.filter((note) => note.folder === name).length,
      })),
      notes,
    };
  }

  async read(key) {
    const { folder, id } = parseKey(key);
    const file = this.notePath(key);
    const [content, stats] = await Promise.all([fs.readFile(file, 'utf8'), fs.stat(file)]);
    return {
      id: makeKey(folder, id),
      folder,
      title: titleFrom(content),
      content,
      updatedAt: stats.mtimeMs,
    };
  }

  async create(folder = '', content = '# Nueva nota\n\n') {
    const dir = this.folderPath(folder);
    if (!(await this.exists(dir))) throw new StoreError(`La carpeta "${folder}" no existe`);
    const key = makeKey(folder, newId());
    await fs.writeFile(this.notePath(key), content, 'utf8');
    return this.read(key);
  }

  async save(key, content) {
    if (typeof content !== 'string') throw new StoreError('El contenido de la nota debe ser texto');
    // Escritura atómica: primero a un temporal y luego rename, para no dejar
    // una nota a medias si la app se cierra mientras guarda.
    const file = this.notePath(key);
    const tmp = `${file}.tmp`;
    await fs.writeFile(tmp, content, 'utf8');
    await fs.rename(tmp, file);
    return this.read(key);
  }

  async remove(key) {
    await fs.rm(this.notePath(key), { force: true });
  }

  /** Mueve una nota a otra carpeta y devuelve la nota con su nueva clave. */
  async move(key, targetFolder) {
    const { folder, id } = parseKey(key);
    const target = targetFolder ? validateFolderName(targetFolder) : '';
    if (folder === target) return this.read(key);
    if (!(await this.exists(this.folderPath(target)))) {
      throw new StoreError(`La carpeta "${target}" no existe`);
    }
    const note = await this.read(key);
    const newKey = makeKey(target, id);
    await fs.writeFile(this.notePath(newKey), rebaseAssetLinks(note.content, folder, target), 'utf8');
    await fs.rm(this.notePath(key));
    return this.read(newKey);
  }

  // ---------- Carpetas ----------

  async listFolders() {
    const entries = await fs.readdir(this.directory, { withFileTypes: true });
    return entries
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .filter((name) => {
        try {
          return validateFolderName(name) === name;
        } catch {
          return false;
        }
      })
      .sort((a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' }));
  }

  async findFolder(name) {
    const lower = name.toLowerCase();
    return (await this.listFolders()).find((folder) => folder.toLowerCase() === lower);
  }

  async createFolder(name) {
    const clean = validateFolderName(name);
    if (await this.findFolder(clean)) throw new StoreError(`Ya existe una carpeta llamada "${clean}"`);
    await fs.mkdir(this.folderPath(clean));
    return clean;
  }

  async renameFolder(oldName, newName) {
    const from = validateFolderName(oldName);
    const to = validateFolderName(newName);
    if (from === to) return to;
    const existing = await this.findFolder(to);
    // Permitimos cambiar solo mayúsculas/minúsculas ("trabajo" -> "Trabajo").
    if (existing && existing.toLowerCase() !== from.toLowerCase()) {
      throw new StoreError(`Ya existe una carpeta llamada "${to}"`);
    }
    await fs.rename(this.folderPath(from), this.folderPath(to));
    return to;
  }

  /** Elimina la carpeta y las notas que contiene. */
  async deleteFolder(name) {
    const clean = validateFolderName(name);
    await fs.rm(this.folderPath(clean), { recursive: true, force: true });
  }

  // ---------- Imágenes ----------

  static isValidAssetName(name) {
    return typeof name === 'string' && ASSET_NAME.test(name);
  }

  assetPath(name) {
    if (!NotesStore.isValidAssetName(name)) throw new StoreError(`Imagen no válida: ${name}`);
    return path.join(this.assetsDirectory, name);
  }

  /** Guarda una imagen y devuelve el nombre de fichero que se usa en el Markdown. */
  async saveAsset(data, extension) {
    const ext = String(extension).toLowerCase().replace(/^\./, '');
    if (!IMAGE_EXTENSIONS.has(ext)) {
      throw new StoreError('Formato de imagen no soportado (usa PNG, JPG, GIF o WEBP)');
    }
    const name = `${newId()}-${crypto.randomBytes(4).toString('hex')}.${ext === 'jpeg' ? 'jpg' : ext}`;
    await fs.writeFile(this.assetPath(name), data);
    return name;
  }

  async importAsset(sourceFile) {
    const ext = path.extname(sourceFile).slice(1);
    return this.saveAsset(await fs.readFile(sourceFile), ext);
  }

  /** Devuelve las imágenes de una nota como data URIs (para el PDF). */
  async assetsAsDataUris(content) {
    const mime = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' };
    const result = {};
    await Promise.all(
      assetNamesIn(content).map(async (name) => {
        try {
          const data = await fs.readFile(this.assetPath(name));
          result[name] = `data:${mime[path.extname(name).slice(1)]};base64,${data.toString('base64')}`;
        } catch {
          // La imagen se borró a mano: el PDF simplemente no la mostrará.
        }
      })
    );
    return result;
  }
}

/**
 * Búsqueda sin distinguir mayúsculas ni acentos.
 * Devuelve las notas cuyo título, contenido o carpeta contiene todos los términos.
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
    const haystack = normalize(`${note.title}\n${note.folder || ''}\n${note.content}`);
    return terms.every((term) => haystack.includes(term));
  });
}

module.exports = {
  NotesStore,
  StoreError,
  searchNotes,
  normalize,
  titleFrom,
  parseKey,
  validateFolderName,
  rebaseAssetLinks,
  assetNamesIn,
};
