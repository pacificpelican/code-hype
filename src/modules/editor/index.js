import { createEditor } from '../../adapters/editor/codemirror.js';
import { externalChangeAction } from '../../core/external-change.js';

export const name = 'editor';

const languageNames = {
  js: 'JavaScript', mjs: 'JavaScript', cjs: 'JavaScript', jsx: 'JavaScript', ts: 'TypeScript', tsx: 'TypeScript',
  html: 'HTML', htm: 'HTML', css: 'CSS', scss: 'SCSS', json: 'JSON', jsonc: 'JSON',
  md: 'Markdown', markdown: 'Markdown', py: 'Python', php: 'PHP', txt: 'Plain text',
};

function keyFor(file) {
  return file.kind === 'project' || file.kind === 'readonly'
    ? `${file.kind}:${file.project?.id || file.projectName}:${file.path}`
    : file.id;
}

export async function init(G) {
  const buffers = new Map();
  const tabs = document.getElementById('editor-tabs');
  const saveButton = document.getElementById('save-file');
  const saveState = document.getElementById('save-state');
  const editor = createEditor(document.getElementById('editor-host'), {
    onChange: change => handleChange(change),
    onCursor: cursor => {
      document.getElementById('cursor-position').textContent = `Ln ${cursor.line}, Col ${cursor.column}`;
    },
    onSave: () => save().catch(error => G.toast(error.message)),
  });
  let current = null;
  let suppressUpdates = false;
  let saveTimer;
  let externalCheckRunning = false;
  let warnedExternalMtimeMs = null;

  function renderTabs() {
    tabs.replaceChildren();
    for (const buffer of buffers.values()) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `editor-tab${current?.key === buffer.key ? ' is-active' : ''}`;
      button.setAttribute('role', 'tab');
      button.setAttribute('aria-selected', String(current?.key === buffer.key));
      const name = document.createElement('span');
      name.className = 'tab-name';
      name.textContent = buffer.file.path.split('/').pop();
      button.append(name);
      if (buffer.dirty) {
        const dirty = document.createElement('span');
        dirty.className = 'dirty-indicator';
        dirty.title = 'Unsaved changes';
        button.append(dirty);
      }
      button.addEventListener('click', () => activate(buffer));
      tabs.append(button);
    }
  }

  function updateStatus() {
    if (!current) return;
    const label = current.file.path.split('/').pop();
    document.getElementById('active-file-label').textContent = label;
    const extension = label.includes('.') ? label.split('.').pop().toLowerCase() : '';
    document.getElementById('language-label').textContent = languageNames[extension] || 'Plain text';
    const isDirty = current.dirty;
    saveState.textContent = isDirty ? 'Unsaved changes' : 'All changes saved';
    saveState.classList.toggle('is-dirty', isDirty);
    saveButton.disabled = !isDirty && current.file.kind !== 'virtual';
    renderTabs();
    G.bus.emit('buffer:changed', { file: current.file, text: current.text, dirty: isDirty });
  }

  function handleChange(change) {
    if (!current || suppressUpdates) return;
    current.text = change.text;
    current.dirty = current.file.kind === 'virtual' ? true : current.text !== current.savedText;
    updateStatus();
    if (current.file.kind === 'virtual' || G.state.settings.autosave) {
      window.clearTimeout(saveTimer);
      saveTimer = window.setTimeout(() => save().catch(error => G.toast(error.message)), 1500);
    }
  }

  async function activate(buffer) {
    current = buffer;
    G.state.activeFile = buffer.file;
    suppressUpdates = true;
    editor.setDocument(buffer.text, buffer.file.path);
    suppressUpdates = false;
    updateStatus();
    await G.mods.files.refreshSaved();
    if (G.state.project && current.file.project === G.state.project) {
      await G.mods.files.refreshTree();
    }
    G.bus.emit('file:selected', { file: buffer.file });
  }

  async function openFile(file, text, mtimeMs) {
    const key = keyFor(file);
    let buffer = buffers.get(key);
    if (!buffer) {
      buffer = { key, file: { ...file, mtimeMs }, text, savedText: text, dirty: false };
      buffers.set(key, buffer);
    } else if (!buffer.dirty && buffer.file.mtimeMs !== mtimeMs) {
      buffer.file.mtimeMs = mtimeMs;
      buffer.text = text;
      buffer.savedText = text;
    }
    await activate(buffer);
  }

  async function save() {
    if (!current) return;
    const buffer = current;
    if (buffer.file.kind === 'virtual') {
      const updated = await G.mods.files.writeSavedFile(buffer.file, buffer.text);
      buffer.file = updated;
      buffer.savedText = buffer.text;
      buffer.dirty = false;
    } else if (buffer.file.kind === 'project' || buffer.file.kind === 'readonly') {
      const result = await G.mods.files.writeProjectFile(buffer.file.path, buffer.text, buffer.file.mtimeMs, buffer.file.project);
      buffer.file.mtimeMs = result.mtimeMs;
      buffer.savedText = buffer.text;
      buffer.dirty = false;
      warnedExternalMtimeMs = null;
      if (result.downloaded) G.toast('Saved a download; this browser cannot write directly to the folder.');
    }
    updateStatus();
    G.bus.emit('file:saved', { file: buffer.file });
  }

  async function checkExternalChange() {
    if (externalCheckRunning || document.hidden || !current || current.file.kind !== 'project') return;
    externalCheckRunning = true;
    const buffer = current;
    try {
      const latest = await G.mods.files.readProjectFile(buffer.file.path, buffer.file.project);
      const action = externalChangeAction(buffer.file.mtimeMs, latest.mtimeMs, buffer.savedText, latest.text, buffer.dirty);
      if (current !== buffer || action === 'unchanged') return;
      if (action === 'preserve-dirty') {
        if (warnedExternalMtimeMs !== latest.mtimeMs) {
          warnedExternalMtimeMs = latest.mtimeMs;
          G.toast(`${buffer.file.path} changed on disk. Your unsaved buffer was preserved; saving will report the conflict.`);
        }
        return;
      }
      buffer.file.mtimeMs = latest.mtimeMs;
      buffer.text = latest.text;
      buffer.savedText = latest.text;
      warnedExternalMtimeMs = null;
      suppressUpdates = true;
      editor.replaceText(latest.text);
      suppressUpdates = false;
      updateStatus();
      G.bus.emit('file:reloaded', { file: buffer.file, reason: 'external-change' });
      G.toast(`${buffer.file.path} changed on disk and was reloaded.`);
    } catch (error) {
      console.warn(`Could not check ${buffer.file.path} for external changes.`, error);
    } finally {
      externalCheckRunning = false;
    }
  }

  G.mods.editor = {
    get active() { return current; },
    get buffers() { return buffers; },
    getText() { return current?.text || ''; },
    getSelection() { return editor.getSelection(); },
    async openProjectFile(path) {
      try {
        const project = G.state.project;
        if (!project) throw new Error('Open a project folder first.');
        const result = await G.mods.files.readProjectFile(path, project);
        if (G.state.project !== project) throw new Error('The project folder changed while the file was opening. Select the file again.');
        const kind = project.kind === 'readonly' ? 'readonly' : 'project';
        await openFile({ kind, path, projectName: project.name, project }, result.text, result.mtimeMs);
      } catch (error) {
        G.toast(error.message || `Could not open ${path}.`);
      }
    },
    async openSavedFile(id) {
      try {
        const file = await G.mods.files.readSavedFile(id);
        await openFile(file, file.text, file.updatedAt);
      } catch (error) {
        G.toast(error.message || 'Could not open the saved file.');
      }
    },
    async save() { return save(); },
    reloadFromDisk: checkExternalChange,
    async applyProposal(edit, expectedBuffer = current) {
      if (!current) throw new Error('There is no active file.');
      if (current !== expectedBuffer) throw new Error('The active file changed. Return to that file before applying this proposal.');
      if (current.file.path !== edit.path) throw new Error('The active file changed before this proposal was applied.');
      if (current.file.project && current.file.project !== G.state.project) throw new Error('The project folder changed before this proposal was applied.');
      const { applyEditToText, isSafeProjectPath } = await import('../../ai/edits.js');
      if (!isSafeProjectPath(edit.path)) throw new Error('The proposed path is outside the project or is not allowed.');
      const base = current.text;
      const next = applyEditToText(base, edit);
      if (current.file.kind !== 'virtual') {
        const latest = await G.mods.files.readProjectFile(edit.path, current.file.project);
        if (latest.mtimeMs !== current.file.mtimeMs) throw new Error(`${edit.path} changed on disk. Reload it before applying this proposal.`);
      }
      current.text = next;
      current.dirty = true;
      editor.replaceText(next);
      updateStatus();
      return { writtenToDisk: false };
    },
    async applyProjectProposal(edit, scope = {}) {
      const { applyEditToText, isSafeProjectPath } = await import('../../ai/edits.js');
      if (!isSafeProjectPath(edit.path)) throw new Error('The proposed path is outside the project or is not allowed.');
      if (!scope.project || G.state.project !== scope.project) throw new Error('The project folder changed before this proposal was applied.');
      if (current?.file.path === edit.path && current.file.kind !== 'virtual' && current.file.project === scope.project) {
        return this.applyProposal(edit, scope.buffer || current);
      }
      if (!G.state.project) throw new Error('Open the project folder before applying edits to other files.');
      if (edit.op === 'write' && !G.state.project.entries.has(edit.path)) {
        const result = await G.mods.files.createProjectFile(edit.path, edit.content, scope.project);
        if (result.downloaded) G.toast(`Downloaded the new file ${edit.path}.`);
        return { writtenToDisk: !result.downloaded, downloaded: Boolean(result.downloaded) };
      }
      const openBuffer = [...buffers.values()].find(buffer => buffer.file.project === scope.project && buffer.file.path === edit.path);
      if (openBuffer && openBuffer !== current) throw new Error('This file is open in another tab. Switch to it before applying this proposal.');
      const { text, mtimeMs } = await G.mods.files.readProjectFile(edit.path, scope.project);
      const updated = applyEditToText(text, edit);
      const result = await G.mods.files.writeProjectFile(edit.path, updated, mtimeMs, scope.project);
      await G.mods.files.refreshTree(scope.project);
      return { writtenToDisk: !result.downloaded, downloaded: Boolean(result.downloaded) };
    },
    focus() { editor.focus(); },
    getEditorAdapter() { return editor; },
  };

  saveButton.addEventListener('click', () => save().catch(error => G.toast(error.message)));
  window.addEventListener('focus', () => checkExternalChange());
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) checkExternalChange();
  });
  window.setInterval(checkExternalChange, 2500);
  document.getElementById('new-file').disabled = false;
  await openFile(G.mods.files.scratch, G.mods.files.scratch.text, G.mods.files.scratch.updatedAt);
}
