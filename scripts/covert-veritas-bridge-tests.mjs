import assert from 'node:assert/strict';
import { attachCovertVeritas, loadCovertVeritas, resetCovertVeritasCache } from '../src/covert/veritas-bridge.mjs';

let pass = 0;
let fail = 0;
const check = (name, fn) => {
  try { fn(); pass++; console.log('ok  ', name); }
  catch (e) { fail++; console.log('FAIL', name, '-', e?.message || e); }
};

const mod = await loadCovertVeritas({ force: true });
check('canonical Covert Veritas is available', () => {
  assert.equal(mod.available, true);
  assert.equal(mod.module, 'harness/veritas.mjs');
  assert.ok(mod.root.replaceAll('\\', '/').endsWith('covert-nightshift-integration'));
});

const okResult = await attachCovertVeritas('test_execute', { ok: true, exit_code: 0, passed: 3, failed: 0 });
check('passing test evidence is verified', () => {
  assert.equal(okResult.ok, true);
  assert.equal(okResult.covert_veritas.available, true);
  assert.equal(okResult.covert_veritas.status, 'verified');
  assert.equal(okResult.covert_veritas.passed, true);
  assert.equal(okResult.covert_veritas.grants_authority, false);
  assert.equal(okResult.covert_veritas.advisory, true);
});

const badResult = await attachCovertVeritas('test_execute', { ok: false, exit_code: 1, failed: 2 });
check('failing test evidence abstains, does not fabricate a pass', () => {
  assert.equal(badResult.ok, false);
  assert.equal(badResult.covert_veritas.status, 'abstain-needs-evidence');
  assert.equal(badResult.covert_veritas.passed, false);
  assert.deepEqual(badResult.covert_veritas.failed_checks, ['tests']);
  assert.equal(badResult.covert_veritas.threshold, 0.9);
});

const buildResult = await attachCovertVeritas('build_execute', { ok: true, exit_code: 0 });
check('passing build evidence is verified as a compile check', () => {
  assert.equal(buildResult.covert_veritas.status, 'verified');
  assert.equal(buildResult.covert_veritas.passed, true);
});

const readResult = await attachCovertVeritas('fs_read', { ok: true, path: 'x', text: 'hello' });
check('non-verification tool results are unchanged', () => {
  assert.equal(readResult.covert_veritas, undefined);
  assert.equal(readResult.text, 'hello');
});

resetCovertVeritasCache();
const missing = await loadCovertVeritas({ root: 'C:/CipherMissions/does-not-exist', force: true });
check('missing Covert tree fails as UNAVAILABLE, not as a pass', () => {
  assert.equal(missing.available, false);
  assert.equal(missing.reason, 'COVERT_VERITAS_UNAVAILABLE');
});
const savedRoot = process.env.COVERT_CODER_ROOT;
process.env.COVERT_CODER_ROOT = 'C:/CipherMissions/does-not-exist';
resetCovertVeritasCache();
const missingResult = await attachCovertVeritas('test_execute', { ok: true, exit_code: 0 });
check('missing tree is attached as unavailable, never as a pass', () => {
  assert.equal(missingResult.ok, true);
  assert.equal(missingResult.covert_veritas.available, false);
  assert.equal(missingResult.covert_veritas.reason, 'COVERT_VERITAS_UNAVAILABLE');
  assert.equal(missingResult.covert_veritas.grants_authority, false);
});
if (savedRoot === undefined) delete process.env.COVERT_CODER_ROOT; else process.env.COVERT_CODER_ROOT = savedRoot;
resetCovertVeritasCache();

console.log(`covert-veritas-bridge-tests: ${pass} passed, ${fail} failed`);
if (fail) process.exitCode = 1;
