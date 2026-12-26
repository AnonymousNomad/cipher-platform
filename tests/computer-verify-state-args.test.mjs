// VERIFY_STATE MUST REFUSE WRONG ARGUMENTS WITH A NAMED ERROR.
// MEASURED 2026-12-20T03:29-03:30Z (night mission attempt #3, evidence
// cu-phaseb/20261219/mission-result-nightshift.json): the model sent
// { pattern: 'Google' } where the schema requires { title }. The PowerShell
// layer silently ignored the unknown key and answered found:false with an
// empty title - a false negative the model could not self-correct from. Two
// of those in a row stopped an otherwise successful Edge -> google navigation.
process.env.CIPHER_COMPUTER_OVERLAY = 'off';
import { srcUrl } from './_root.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
const computer = await import(srcUrl('src/capabilities/computer.mjs').href);

test('verify_state refuses a misnamed argument (pattern) with TITLE_REQUIRED and the expected vocabulary', async () => {
  const r = await computer.verifyState({ pattern: 'Google', timeoutMs: 300 });
  assert.equal(r.ok, false, 'a misnamed verify must not answer found:false silently');
  assert.equal(r.error, 'TITLE_REQUIRED');
  assert.ok(Array.isArray(r.expected) && r.expected.includes('title'), 'the expected arg names must be listed');
  assert.ok(Array.isArray(r.provided) && r.provided.includes('pattern'), 'what the caller actually sent must be echoed');
});

test('verify_state refuses an empty title with the same named error', async () => {
  const r = await computer.verifyState({ timeoutMs: 300 });
  assert.equal(r.ok, false);
  assert.equal(r.error, 'TITLE_REQUIRED');
});
