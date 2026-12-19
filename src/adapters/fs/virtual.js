import { deleteRecord, getRecord, listRecords, putRecord } from '../storage/local.js';

const SCRATCH_KEY = 'app:scratch.md';
const DEFAULT_SCRATCH = '# Welcome to CodeHype\n\nStart writing here, or open a project folder.\n';
const createId = () => `app:${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

export function createVirtualAdapter() {
  return {
    async ensureScratch() {
      let scratch = await getRecord('files', SCRATCH_KEY);
      if (!scratch) {
        scratch = { id: SCRATCH_KEY, path: 'scratch.md', text: DEFAULT_SCRATCH, updatedAt: Date.now() };
        await putRecord('files', SCRATCH_KEY, scratch);
      }
      return { ...scratch, id: SCRATCH_KEY, kind: 'virtual' };
    },

    async listFiles() {
      const records = await listRecords('files');
      return records.filter(item => item.path && item.id !== SCRATCH_KEY)
        .sort((a, b) => a.path.localeCompare(b.path));
    },

    async readFile(id) {
      const record = await getRecord('files', id);
      if (!record) throw new Error('Saved CodeHype file was not found.');
      return { ...record, id, kind: 'virtual', mtimeMs: record.updatedAt };
    },

    async writeFile(file, text) {
      const record = { id: file.id || createId(), path: file.path, text, updatedAt: Date.now() };
      await putRecord('files', record.id, record);
      return { ...record, kind: 'virtual', mtimeMs: record.updatedAt };
    },

    async createFile(path, text = '') {
      const id = createId();
      const record = { id, path, text, updatedAt: Date.now() };
      await putRecord('files', id, record);
      return { ...record, kind: 'virtual', mtimeMs: record.updatedAt };
    },

    async deleteFile(id) {
      if (id === SCRATCH_KEY) throw new Error('The scratch file cannot be deleted.');
      await deleteRecord('files', id);
    },
  };
}

export { SCRATCH_KEY };
