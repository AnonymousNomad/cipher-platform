// MCP RUNTIME - the operator's servers, their tools, and their place on the
// capability bus.
//
// A server connects when its tools are needed: at boot, on an explicit reload,
// or on a call. A server that cannot start is REPORTED with its reason and
// never guessed. Every tool becomes a capability named mcp__<server>__<tool>
// and passes through the same gates as a built-in one: the assignment gate,
// Authority by class (class 0 only when the server itself declares the tool
// read-only, class 1 otherwise), the execution trace and the receipt.

import { McpStdioClient } from './client.mjs';
import { readConfig, writeConfig, SERVER_NAME_RE, TOOL_NAME_RE, MCP_STATE_SCHEMA } from './config.mjs';
import { registerDynamicCapability, unregisterDynamicCapabilities } from '../workstation/index.mjs';

const pool = new Map(); // name -> { config, client, state, error, tools, connectedAt }

export function capabilityName(server, tool) {
  return 'mcp__' + server + '__' + tool;
}

// A compact argument list from the server's own inputSchema, so the model can
// call the tool with the arguments the server actually declared.
export function signature(tool) {
  const schema = tool && tool.inputSchema && typeof tool.inputSchema === 'object' ? tool.inputSchema : null;
  const props = schema && schema.properties && typeof schema.properties === 'object' ? schema.properties : {};
  const required = schema && Array.isArray(schema.required) ? schema.required : [];
  const parts = Object.keys(props).slice(0, 12).map((key) => {
    const p = props[key] && typeof props[key] === 'object' ? props[key] : {};
    const type = Array.isArray(p.type) ? p.type.join('|') : (typeof p.type === 'string' ? p.type : 'any');
    return key + (required.includes(key) ? '' : '?') + ': ' + type;
  });
  return '(' + parts.join(', ') + ')';
}

function sameConfig(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

async function drop(name, state, error = null) {
  const entry = pool.get(name);
  if (entry && entry.client) { try { entry.client.close(); } catch { /* already closed */ } }
  unregisterDynamicCapabilities('mcp__' + name + '__');
  pool.set(name, { config: entry ? entry.config : null, client: null, state, error, tools: [], connectedAt: null });
}

async function connect(name, server) {
  const previous = pool.get(name);
  if (previous && previous.client) { try { previous.client.close(); } catch { /* already closed */ } }
  unregisterDynamicCapabilities('mcp__' + name + '__');
  const client = new McpStdioClient({
    name,
    command: server.command,
    args: server.args,
    env: server.env,
    timeoutMs: server.timeout_ms,
  });
  pool.set(name, { config: server, client, state: 'connecting', error: null, tools: [], connectedAt: null });
  try {
    await client.start();
    const tools = await client.listTools();
    const usable = tools.filter((tool) => TOOL_NAME_RE.test(tool.name));
    for (const tool of usable) {
      registerDynamicCapability(capabilityName(name, tool.name), {
        class: tool.readOnly ? 0 : 1,
        desc: '[MCP ' + name + '] ' + String(tool.description || tool.name).slice(0, 240) + ' args ' + signature(tool),
        fn: async (args) => callTool(name, tool.name, args || {}),
      });
    }
    pool.set(name, { config: server, client, state: 'available', error: null, tools: usable, connectedAt: new Date().toISOString() });
  } catch (err) {
    try { client.close(); } catch { /* already closed */ }
    unregisterDynamicCapabilities('mcp__' + name + '__');
    pool.set(name, {
      config: server,
      client: null,
      state: 'error',
      error: String(err && err.code ? err.code + ': ' : '') + String(err && err.message ? err.message : err),
      tools: [],
      connectedAt: null,
    });
  }
}

// Re-read the configuration and bring the pool in line with it. A server that
// already failed is not retried on every refresh: an explicit reload is the
// operator's way to try again.
export async function refresh({ file = null } = {}) {
  const config = readConfig({ file });
  if (config.error) return { ok: false, error: config.error, servers: [] };
  const seen = new Set();
  for (const [name, server] of Object.entries(config.servers)) {
    seen.add(name);
    const entry = pool.get(name);
    if (!server.enabled) { await drop(name, 'disabled'); continue; }
    if (!server.command || server.type !== 'stdio') { await drop(name, 'error', 'MCP_TRANSPORT_NOT_SUPPORTED: ' + server.type); continue; }
    if (entry && entry.config && sameConfig(entry.config, server) && (entry.state === 'available' || entry.state === 'error')) continue;
    await connect(name, server);
  }
  for (const name of [...pool.keys()]) {
    if (!seen.has(name)) { await drop(name, 'removed'); pool.delete(name); }
  }
  return { ok: true, servers: listServers({ file }) };
}

export function listServers({ file = null } = {}) {
  const config = readConfig({ file });
  return Object.values(config.servers).map((server) => {
    const entry = pool.get(server.name);
    return {
      name: server.name,
      type: server.type,
      enabled: server.enabled,
      state: !server.enabled ? 'disabled' : (entry ? entry.state : 'configured'),
      error: entry ? entry.error : null,
      command: server.command,
      args: server.args,
      description: server.description,
      timeout_ms: server.timeout_ms,
      connected_at: entry ? entry.connectedAt : null,
      tools: entry && entry.state === 'available'
        ? entry.tools.map((tool) => ({
          name: tool.name,
          capability: capabilityName(server.name, tool.name),
          description: tool.description,
          readOnly: tool.readOnly,
          signature: signature(tool),
        }))
        : [],
    };
  });
}

export function mcpState({ file = null } = {}) {
  const config = readConfig({ file });
  return {
    schema: MCP_STATE_SCHEMA,
    config_error: config.error,
    servers: listServers({ file }),
    note: 'An MCP server is a program the operator chose to run. Its tools are class 1 (approval on every call) unless the server itself declares a tool read-only. Cipher adds no server on its own.',
  };
}

export async function callTool(serverName, toolName, args = {}) {
  if (!SERVER_NAME_RE.test(String(serverName)) || !TOOL_NAME_RE.test(String(toolName))) {
    return { ok: false, error: 'INVALID_MCP_TOOL_NAME', detail: String(serverName) + '/' + String(toolName) };
  }
  const entry = pool.get(serverName);
  if (!entry || entry.state !== 'available' || !entry.client) {
    return { ok: false, error: 'MCP_SERVER_NOT_AVAILABLE', detail: String(serverName) };
  }
  try {
    const result = await entry.client.callTool(toolName, args);
    return {
      ok: !(result && result.isError === true),
      server: serverName,
      tool: toolName,
      content: result && Array.isArray(result.content) ? result.content : [],
      isError: Boolean(result && result.isError === true),
    };
  } catch (err) {
    return { ok: false, error: err && err.code ? err.code : 'MCP_CALL_FAILED', detail: String(err && err.message ? err.message : err) };
  }
}

export function addServer(name, server, { file = null } = {}) {
  return writeConfig({ servers: { [String(name)]: server } }, { file });
}

export function removeServer(name, { file = null } = {}) {
  return writeConfig({ servers: { [String(name)]: null } }, { file });
}

export function shutdown() {
  for (const [name, entry] of pool) {
    if (entry && entry.client) { try { entry.client.close(); } catch { /* already closed */ } }
    unregisterDynamicCapabilities('mcp__' + name + '__');
  }
  pool.clear();
}

// Boot: connect in the background so a slow or broken server never delays the
// daemon, and close every child when the process exits.
export function startMcp({ file = null } = {}) {
  refresh({ file }).catch(() => { /* the state listing reports what failed */ });
  if (!startMcp.registered) {
    startMcp.registered = true;
    process.once('exit', () => { shutdown(); });
  }
  return true;
}
