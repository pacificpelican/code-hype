import test from 'node:test';
import assert from 'node:assert/strict';
import { applyEditToText, isSafeProjectPath, parseActions } from './edits.js';

test('parses prose, project reads, exact replace edits, and complete writes', () => {
  const result = parseActions([
    'I found two relevant files.',
    '<<<READ',
    'src/app.js',
    'README.md',
    '>>>',
    '<<<EDIT src/app.js',
    '<<<<<<< SEARCH',
    'const answer = 1;',
    '=======',
    'const answer = 42;',
    '>>>>>>> REPLACE',
    '>>>',
    '<<<WRITE docs/new.md',
    '# New notes',
    '>>>',
  ].join('\n'));

  assert.equal(result.text, 'I found two relevant files.');
  assert.deepEqual(result.reads, ['src/app.js', 'README.md']);
  assert.deepEqual(result.edits, [
    { path: 'src/app.js', op: 'replace', find: 'const answer = 1;', replace: 'const answer = 42;' },
    { path: 'docs/new.md', op: 'write', content: '# New notes\n' },
  ]);
});

test('only applies a unique exact match', () => {
  assert.equal(applyEditToText('let count = 1;\n', {
    path: 'src/count.js',
    op: 'replace',
    find: 'count = 1',
    replace: 'count = 2',
  }), 'let count = 2;\n');
  assert.throws(() => applyEditToText('x x', { path: 'a.js', op: 'replace', find: 'x', replace: 'y' }), /more than once/);
  assert.throws(() => applyEditToText('nothing', { path: 'a.js', op: 'replace', find: 'x', replace: 'y' }), /not found/);
  assert.throws(() => applyEditToText('x', { path: 'a.js', op: 'replace', find: '', replace: 'y' }), /empty search/);
});

test('rejects absolute and traversal paths while allowing ordinary dotfiles', () => {
  for (const path of ['../secret.txt', 'src/../../secret.txt', '/etc/passwd', 'C:\\Users\\me\\secret', 'src\\secret.js', 'storage/data.json', '.git/config']) {
    assert.equal(isSafeProjectPath(path), false, path);
  }
  assert.equal(isSafeProjectPath('.gitignore'), true);
  assert.equal(isSafeProjectPath('src/app.js'), true);
});

test('reports malformed action blocks without losing surrounding prose', () => {
  const result = parseActions([
    'Keep this explanation.',
    '<<<EDIT src/app.js',
    'not a supported search/replace block',
    '>>>',
  ].join('\n'));

  assert.equal(result.text, 'Keep this explanation.');
  assert.deepEqual(result.edits, []);
  assert.deepEqual(result.errors, ['The EDIT action was malformed and was not applied.']);
});
