export const name = 'completion';

export function init(G) {
  let timer;
  let controller;
  let lastRequestAt = 0;
  const adapter = G.mods.editor.getEditorAdapter();

  G.bus.on('buffer:changed', ({ dirty, text }) => {
    window.clearTimeout(timer);
    controller?.abort();
    adapter.clearGhost();
    if (!dirty || !G.state.settings.model || document.hidden || G.state.ai.streaming) return;
    if (!document.activeElement?.closest?.('.cm-editor')) return;
    if (Date.now() - lastRequestAt < 1400) return;
    timer = window.setTimeout(async () => {
      controller = new AbortController();
      lastRequestAt = Date.now();
      const selection = G.mods.editor.getSelection();
      const prefix = text.slice(Math.max(0, selection.head - 3000), selection.head);
      const suffix = text.slice(selection.head, selection.head + 1000);
      try {
        const suggestion = await G.mods.ai.complete({
          prefix,
          suffix,
          model: G.state.settings.model,
          signal: controller.signal,
        });
        if (suggestion && !document.hidden && document.activeElement?.closest?.('.cm-editor')) {
          adapter.setGhostText(suggestion.replace(/\s+$/, '').slice(0, 1000));
        }
      } catch (error) {
        if (error.name !== 'AbortError') console.warn('Inline completion failed.', error);
      }
    }, 400);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      window.clearTimeout(timer);
      controller?.abort();
      adapter.clearGhost();
    }
  });
}
