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

test('dsh: credential resolution supplies only the configured provider entries', (t) => {
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const env = dsh.credentialEnvForDsh();
  assert.deepEqual(Object.keys(env), ['AMD_TOKEN_PLAN2_API_KEY']);
  assert.equal(env.AMD_TOKEN_PLAN2_API_KEY, 'dummy-test-value');
  assert.equal('UNRELATED_SETTING' in env, false);
  assert.equal(dsh.routeAvailability('DeepSeek-V4.1-Flash').state, 'PUBLISHED');
});
