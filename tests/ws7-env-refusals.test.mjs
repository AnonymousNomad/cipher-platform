// WS-7 item 8: environment refusals. Each case runs src/config.mjs in a
// child process with the isolated CIPHER_HOME from the suite preload; no daemon
// starts and nothing writes the live home.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function probe(extra) {
  const env = {
    ...process.env,
    CIPHER_EDITION: '',
    CIPHER_SILENT_ORIGINS: '',
    COVERT_CERTIFIED_BUILD_ID: '',
    COVERT_CERTIFIED_BINARY_SHA256: '',
    CIPHER_ALLOW_CERT_OVERRIDES: '',
    CIPHER_PORT: '',
    ...extra,
  };
  return spawnSync(process.execPath, [
    '--input-type=module', '-e',
    "const c = await import('./src/config.mjs'); console.log(JSON.stringify({ edition: c.CIPHER_EDITION, port: c.PORT, home: c.CIPHER_HOME }));",
  ], { cwd: REPO_ROOT, encoding: 'utf8', env });
}

function refused(result, code) {
  assert.notEqual(result.status, 0, 'config import must fail');
  assert.match(String(result.stderr || ''), new RegExp(code + ':'), 'stderr must carry the named refusal');
}

test('COVERT_CERTIFIED_BUILD_ID override is refused without the test flag', () => {
  const r = probe({ COVERT_CERTIFIED_BUILD_ID: 'not-the-written-pin' });
  refused(r, 'CERT_PIN_OVERRIDE_REFUSED');
  assert.match(r.stderr, /COVERT_CERTIFIED_BUILD_ID/);
});

test('COVERT_CERTIFIED_BINARY_SHA256 override is refused without the test flag', () => {
  const r = probe({ COVERT_CERTIFIED_BINARY_SHA256: 'f'.repeat(64) });
  refused(r, 'CERT_PIN_OVERRIDE_REFUSED');
  assert.match(r.stderr, /COVERT_CERTIFIED_BINARY_SHA256/);
});

test('the overrides are accepted with the explicit test flag', () => {
  const r = probe({
    CIPHER_ALLOW_CERT_OVERRIDES: '1',
    COVERT_CERTIFIED_BUILD_ID: 'test-build',
    COVERT_CERTIFIED_BINARY_SHA256: 'f'.repeat(64),
  });
  assert.equal(r.status, 0, String(r.stderr));
  const out = JSON.parse(r.stdout.trim());
  assert.equal(out.edition, 'operator');
});

test('CIPHER_SILENT_ORIGINS non-empty is refused at boot', () => {
  const r = probe({ CIPHER_SILENT_ORIGINS: 'https://example.invalid' });
  refused(r, 'CIPHER_SILENT_ORIGINS_DISABLED');
});

test('CIPHER_EDITION unrecognised value is refused, not silently defaulted', () => {
  const r = probe({ CIPHER_EDITION: 'administrator' });
  refused(r, 'CIPHER_EDITION_INVALID');
});

test('CIPHER_EDITION valid values and CIPHER_PORT override are honoured', () => {
  const r = probe({ CIPHER_EDITION: 'barry', CIPHER_PORT: '9101' });
  assert.equal(r.status, 0, String(r.stderr));
  const out = JSON.parse(r.stdout.trim());
  assert.equal(out.edition, 'barry');
  assert.equal(out.port, 9101);
});

test('child sees the isolated CIPHER_HOME from the suite preload', () => {
  const r = probe({});
  assert.equal(r.status, 0, String(r.stderr));
  const out = JSON.parse(r.stdout.trim());
  assert.equal(out.home, process.env.CIPHER_HOME);
});
