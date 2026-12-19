import { saveSettings } from '../../core/state.js';

export const name = 'settings';

const uiFontStacks = {
  sans: 'Inter, "Segoe UI", "Helvetica Neue", sans-serif',
  mono: '"Cascadia Code", "JetBrains Mono", Consolas, monospace',
};

export async function init(G) {
  const dialog = document.getElementById('settings-dialog');
  const fontSelect = document.getElementById('setting-editor-font');
  const modelSelect = document.getElementById('setting-model');
  const sizeInput = document.getElementById('setting-font-size');
  const sizeLabel = document.getElementById('font-size-label');
  const urlInput = document.getElementById('setting-ollama-url');
  const fontsResponse = await fetch(new URL('../../../data/fonts.json', import.meta.url));
  if (!fontsResponse.ok) throw new Error('Could not load the editor font catalog.');
  const fonts = await fontsResponse.json();

  for (const font of fonts.editor) {
    const option = document.createElement('option');
    option.value = font.name;
    option.textContent = font.name;
    fontSelect.append(option);
  }

  function applyAppearance() {
    document.documentElement.dataset.theme = G.state.settings.theme === 'dark' ? 'dark' : 'light';
    const selectedFont = fonts.editor.find(font => font.name === G.state.settings.editorFont) || fonts.editor[0];
    document.documentElement.style.setProperty('--mono-font', selectedFont.stack);
    document.documentElement.style.setProperty('--ui-font', uiFontStacks[G.state.settings.uiFont] || uiFontStacks.sans);
    document.documentElement.style.setProperty('--editor-size', `${G.state.settings.fontSize}px`);
    sizeLabel.textContent = `${G.state.settings.fontSize} px`;
  }

  function persist() {
    try {
      saveSettings(G.state.settings);
      G.bus.emit('settings:changed', { ...G.state.settings });
      return true;
    } catch (error) {
      G.toast(error.message);
      return false;
    }
  }

  function syncModel() {
    const assistantSelect = document.getElementById('model-select');
    modelSelect.replaceChildren();
    for (const option of assistantSelect.options) {
      const copy = document.createElement('option');
      copy.value = option.value;
      copy.textContent = option.textContent;
      modelSelect.append(copy);
    }
    modelSelect.value = G.state.settings.model;
    modelSelect.disabled = assistantSelect.disabled;
  }

  function updateSetting(field, value) {
    G.state.settings[field] = value;
    applyAppearance();
    persist();
  }

  document.getElementById('settings-button').addEventListener('click', () => {
    dialog.showModal();
    G.mods.debug?.render();
  });
  document.getElementById('setting-theme').addEventListener('change', event => updateSetting('theme', event.target.checked ? 'dark' : 'light'));
  fontSelect.addEventListener('change', event => updateSetting('editorFont', event.target.value));
  document.getElementById('setting-ui-font').addEventListener('change', event => updateSetting('uiFont', event.target.value));
  sizeInput.addEventListener('input', event => {
    G.state.settings.fontSize = Number(event.target.value);
    applyAppearance();
  });
  sizeInput.addEventListener('change', () => persist());
  document.getElementById('setting-autosave').addEventListener('change', event => updateSetting('autosave', event.target.checked));
  modelSelect.addEventListener('change', event => {
    G.state.settings.model = event.target.value;
    persist();
    G.bus.emit('ai:model-changed', { model: event.target.value, provider: 'ollama' });
  });
  urlInput.addEventListener('change', async () => {
    const value = urlInput.value.trim();
    if (value) {
      try {
        const parsed = new URL(value);
        if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password) throw new Error();
      } catch {
        G.toast('Enter a valid http:// or https:// Ollama address without credentials.');
        urlInput.value = G.state.settings.ollamaUrl;
        return;
      }
    }
    G.state.settings.ollamaUrl = value;
    persist();
    try {
      const models = await G.mods.ai.refreshModels();
      G.mods.dialogue.refreshModels(models);
      G.mods.debug?.render();
    } catch (error) {
      G.toast(error.message || 'Could not connect to Ollama.');
    }
  });

  G.mods.settings = { persist, syncModel, applyAppearance };
  document.getElementById('setting-theme').checked = G.state.settings.theme === 'dark';
  fontSelect.value = G.state.settings.editorFont;
  document.getElementById('setting-ui-font').value = G.state.settings.uiFont;
  sizeInput.value = G.state.settings.fontSize;
  document.getElementById('setting-autosave').checked = G.state.settings.autosave;
  urlInput.value = G.state.settings.ollamaUrl;
  applyAppearance();
  syncModel();
}
