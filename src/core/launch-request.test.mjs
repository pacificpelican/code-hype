import test from 'node:test';
import assert from 'node:assert/strict';
import { matchesLaunchProject, parseLaunchRequest, projectNameFromPath } from './launch-request.js';

test('parses encoded workspace launch requests', () => {
  assert.deepEqual(
    parseLaunchRequest('?project=C%3A%5Cwork%5Cdemo&file=src%2Fmain.js'),
    { projectPath: 'C:\\work\\demo', filePath: 'src/main.js' },
  );
  assert.equal(parseLaunchRequest('?file=src%2Fmain.js'), null);
});

test('matches a selected folder by name across path separator styles', () => {
  assert.equal(projectNameFromPath('C:\\work\\demo\\'), 'demo');
  assert.equal(projectNameFromPath('/home/user/demo'), 'demo');
  assert.equal(matchesLaunchProject('Demo', 'C:\\work\\demo'), true);
  assert.equal(matchesLaunchProject('other', 'C:\\work\\demo'), false);
});
