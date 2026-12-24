// MCP RUNTIME - a configured server, its tools on the capability bus, and the
// honest states. Real child process (the fake server), no network, temp config.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-mcp-runtime-'));
const file = path.join(dir, 'mcp.json');
const FIXTURE = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'mcp-fake-server.mjs');

const { addServer, removeServer, refresh, listServers, mcpState, callTool, shutdown } = await import('../src/mcp/runtime.mjs');
const { listCapabilities } = await import('../src/workstation/index.mjs');

after(() => { shutdown(); });

test('a configured stdio server becomes available and its tools become capabilities on the bus', async () => {
  const w = addServer('fake', { command: process.execPath, args: [FIXTURE], env: { FAKE_MCP_MODE: 'ok' }, timeout_ms: 5000 }, { file });
  assert.equal(w.ok, true);
  const r = await refresh({ file });
  assert.equal(r.ok, true);
  const server = r.servers.find((s) => s.name === 'fake');
  assert.equal(server.state, 'available');
  assert.deepEqual(server.tools.map((t) => t.capability), ['mcp__fake__search', 'mcp__fake__write_note']);
  assert.equal(server.tools[0].readOnly, true);
  assert.equal(server.tools[0].signature, '(query: string, limit?: number)');
  const caps = listCapabilities();
  const search = caps.find((c) => c.name === 'mcp__fake__search');
  const write = caps.find((c) => c.name === 'mcp__fake__write_note');
  assert.ok(search && write, 'both tools are on the bus');
  assert.equal(search.class, 0, 'a tool the server declares read-only is class 0');
  assert.equal(write.class, 1, 'every other tool is class 1: approval on every call');
  assert.match(search.desc, /\[MCP fake\]/);
  assert.equal(JSON.stringify(server).includes('FAKE_MCP_MODE'), false, 'the projection never carries env values');
  assert.match(mcpState({ file }).note, /approval/);
});

test('a call goes to the server and the result comes back', async () => {
  const ok = await callTool('fake', 'search', { query: 'blue ball' });
  assert.equal(ok.ok, true);
  assert.match(ok.content[0].text, /called search with \{"query":"blue ball"\}/);
  const unknownServer = await callTool('ghost', 'search', {});
  assert.equal(unknownServer.ok, false);
  assert.equal(unknownServer.error, 'MCP_SERVER_NOT_AVAILABLE');
  const badName = await callTool('fake', '../escape', {});
  assert.equal(badName.error, 'INVALID_MCP_TOOL_NAME');
});

test('a disabled server keeps no capability and a removed server disappears', async () => {
  addServer('fake', { command: process.execPath, args: [FIXTURE], enabled: false }, { file });
  await refresh({ file });
  assert.equal(listServers({ file }).find((s) => s.name === 'fake').state, 'disabled');
  assert.equal(listCapabilities().some((c) => c.name.startsWith('mcp__fake__')), false);
  removeServer('fake', { file });
  const r = await refresh({ file });
  assert.equal(r.servers.length, 0);
  assert.equal(listCapabilities().some((c) => c.name.startsWith('mcp__')), false);
});

test('a server that cannot start is reported with its reason and never guessed', async () => {
  addServer('broken', { command: process.execPath, args: ['-e', 'process.exit(4)'], timeout_ms: 2000 }, { file });
  const r = await refresh({ file });
  const s = r.servers.find((x) => x.name === 'broken');
  assert.equal(s.state, 'error');
  assert.match(String(s.error), /MCP_SERVER_EXITED|MCP_SPAWN_FAILED|MCP_NOT_RUNNING|MCP_WRITE_FAILED/);
  assert.deepEqual(s.tools, []);
  assert.equal(listCapabilities().some((c) => c.name.startsWith('mcp__broken__')), false);
  removeServer('broken', { file });
  await refresh({ file });
});

test('an http server is refused by name', () => {
  const w = addServer('remote', { type: 'http', url: 'https://example.com/mcp' }, { file });
  assert.equal(w.ok, false);
  assert.equal(w.error, 'MCP_TRANSPORT_NOT_SUPPORTED');
});
