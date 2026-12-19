export const name = 'share';

export function init(G) {
  document.getElementById('share-button').addEventListener('click', async () => {
    const active = G.mods.editor?.active;
    const text = G.mods.editor?.getText() || '';
    const title = active?.file.path || 'CodeHype file';
    if (!text) {
      G.toast('There is no active file content to share.');
      return;
    }
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({ title, text });
        return;
      }
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(`${title}\n\n${text}`);
        G.toast('File copied to the clipboard.');
        return;
      }
      throw new Error('Clipboard access is unavailable.');
    } catch (error) {
      if (error.name === 'AbortError') return;
      if (navigator.clipboard?.writeText) {
        try {
          await navigator.clipboard.writeText(`${title}\n\n${text}`);
          G.toast('Sharing was unavailable; file copied to the clipboard.');
          return;
        } catch (clipboardError) {
          console.error('Clipboard share fallback failed.', clipboardError);
        }
      }
      const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = title.split('/').pop() || 'codehype.txt';
      link.click();
      URL.revokeObjectURL(link.href);
      G.toast('Sharing was unavailable; downloaded the active file instead.');
    }
  });
}
