// MCP STDIO CLIENT - against a real child process speaking newline-delimited
// JSON-RPC (tests/fixtures/mcp-fake-server.mjs). No network, no Cipher state.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { McpStdioClient, childEnvironment } from '../src/mcp/client.mjs';

const FIXTURE = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'mcp-fake-server.mjs');

function client(mode = 'ok', extra = {}) {
  return new McpStdioClient({
    name: 'fake',
    command: process.execPath,
    args: [FIXTURE],
    env: { FAKE_MCP_MODE: mode },
    timeoutMs: 4000,
    ...extra,
  });
}

test('the handshake and tools/list answer with the server own tools', async () => {
  const c = client();
  try {
    const info = await c.start();
    assert.equal(info.serverInfo.name, 'fake');
    const tools = await c.listTools();
    assert.deepEqual(tools.map((t) => t.name), ['search', 'write_note']);
    assert.equal(tools[0].readOnly, true);
    assert.equal(tools[1].readOnly, false);
    assert.equal(tools[0].inputSchema.required[0], 'query');
  } finally { c.close(); }
});

test('tools/call returns the server content', async () => {
  const c = client();
  try {
    await c.start();
    const result = await c.callTool('search', { query: 'blue ball' });
    assert.match(result.content[0].text, /called search with \{"query":"blue ball"\}/);
  } finally { c.close(); }
});

test('a server that never answers is a named timeout', async () => {
  const c = client('hang');
  try {
    await c.start();
    await assert.rejects(() => c.callTool('search', { query: 'x' }), (err) => err.code === 'MCP_TIMEOUT');
  } finally { c.close(); }
});

test('a JSON-RPC error is an McpError carrying the server message', async () => {
  const c = client('error');
  try {
    await c.start();
    await assert.rejects(() => c.callTool('write_note', { text: 'x' }), (err) => err.code === 'MCP_SERVER_ERROR' && /refused/.test(err.message));
  } finally { c.close(); }
});

test('a server that exits is reported, never waited on', async () => {
  const c = client('exit', { timeoutMs: 3000 });
  try {
    await assert.rejects(() => c.start(), (err) => ['MCP_SERVER_EXITED', 'MCP_SPAWN_FAILED', 'MCP_NOT_RUNNING', 'MCP_WRITE_FAILED'].includes(err.code));
  } finally { c.close(); }
});

test('the child environment is an allow-list plus the operator own variables', () => {
  const base = { PATH: 'p', SystemRoot: 'r', CIPHER_CLOUD_NVIDIA_KEY: 'secret', CIPHER_HOME: 'home', RANDOM: 'x' };
  const env = childEnvironment({ FAKE_MCP_MODE: 'ok' }, base);
  assert.equal(env.PATH, 'p');
  assert.equal(env.SystemRoot, 'r');
  assert.equal(env.FAKE_MCP_MODE, 'ok');
  assert.equal(Object.keys(env).some((key) => key.startsWith('CIPHER_')), false, 'no Cipher variable reaches a server');
  assert.equal(Object.keys(env).includes('RANDOM'), false);
});
