// Contract: every statement Cipher makes about its own daemon port must come
// from the one config (config.mjs PORT, driven by CIPHER_PORT). A literal
// port is wrong the moment the daemon runs anywhere but the default, and the
// pairing offer is not merely wrong then - it reaches for a port this
// instance does not own.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(REPO, p), 'utf8');
const server = read('src/server.mjs');
const awareness = read('src/workstation/v0/awareness.mjs');
const config = read('src/config.mjs');

// The pairing feature region: its comment, its route, its body.
function pairingRegion(source) {
  const start = source.indexOf('// SCANNING PAIRING');
  assert.ok(start > -1, 'pairing comment not found');
  const end = source.indexOf("if (p === '/api/chat' && req.method === 'POST')", start);
  assert.ok(end > start, 'pairing region end not found');
  return source.slice(start, end);
}

test('the daemon port is configurable, not a literal', () => {
  assert.match(config, /export const PORT = Number\(process\.env\.CIPHER_PORT \|\| \d+\)/);
});

test('the pairing offer never names a literal port', () => {
  const region = pairingRegion(server);
  const hits = region.match(/8741/g) || [];
  assert.deepEqual(hits, [], 'pairing region still names the literal port 8741');
});

test('the pairing offer forwards the configured port over adb', () => {
  assert.match(pairingRegion(server), /'forward', `tcp:\$\{PORT\}`, `tcp:\$\{PORT\}`/);
});

test('the pairing offer advertises the configured port to the tablet', () => {
  assert.match(pairingRegion(server), /const address = `http:\/\/127\.0\.0\.1:\$\{PORT\}`;/);
});

test('workstation awareness reports the configured daemon port', () => {
  const at = awareness.indexOf('cipher_daemon:');
  assert.ok(at > -1, 'cipher_daemon entry not found');
  const line = awareness.slice(at, awareness.indexOf('\n', at));
  assert.equal(/8741/.test(line), false, 'awareness still reports the literal port 8741');
  assert.match(line, /listening: PORT/);
});

test('awareness imports PORT from the one config', () => {
  assert.match(awareness, /import \{[^}]*\bPORT\b[^}]*\} from '\.\.\/\.\.\/config\.mjs';/);
});