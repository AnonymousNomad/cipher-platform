// MCP CONFIGURATION - the operator's own mcp.json, read at call time.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { normalizeConfig, normalizeServer, readConfig, writeConfig, DEFAULT_TIMEOUT_MS, MAX_TIMEOUT_MS, MIN_TIMEOUT_MS, MAX_CONFIG_BYTES } from '../src/mcp/config.mjs';

function tmpFile() { return path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-mcp-config-')), 'mcp.json'); }

test('an absent file is an empty configuration, not a fault', () => {
  const c = readConfig({ file: tmpFile() });
  assert.equal(c.error, null);
  assert.deepEqual(c.servers, {});
});

test('a server is normalised: stdio by default, args and env as strings, timeout clamped, enabled by default', () => {
  const s = normalizeServer('research', { command: ' node ', args: ['server.mjs', 7], env: { TOKEN: 12 }, timeout_ms: 9999999 });
  assert.equal(s.name, 'research');
  assert.equal(s.type, 'stdio');
  assert.equal(s.command, 'node');
  assert.deepEqual(s.args, ['server.mjs', '7']);
  assert.deepEqual(s.env, { TOKEN: '12' });
  assert.equal(s.timeout_ms, MAX_TIMEOUT_MS);
  assert.equal(s.enabled, true);
  assert.equal(normalizeServer('x', { command: 'c', timeout_ms: 5 }).timeout_ms, MIN_TIMEOUT_MS);
  assert.equal(normalizeServer('x', { command: 'c' }).timeout_ms, DEFAULT_TIMEOUT_MS);
  assert.equal(normalizeServer('x', { command: 'c', enabled: 'false' }).enabled, false);
  assert.equal(normalizeServer('x', { url: 'https://example.com/mcp' }).type, 'http');
});

test('a malformed server name is dropped, never repaired', () => {
  const c = normalizeConfig({ mcpServers: { 'ok-1': { command: 'c' }, 'bad name': { command: 'c' }, '': { command: 'c' }, 'a/b': { command: 'c' } } });
  assert.deepEqual(Object.keys(c.servers), ['ok-1']);
});

test('a write adds, updates and removes, and refuses what it cannot honour', () => {
  const file = tmpFile();
  const added = writeConfig({ servers: { research: { command: 'node', args: ['s.mjs'] } } }, { file });
  assert.equal(added.ok, true);
  assert.equal(added.config.servers.research.command, 'node');
  const updated = writeConfig({ servers: { research: { command: 'node', args: ['s.mjs'], enabled: false } } }, { file });
  assert.equal(updated.config.servers.research.enabled, false);
  assert.equal(updated.config.servers.research.args.length, 1);
  for (const [name, server, error] of [
    ['bad name', { command: 'c' }, 'INVALID_SERVER_NAME'],
    ['remote', { type: 'http', url: 'https://example.com/mcp' }, 'MCP_TRANSPORT_NOT_SUPPORTED'],
    ['nocmd', { args: ['x'] }, 'MCP_COMMAND_REQUIRED'],
  ]) {
    const refused = writeConfig({ servers: { [name]: server } }, { file });
    assert.equal(refused.ok, false);
    assert.equal(refused.error, error);
  }
  assert.deepEqual(Object.keys(readConfig({ file }).servers), ['research'], 'a refusal writes nothing');
  const removed = writeConfig({ servers: { research: null } }, { file });
  assert.equal(removed.ok, true);
  assert.deepEqual(removed.config.servers, {});
});

test('an unreadable or oversized file is reported, never guessed', () => {
  const file = tmpFile();
  fs.writeFileSync(file, '{ not json', 'utf8');
  assert.equal(readConfig({ file }).error, 'MCP_CONFIG_UNREADABLE');
  const big = tmpFile();
  fs.writeFileSync(big, JSON.stringify({ mcpServers: { a: { command: 'c', description: 'x'.repeat(MAX_CONFIG_BYTES + 10) } } }), 'utf8');
  assert.equal(readConfig({ file: big }).error, 'MCP_CONFIG_TOO_LARGE');
  const refused = writeConfig({ servers: { b: { command: 'c' } } }, { file: big });
  assert.equal(refused.ok, false, 'a configuration that could not be read is never overwritten');
});
