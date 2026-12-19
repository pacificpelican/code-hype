import { getRecord, putRecord } from '../storage/local.js';

const IGNORED = new Set(['.git', 'node_modules', 'vendor', 'dist', 'build', 'storage']);
const MAX_FILE_BYTES = 1024 * 1024;
const MAX_FILES = 10000;
const MAX_DEPTH = 10;

function isIgnored(name) {
  return IGNORED.has(name.toLowerCase());
}

function decodeFile(buffer, path) {
  const bytes = new Uint8Array(buffer);
  if (bytes.includes(0)) throw new Error(`${path} appears to be a binary file and cannot be opened as text.`);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new Error(`${path} is not valid UTF-8 text and cannot be safely edited.`);
  }
}

async function getHandleAt(root, path) {
  const parts = path.split('/');
  let directory = root;
  for (const part of parts.slice(0, -1)) directory = await directory.getDirectoryHandle(part);
  return directory.getFileHandle(parts.at(-1));
}

async function walkDirectory(directory, prefix, depth, entries, count) {
  if (depth > MAX_DEPTH) return [];
  const children = [];
  for await (const [name, handle] of directory.entries()) {
    if (isIgnored(name)) continue;
    if (handle.kind === 'directory') {
      const nested = await walkDirectory(handle, prefix ? `${prefix}/${name}` : name, depth + 1, entries, count);
      if (nested.length) children.push({ name, path: prefix ? `${prefix}/${name}` : name, kind: 'directory', children: nested });
      continue;
    }
    count.value += 1;
    if (count.value > MAX_FILES) throw new Error(`This project contains more than ${MAX_FILES} visible files. Narrow the folder and try again.`);
    const path = prefix ? `${prefix}/${name}` : name;
    const file = await handle.getFile();
    if (file.size > MAX_FILE_BYTES) continue;
    const entry = { name, path, kind: 'file', mtimeMs: file.lastModified, size: file.size };
    entries.set(path, handle);
    children.push(entry);
  }
  children.sort((a, b) => a.kind === b.kind ? a.name.localeCompare(b.name) : a.kind === 'directory' ? -1 : 1);
  return children;
}

export function createFsaAdapter() {
  return {
    async pickDirectory(input) {
      if (typeof window.showDirectoryPicker === 'function') {
        const handle = await window.showDirectoryPicker({ mode: 'readwrite' });
        const project = { id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`, kind: 'fsa', name: handle.name, handle, entries: new Map() };
        project.tree = await this.listTree(project);
        await putRecord('handles', 'recent-project', { id: project.id, name: project.name, handle });
        return project;
      }
      if (!input) throw new Error('This browser does not support opening folders directly.');
      return new Promise((resolve, reject) => {
        input.value = '';
        const cleanup = () => {
          input.removeEventListener('change', onChange);
          input.removeEventListener('cancel', onCancel);
        };
        const onCancel = () => {
          cleanup();
          reject(new DOMException('Folder selection cancelled.', 'AbortError'));
        };
        const onChange = () => {
          cleanup();
          const files = Array.from(input.files || []);
          if (!files.length) {
            reject(new DOMException('Folder selection cancelled.', 'AbortError'));
            return;
          }
          const firstRelativePath = files[0].webkitRelativePath || '';
          const name = firstRelativePath.split('/')[0] || 'Selected files';
          const entries = new Map();
          for (const file of files) {
            const relativePath = file.webkitRelativePath || file.name;
            const path = relativePath.includes('/') ? relativePath.split('/').slice(1).join('/') : relativePath;
            if (!path || path.split('/').some(isIgnored) || file.size > MAX_FILE_BYTES) continue;
            entries.set(path, file);
          }
          const project = { id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`, kind: 'readonly', name, entries };
          project.tree = this.listInputTree(project);
          resolve(project);
        };
        input.addEventListener('change', onChange, { once: true });
        input.addEventListener('cancel', onCancel, { once: true });
        input.click();
      });
    },

    async restoreRecentProject() {
      const saved = await getRecord('handles', 'recent-project');
      if (!saved?.handle) return null;
      const permission = await saved.handle.queryPermission({ mode: 'readwrite' });
      if (permission !== 'granted') {
        const requested = await saved.handle.requestPermission({ mode: 'readwrite' });
        if (requested !== 'granted') throw new Error('Folder access was not granted.');
      }
      const project = { id: saved.id || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`, kind: 'fsa', name: saved.name, handle: saved.handle, entries: new Map() };
      project.tree = await this.listTree(project);
      return project;
    },

    async listTree(project) {
      if (project.kind === 'readonly') return project.tree || this.listInputTree(project);
      const entries = new Map();
      const count = { value: 0 };
      const tree = await walkDirectory(project.handle, '', 0, entries, count);
      project.entries = entries;
      return tree;
    },

    listInputTree(project) {
      const root = [];
      for (const [path, file] of project.entries) {
        const parts = path.split('/');
        let nodes = root;
        let currentPath = '';
        parts.forEach((part, index) => {
          currentPath = currentPath ? `${currentPath}/${part}` : part;
          let node = nodes.find(item => item.name === part);
          if (!node) {
            node = index === parts.length - 1
              ? { name: part, path: currentPath, kind: 'file', size: file.size, mtimeMs: file.lastModified }
              : { name: part, path: currentPath, kind: 'directory', children: [] };
            nodes.push(node);
          }
          nodes = node.children || [];
        });
      }
      const sort = nodes => nodes.sort((a, b) => a.kind === b.kind ? a.name.localeCompare(b.name) : a.kind === 'directory' ? -1 : 1);
      const sortAll = nodes => { sort(nodes); nodes.forEach(node => node.children && sortAll(node.children)); };
      sortAll(root);
      return root;
    },

    async readFile(project, path) {
      const handle = project.entries.get(path);
      if (!handle) throw new Error(`File not found in the open folder: ${path}`);
      const file = handle instanceof File ? handle : await handle.getFile();
      if (file.size > MAX_FILE_BYTES) throw new Error(`${path} exceeds the 1 MiB editable-file limit.`);
      return { text: decodeFile(await file.arrayBuffer(), path), mtimeMs: file.lastModified };
    },

    async writeFile(project, path, text, expectedMtimeMs) {
      if (project.kind === 'readonly') {
        const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = path.split('/').pop();
        link.click();
        URL.revokeObjectURL(link.href);
        return { mtimeMs: Date.now(), downloaded: true };
      }
      const handle = await getHandleAt(project.handle, path);
      const file = await handle.getFile();
      if (expectedMtimeMs != null && file.lastModified !== expectedMtimeMs) {
        throw new Error(`${path} changed on disk since it was opened. Reload it before saving to avoid overwriting external work.`);
      }
      const writer = await handle.createWritable();
      await writer.write(text);
      await writer.close();
      const updated = await handle.getFile();
      project.entries.set(path, handle);
      return { mtimeMs: updated.lastModified };
    },

    async createFile(project, path, text) {
      if (project.kind === 'readonly') {
        const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = path.split('/').pop();
        link.click();
        URL.revokeObjectURL(link.href);
        return { mtimeMs: Date.now(), downloaded: true };
      }
      const parts = path.replace(/\\/g, '/').split('/');
      const ignored = new Set(['.git', 'node_modules', 'vendor', 'dist', 'build', 'storage']);
      if (!parts.length || parts.some(part => !part || part === '.' || part === '..' || ignored.has(part.toLowerCase())) || /^[a-zA-Z]:/.test(path)) {
        throw new Error('The proposed file path is not a safe relative path.');
      }
      if (project.entries.has(path)) throw new Error(`${path} already exists.`);
      let directory = project.handle;
      for (const part of parts.slice(0, -1)) directory = await directory.getDirectoryHandle(part, { create: true });
      try {
        await directory.getFileHandle(parts[parts.length - 1]);
        throw new Error(`${path} already exists.`);
      } catch (error) {
        if (error.name !== 'NotFoundError') throw error;
      }
      const handle = await directory.getFileHandle(parts[parts.length - 1], { create: true });
      const writer = await handle.createWritable();
      await writer.write(text);
      await writer.close();
      const file = await handle.getFile();
      project.entries.set(path, handle);
      return { mtimeMs: file.lastModified };
    },
  };
}
