export const name = 'layout';

export function init(G) {
  const workspace = document.getElementById('workspace');
  const fileToggle = document.getElementById('toggle-files');
  const assistantToggle = document.getElementById('toggle-assistant');
  const applyPanelState = () => {
    workspace.classList.toggle('files-collapsed', G.state.settings.leftCollapsed);
    workspace.classList.toggle('assistant-collapsed', G.state.settings.rightCollapsed);
    fileToggle.setAttribute('aria-expanded', String(!G.state.settings.leftCollapsed));
    assistantToggle.setAttribute('aria-expanded', String(!G.state.settings.rightCollapsed));
  };

  G.toast = (message, duration = 3600) => {
    const region = document.getElementById('toast-region');
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = message;
    region.append(toast);
    window.setTimeout(() => toast.remove(), duration);
  };

  fileToggle.addEventListener('click', () => {
    G.state.settings.leftCollapsed = !G.state.settings.leftCollapsed;
    applyPanelState();
    G.mods.settings?.persist();
  });
  assistantToggle.addEventListener('click', () => {
    G.state.settings.rightCollapsed = !G.state.settings.rightCollapsed;
    applyPanelState();
    G.mods.settings?.persist();
  });
  applyPanelState();
}
