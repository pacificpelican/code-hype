export const DEFAULT_SETTINGS = Object.freeze({
  theme: 'light',
  editorFont: 'Cascadia Code',
  uiFont: 'sans',
  fontSize: 14,
  autosave: false,
  leftCollapsed: false,
  rightCollapsed: false,
  ollamaUrl: '',
  model: '',
});

export function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem('codehype.settings') || '{}');
    const settings = { ...DEFAULT_SETTINGS, ...saved };
    settings.theme = settings.theme === 'dark' ? 'dark' : 'light';
    settings.uiFont = settings.uiFont === 'mono' ? 'mono' : 'sans';
    settings.fontSize = Math.min(20, Math.max(12, Number(settings.fontSize) || DEFAULT_SETTINGS.fontSize));
    settings.editorFont = typeof settings.editorFont === 'string' ? settings.editorFont : DEFAULT_SETTINGS.editorFont;
    settings.autosave = Boolean(settings.autosave);
    settings.leftCollapsed = Boolean(settings.leftCollapsed);
    settings.rightCollapsed = Boolean(settings.rightCollapsed);
    settings.ollamaUrl = typeof settings.ollamaUrl === 'string' ? settings.ollamaUrl : '';
    settings.model = typeof settings.model === 'string' ? settings.model : '';
    return settings;
  } catch (error) {
    console.warn('CodeHype could not read saved settings; using defaults.', error);
    return { ...DEFAULT_SETTINGS };
  }
}

export function createState(settings) {
  return {
    settings,
    project: null,
    activeFile: null,
    ai: { available: false, blockedByCors: false, endpoint: null, models: [], streaming: false },
    modules: {},
  };
}

export function saveSettings(settings) {
  try {
    localStorage.setItem('codehype.settings', JSON.stringify(settings));
  } catch (error) {
    console.error('CodeHype could not persist settings.', error);
    throw new Error('Settings could not be saved in this browser.');
  }
}
