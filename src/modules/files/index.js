import { createFsaAdapter } from '../../adapters/fs/fsa.js';
import { createVirtualAdapter } from '../../adapters/fs/virtual.js';
import { getRecord } from '../../adapters/storage/local.js';
import { matchesLaunchProject } from '../../core/launch-request.js';
import { isSafeProjectPath } from '../../ai/edits.js';

export const name = 'files';

const iconFor = node => node.kind === 'directory' ? '⌄' : node.name.endsWith('.md') ? '≡' : '·';

export async function init(G) {
  const fs = createFsaAdapter();
  const virtual = createVirtualAdapter();
  let scratch;
  let savedFiles = [];
  const projectTree = document.getElementById('project-tree');
  const savedTree = document.getElementById('saved-files');
  const fileCount = document.getElementById('file-count');
  const savedCount = document.getElementById('saved-count');
  const projectName = document.getElementById('project-name');
  const openRequest = document.getElementById('open-request');
  const openRequestPath = document.getElementById('open-request-path');
  const launchRequest = G.state.launchRequest;

  if (launchRequest) {
    openRequest.hidden = false;
    openRequestPath.textContent = launchRequest.projectPath;
  }

  function renderTree(nodes, container, activePath = '', depth = 0) {
    container.replaceChildren();
    if (!nodes.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-note';
      empty.textContent = 'No files to show.';
      container.append(empty);
      return;
    }
    for (const node of nodes) {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = `tree-row${node.kind === 'directory' ? ' is-folder' : ''}${node.kind === 'file' && node.path === activePath ? ' is-active' : ''}`;
      row.style.paddingLeft = `${7 + depth * 2}px`;
      row.title = node.path;
      const icon = document.createElement('span');
      icon.className = 'file-icon';
      icon.textContent = iconFor(node);
      const label = document.createElement('span');
      label.className = 'file-label';
      label.textContent = node.name;
      row.append(icon, label);
      if (node.kind === 'file') {
        row.addEventListener('click', () => G.mods.editor?.openProjectFile(node.path));
      } else {
        row.setAttribute('aria-expanded', 'true');
        row.addEventListener('click', () => {
          const children = row.nextElementSibling;
          const expanded = row.getAttribute('aria-expanded') === 'true';
          row.setAttribute('aria-expanded', String(!expanded));
          icon.textContent = expanded ? '›' : '⌄';
          children.hidden = expanded;
        });
      }
      container.append(row);
      if (node.kind === 'directory') {
        const children = document.createElement('div');
        children.className = 'tree-children';
        renderTree(node.children || [], children, activePath, depth + 1);
        container.append(children);
      }
    }
  }

  async function refreshSaved() {
    savedFiles = await virtual.listFiles();
    const files = [scratch, ...savedFiles];
    savedCount.textContent = String(files.length);
    savedTree.replaceChildren();
    for (const file of files) {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = `tree-row${G.state.activeFile?.id === file.id ? ' is-active' : ''}`;
      row.title = file.path;
      const icon = document.createElement('span');
      icon.className = 'file-icon';
      icon.textContent = '≡';
      const label = document.createElement('span');
      label.className = 'file-label';
      label.textContent = file.path;
      row.append(icon, label);
      row.addEventListener('click', () => G.mods.editor?.openSavedFile(file.id));
      savedTree.append(row);
    }
    if (!files.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-note';
      empty.textContent = 'Saved files stay in this browser.';
      savedTree.append(empty);
    }
  }

  async function setProject(project) {
    const tree = await fs.listTree(project);
    G.state.project = project;
    projectName.textContent = project.name;
    document.getElementById('filesystem-label').textContent = project.kind === 'readonly' ? 'Read-only folder' : 'Local folder';
    document.getElementById('filesystem-status').classList.toggle('readonly', project.kind === 'readonly');
    projectTree.replaceChildren();
    renderTree(tree, projectTree, G.state.activeFile?.path);
    fileCount.textContent = String(project.entries.size);
    document.getElementById('restore-project').hidden = project.kind !== 'fsa';
    G.bus.emit('project:opened', { project });
    if (!G.state.launchRequest) return;
    if (!matchesLaunchProject(project.name, G.state.launchRequest.projectPath)) {
      G.toast(`Choose ${launchRequest.projectPath} to complete the workspace launch request.`);
      return;
    }
    const requestedFile = G.state.launchRequest.filePath;
    openRequest.hidden = true;
    G.state.launchRequest = null;
    if (!requestedFile) {
      G.toast(`Opened the requested workspace: ${project.name}.`);
    } else if (!isSafeProjectPath(requestedFile) || !project.entries.has(requestedFile)) {
      G.toast(`The workspace opened, but requested file ${requestedFile} is not available.`);
    } else {
      await G.mods.editor?.openProjectFile(requestedFile);
      G.toast(`Opened ${requestedFile} from the workspace request.`);
    }
  }

  document.getElementById('open-folder').addEventListener('click', async () => {
    try {
      const project = await fs.pickDirectory(document.getElementById('directory-input'));
      await setProject(project);
      G.toast(project.kind === 'readonly' ? 'Folder opened read-only. Save downloads edited files.' : `Opened ${project.name}.`);
    } catch (error) {
      if (error.name !== 'AbortError') G.toast(error.message || 'Could not open that folder.');
    }
  });
  document.getElementById('restore-project').addEventListener('click', async () => {
    try {
      const project = await fs.restoreRecentProject();
      if (project) {
        await setProject(project);
        G.toast(`Reopened ${project.name}.`);
      }
    } catch (error) {
      G.toast(error.message || 'Could not restore the recent folder.');
    }
  });
  document.getElementById('new-file').addEventListener('click', async () => {
    const path = window.prompt('Name your saved file', 'untitled.js');
    if (path == null) return;
    const cleanPath = path.trim().replace(/\\/g, '/');
    if (!cleanPath || cleanPath.startsWith('/') || cleanPath.split('/').some(part => !part || part === '.' || part === '..')) {
      G.toast('Use a relative file name without empty, "." or ".." path segments.');
      return;
    }
    if (savedFiles.some(file => file.path === cleanPath) || cleanPath === scratch.path) {
      G.toast('A saved file with that name already exists.');
      return;
    }
    try {
      const file = await virtual.createFile(cleanPath);
      await refreshSaved();
      await G.mods.editor?.openSavedFile(file.id);
    } catch (error) {
      G.toast(error.message || 'Could not create the saved file.');
    }
  });
  document.getElementById('saved-toggle').addEventListener('click', event => {
    const button = event.currentTarget;
    const expanded = button.getAttribute('aria-expanded') === 'true';
    button.setAttribute('aria-expanded', String(!expanded));
    button.querySelector('.disclosure').textContent = expanded ? '›' : '⌄';
  });

  scratch = await virtual.ensureScratch();
  G.mods.files = {
    get project() { return G.state.project; },
    get scratch() { return scratch; },
    get savedFiles() { return savedFiles; },
    async readProjectFile(path, project = G.state.project) {
      if (!project) throw new Error('Open a project folder first.');
      return fs.readFile(project, path);
    },
    async writeProjectFile(path, text, expectedMtimeMs, project = G.state.project) {
      if (!project) throw new Error('Open a project folder first.');
      return fs.writeFile(project, path, text, expectedMtimeMs);
    },
    async createProjectFile(path, text, project = G.state.project) {
      if (!project || G.state.project !== project) throw new Error('The active project folder changed before this file could be created.');
      const result = await fs.createFile(project, path, text);
      await setProject(project);
      return result;
    },
    async readSavedFile(id) {
      return virtual.readFile(id);
    },
    async writeSavedFile(file, text) {
      const updated = await virtual.writeFile(file, text);
      if (file.id === scratch.id) scratch = updated;
      await refreshSaved();
      return updated;
    },
    refreshSaved,
    refreshTree(project = G.state.project) {
      return project ? setProject(project) : undefined;
    },
    async getRecentProject() {
      return getRecord('handles', 'recent-project');
    },
  };

  await refreshSaved();
  try {
    const recent = await getRecord('handles', 'recent-project');
    document.getElementById('restore-project').hidden = !recent;
  } catch (error) {
    console.warn('Recent folders are unavailable in this browser.', error);
  }
}
