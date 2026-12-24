// THE OBSERVATION AND RECOVERY CONTRACT - what the model reads after a tool
// call. Pure projection (compactEnvelope); no daemon, no engine.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.CIPHER_HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-observation-'));
const { compactEnvelope } = await import('../src/resident.mjs');

test('a success says so, and carries its artifacts', () => {
  const env = compactEnvelope({ ok: true, name: 'fs_read', result: { path: 'E:/x/y.txt', text: 'hello' }, timing_ms: 12 });
  assert.equal(env.ok, true);
  assert.equal(env.status, 'success');
  assert.equal(env.error, null);
  assert.deepEqual(env.artifacts, ['E:/x/y.txt']);
  assert.equal(Object.prototype.hasOwnProperty.call(env, 'next_actions'), false, 'a success needs no recovery steps');
  assert.equal(env.result.text, 'hello', 'the result itself is untouched');
});

test('a refusal names what happened and what to do next', () => {
  const env = compactEnvelope({ ok: false, name: 'fs_write', error: 'AUTHORITY_REQUIRED', authority: { class: 1, reason: 'needs approval' } });
  assert.equal(env.status, 'error');
  assert.match(env.summary, /fs_write did not run: AUTHORITY_REQUIRED/);
  assert.equal(env.next_actions.length, 3);
  assert.match(env.next_actions[1], /Do not call fs_write again in this turn/);
  assert.match(env.next_actions[2], /stop and say what could not be done/);
});

test('an unknown capability is answered with the naming rule, not a retry', () => {
  const env = compactEnvelope({ ok: false, name: 'magic_tool', error: 'UNKNOWN_CAPABILITY' });
  assert.match(env.next_actions[0], /Name a capability from the task tool list exactly/);
  assert.match(env.next_actions[1], /Do not invent a capability name/);
});

test('a project-gate refusal points at the operator, not at a retry', () => {
  const env = compactEnvelope({ ok: false, name: 'fs_read', error: 'PROJECT_NOT_ASSIGNED', detail: 'owned by someone else' });
  assert.match(env.summary, /owned by someone else/);
  assert.match(env.next_actions[0], /only the operator can change ownership/);
  assert.match(env.next_actions[1], /Do not retry the same target/);
});

test('any other failure is bounded to one corrected retry', () => {
  const env = compactEnvelope({ ok: false, name: 'terminal_execute', error: 'CAPABILITY_FAILED', detail: 'the command exited 1' });
  assert.match(env.next_actions[1], /Retry at most once/);
  assert.match(env.next_actions[2], /If it fails again, stop and report/);
});

test('the existing shape law still holds: result only on success, truncation kept', () => {
  const failed = compactEnvelope({ ok: false, name: 'x', error: 'CAPABILITY_FAILED' });
  assert.equal(Object.prototype.hasOwnProperty.call(failed, 'result'), false);
  const big = compactEnvelope({ ok: true, name: 'doc_read', result: { text: 'z'.repeat(400000) } });
  assert.equal(big.result_truncated, true);
  assert.equal(typeof big.result_preview, 'string');
});

test('the task view for a web request shows the search tool that returns results, and not the one that opens a browser', async () => {
  const { buildProjection } = await import('../src/resident.mjs');
  const { projection, taskTools } = await buildProjection('search online for the price of a blue ball');
  assert.ok(Array.isArray(taskTools) && taskTools.length > 0, 'the projection names the tools the model may call');
  assert.ok(taskTools.includes('web_search'), 'the search tool that returns results is in the view');
  assert.equal(taskTools.includes('browser_search'), false, 'the action that only opens a search page is not');
  assert.equal(/browser_search/.test(String(projection.text || '')), false, 'and it is named nowhere in the prompt');
  const nonWeb = await buildProjection('read the file notes.txt');
  assert.equal((nonWeb.taskTools || []).includes('browser_search'), false);
});
