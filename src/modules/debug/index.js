export const name = 'debug';

export function init(G) {
  const target = document.getElementById('capability-list');
  const render = () => {
    const capabilities = [
      ['Runtime', 'Static web app'],
      ['PHP API', 'Not configured'],
      ['Storage', 'Browser IndexedDB'],
      ['File access', G.state.project?.kind === 'fsa' ? 'Read / write folder' : G.state.project?.kind === 'readonly' ? 'Read-only folder' : 'Saved files in browser'],
      ['AI provider', G.state.ai.available ? 'Ollama (local)' : G.state.ai.blockedByCors ? 'Ollama blocked by CORS' : 'Unavailable'],
      ['Ollama model', G.state.settings.model || 'None selected'],
    ];
    target.replaceChildren();
    for (const [label, value] of capabilities) {
      const item = document.createElement('div');
      const term = document.createElement('dt');
      term.textContent = label;
      const detail = document.createElement('dd');
      detail.textContent = value;
      item.append(term, detail);
      target.append(item);
    }
  };
  G.mods.debug = { render };
  G.bus.on('project:opened', render);
  G.bus.on('ai:status', render);
  G.bus.on('ai:model-changed', render);
  render();
}
