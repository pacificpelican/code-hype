import test from 'node:test';
import assert from 'node:assert/strict';
import { externalChangeAction } from './external-change.js';

test('refreshes clean buffers and preserves dirty buffers after disk changes', () => {
  assert.equal(externalChangeAction(10, 10, 'same', 'same', false), 'unchanged');
  assert.equal(externalChangeAction(10, 20, 'old', 'new', false), 'reload');
  assert.equal(externalChangeAction(10, 10, 'old', 'new', false), 'reload');
  assert.equal(externalChangeAction(10, 10, 'old', 'new', true), 'preserve-dirty');
});
