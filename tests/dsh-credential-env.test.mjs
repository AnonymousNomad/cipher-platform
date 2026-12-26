import { srcUrl } from './_root.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-credential-env-'));
const credentials = path.join(dir, 'credentials.yaml');
fs.writeFileSync(credentials, [
  'records: []',
  'refs:',
  '  AMD_TOKEN_PLAN2_API_KEY: dummy-test-value',
  '  UNRELATED_SETTING: not-for-this-provider',
  '',
].join('\n'));
process.env.CIPHER_DSH_CREDENTIALS = credentials;
const dsh = await import(srcUrl('src/delegation/dsh-adapter.mjs').href);

// CI (run 52010491956): the credential resolver lives OUTSIDE this repository
// and fails to load on machines without it (DSH_RUNNER_UNAVAILABLE). The
// fail-closed behaviour is the adapter's own and needs no test here; the
// resolution contract below needs the runner.
const RUNNER_STATE = dsh.runnerState();
const NEEDS_DSH_RUNNER = RUNNER_STATE.available
  ? false
  : 'the DSH credential runner module is not loadable on this machine (' + (RUNNER_STATE.detail || 'unavailable') + '); the credential-resolution contract is NOT_TESTED without it, the DSH_RUNNER_UNAVAILABLE fail-closed path is still proven by the adapter itself';

test('dsh: credential resolution supplies only the configured provider entries', { skip: NEEDS_DSH_RUNNER }, (t) => {
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const env = dsh.credentialEnvForDsh();
  assert.deepEqual(Object.keys(env), ['AMD_TOKEN_PLAN2_API_KEY']);
  assert.equal(env.AMD_TOKEN_PLAN2_API_KEY, 'dummy-test-value');
  assert.equal('UNRELATED_SETTING' in env, false);
  assert.equal(dsh.routeAvailability('DeepSeek-V4.1-Flash').state, 'PUBLISHED');
});
