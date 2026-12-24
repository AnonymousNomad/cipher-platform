// COMPUTER USE ARGUMENT SHAPES - the local model must never be shown a bare
// name for a tool that needs coordinates, a handle or a process id.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.CIPHER_HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-computer-hints-'));
const { argumentHint } = await import('../src/resident.mjs');
const { COMPUTER_TOOLS } = await import('../src/harness/computer-tools.mjs');

test('every computer-use tool shows the local model its argument shape', () => {
  assert.ok(COMPUTER_TOOLS.length >= 13, 'the computer tool group is the one the cloud seam declares');
  for (const tool of COMPUTER_TOOLS) {
    const hint = argumentHint(tool.id);
    assert.ok(hint && hint.startsWith('{'), tool.id + ' has no argument hint');
    for (const key of (tool.arguments.required || [])) {
      assert.ok(hint.includes('"' + key + '":'), tool.id + ' hint must name the required argument ' + key + ': ' + hint);
    }
  }
  assert.match(argumentHint('computer_click'), /"x":<number>/);
  assert.match(argumentHint('computer_click'), /"y":<number>/);
  assert.match(argumentHint('computer_click'), /"button"\?:/, 'an optional argument is marked optional');
  assert.equal(argumentHint('not_a_tool'), null);
  assert.equal(argumentHint(''), null);
});
