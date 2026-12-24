// A minimal MCP server over stdio, for the client and runtime tests.
// Newline-delimited JSON-RPC on stdin/stdout. FAKE_MCP_MODE selects behaviour.
import readline from 'node:readline';

const mode = process.env.FAKE_MCP_MODE || 'ok';
if (mode === 'exit') { process.stderr.write('fake server exiting on purpose\n'); process.exit(3); }

const rl = readline.createInterface({ input: process.stdin });
function send(obj) { process.stdout.write(JSON.stringify(obj) + '\n'); }

rl.on('line', (line) => {
  let msg = null;
  try { msg = JSON.parse(line); } catch { return; }
  const { id, method, params } = msg;
  if (id === undefined || id === null) return; // a notification
  if (method === 'initialize') {
    send({ jsonrpc: '2.0', id, result: { protocolVersion: '2024-11-05', capabilities: { tools: {} }, serverInfo: { name: 'fake', version: '1' } } });
    return;
  }
  if (method === 'tools/list') {
    send({ jsonrpc: '2.0', id, result: { tools: [
      { name: 'search', description: 'Search the fake index', inputSchema: { type: 'object', properties: { query: { type: 'string' }, limit: { type: 'number' } }, required: ['query'] }, annotations: { readOnlyHint: true } },
      { name: 'write_note', description: 'Write a note', inputSchema: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] } },
    ] } });
    return;
  }
  if (method === 'tools/call') {
    const name = params && params.name;
    if (mode === 'hang' && name === 'search') return; // never answers
    if (mode === 'error' && name === 'write_note') { send({ jsonrpc: '2.0', id, error: { code: -32000, message: 'the fake server refused' } }); return; }
    send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: 'called ' + name + ' with ' + JSON.stringify((params && params.arguments) || {}) }] } });
    return;
  }
  send({ jsonrpc: '2.0', id, error: { code: -32601, message: 'method not found: ' + method } });
});
