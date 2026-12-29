import { createBus } from './core/bus.js';
import { parseLaunchRequest } from './core/launch-request.js';
import { createState, loadSettings } from './core/state.js';

const moduleLoaders = [
  () => import('./modules/layout/index.js'),
  () => import('./modules/files/index.js'),
  () => import('./modules/editor/index.js'),
  () => import('./modules/ai/index.js'),
  () => import('./modules/dialogue/index.js'),
  () => import('./modules/settings/index.js'),
  () => import('./modules/share/index.js'),
  () => import('./modules/completion/index.js'),
  () => import('./modules/debug/index.js'),
];

async function boot() {
  const state = createState(loadSettings());
  state.launchRequest = parseLaunchRequest(window.location.search);
  const G = {
    state,
    mods: {},
    bus: createBus(),
  };
  window.CODEHYPE = G;
  for (const loadModule of moduleLoaders) {
    let feature;
    try {
      feature = await loadModule();
      const key = feature.name;
      G.mods[key] = feature;
      await feature.init(G);
    } catch (error) {
      const key = feature?.name || 'unknown';
      console.warn(`CodeHype module "${key}" failed to load; continuing without it.`, error);
      if (feature?.name) delete G.mods[feature.name];
      G.toast?.(`The ${key} feature could not be loaded.`);
    }
  }

  window.addEventListener('beforeunload', event => {
    const hasUnsavedProjectChanges = [...(G.mods.editor?.buffers.values() || [])]
      .some(buffer => buffer.dirty && buffer.file.kind !== 'virtual');
    if (hasUnsavedProjectChanges) {
      event.preventDefault();
      event.returnValue = '';
    }
  });
}

boot().catch(error => {
  console.error('CodeHype could not start.', error);
  document.body.textContent = `CodeHype could not start: ${error.message}`;
});
