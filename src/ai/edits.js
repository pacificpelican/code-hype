const IGNORED_SEGMENTS = new Set(['.git', 'node_modules', 'vendor', 'dist', 'build', 'storage']);

export function isSafeProjectPath(path) {
  if (typeof path !== 'string' || !path.trim() || path.includes('\0') || path.includes('\\')) return false;
  const normalized = path.replace(/\\/g, '/');
  if (normalized.startsWith('/') || /^[a-zA-Z]:/.test(normalized)) return false;
  const parts = normalized.split('/');
  return parts.every(part => part && part !== '.' && part !== '..' && !IGNORED_SEGMENTS.has(part.toLowerCase()));
}

export function parseActions(response) {
  const edits = [];
  const reads = [];
  const errors = [];
  const blocks = /^<<<(READ|EDIT|WRITE)(?:[ \t]+([^\r\n]+))?\r?\n([\s\S]*?)^>>>(?:\r?\n|$)/gm;
  let match;
  while ((match = blocks.exec(response)) !== null) {
    const [, type, rawPath, body] = match;
    if (type === 'READ') {
      const requested = body.split(/\r?\n/).map(path => path.trim()).filter(Boolean);
      if (requested.length) reads.push(...requested);
      else errors.push('The READ action did not contain any paths.');
    } else if (type === 'WRITE') {
      if (!rawPath?.trim()) errors.push('The WRITE action did not contain a path.');
      else edits.push({ path: rawPath.trim(), op: 'write', content: body.replace(/^\r?\n/, '') });
    } else {
      const replacement = body.match(/<<<<<<< SEARCH\r?\n([\s\S]*?)\r?\n=======\r?\n([\s\S]*?)\r?\n>>>>>>> REPLACE/);
      if (!rawPath?.trim() || !replacement) errors.push('The EDIT action was malformed and was not applied.');
      else edits.push({ path: rawPath.trim(), op: 'replace', find: replacement[1], replace: replacement[2] });
    }
  }
  return {
    text: response.replace(blocks, '').trim(),
    edits,
    reads,
    errors,
  };
}

export function applyEditToText(text, edit) {
  if (edit.op === 'write') return edit.content;
  if (edit.op !== 'replace' || typeof edit.find !== 'string' || !edit.find) {
    throw new Error('This edit is malformed or has an empty search block.');
  }
  const first = text.indexOf(edit.find);
  if (first < 0) throw new Error(`The requested text was not found in ${edit.path}.`);
  if (text.indexOf(edit.find, first + edit.find.length) >= 0) {
    throw new Error(`The requested text appears more than once in ${edit.path}; the edit was not guessed.`);
  }
  return text.slice(0, first) + edit.replace + text.slice(first + edit.find.length);
}
