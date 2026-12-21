const IGNORED_SEGMENTS = new Set(['.git', 'node_modules', 'vendor', 'dist', 'build', 'storage']);

export function isSafeProjectPath(path) {
  if (typeof path !== 'string' || !path.trim() || path.includes('\0') || path.includes('\\')) return false;
  const normalized = path.replace(/\\/g, '/');
  if (normalized.startsWith('/') || /^[a-zA-Z]:/.test(normalized)) return false;
  const parts = normalized.split('/');
  return parts.every(part => part && part !== '.' && part !== '..' && !IGNORED_SEGMENTS.has(part.toLowerCase()));
}

const OPENER = /^<<<(READ|EDIT|WRITE)(?:[ \t]+(.+?))?[ \t]*$/;

// Small models often close blocks with a conflict-style marker such as
// ">>>>>>> Cargo.toml" or ">>>>>>> REPLACE" instead of the plain ">>>".
function closesBlock(line, type, path) {
  const trimmed = line.trimEnd();
  if (trimmed === '>>>') return true;
  const marker = trimmed.match(/^>{7}[ \t]+(.+)$/);
  if (!marker) return false;
  if (type === 'EDIT') return marker[1] === 'REPLACE';
  return Boolean(path) && marker[1] === path;
}

export function parseActions(response) {
  const edits = [];
  const reads = [];
  const errors = [];
  const prose = [];
  const lines = response.split('\n');
  let index = 0;
  while (index < lines.length) {
    const opener = lines[index].replace(/\r$/, '').match(OPENER);
    if (!opener) {
      prose.push(lines[index]);
      index += 1;
      continue;
    }
    const [, type, rawPath] = opener;
    const path = rawPath?.trim();
    let end = index + 1;
    while (end < lines.length && !closesBlock(lines[end].replace(/\r$/, ''), type, path)) end += 1;
    if (end >= lines.length) {
      errors.push(`The ${type} action for ${path || 'an unnamed file'} was never closed, so nothing was changed.`);
      prose.push(...lines.slice(index));
      break;
    }
    let bodyLines = lines.slice(index + 1, end);
    if (type === 'EDIT' && lines[end].replace(/\r$/, '').trimEnd() !== '>>>') {
      bodyLines = [...bodyLines, lines[end]];
      if (lines[end + 1]?.replace(/\r$/, '').trimEnd() === '>>>') end += 1;
    }
    index = end + 1;
    const body = bodyLines.length ? `${bodyLines.join('\n')}\n` : '';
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
    text: prose.join('\n').trim(),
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
