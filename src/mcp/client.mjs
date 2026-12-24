// MCP STDIO CLIENT - one server, one child process, newline-delimited JSON-RPC.
//
// The server is a program the operator configured; it is spawned directly (no
// shell) and receives ONLY an allow-listed environment plus the variables the
// operator wrote into his own mcp.json. Nothing from the daemon's environment
// that is not on the allow-list travels with it - in particular no
// CIPHER_CLOUD_* variable.

import { spawn as nodeSpawn, spawnSync } from 'node:child_process';

export const PROTOCOL_VERSION = '2024-11-05';
const MAX_LINE_BYTES = 4 * 1024 * 1024;
const MAX_STDERR_BYTES = 8192;

const ENV_ALLOWLIST = [
  'PATH', 'SystemRoot', 'WINDIR', 'COMSPEC', 'PATHEXT', 'SYSTEMDRIVE',
  'TEMP', 'TMP', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'HOMEDRIVE', 'HOMEPATH', 'HOME',
  'NUMBER_OF_PROCESSORS', 'PROCESSOR_ARCHITECTURE', 'PROCESSOR_IDENTIFIER', 'OS',
  'ProgramData', 'ProgramFiles', 'ProgramFiles(x86)', 'PUBLIC', 'ALLUSERSAPPDATA',
];

export function childEnvironment(extra = {}, base = process.env) {
  const out = {};
  for (const key of ENV_ALLOWLIST) {
    const value = base ? base[key] : undefined;
    if (typeof value === 'string' && value) out[key] = value;
  }
  for (const [key, value] of Object.entries(extra || {})) out[key] = String(value == null ? '' : value);
  return out;
}

export class McpError extends Error {
  constructor(code, message, data = null) {
    super(message);
    this.name = 'McpError';
    this.code = code;
    this.data = data;
  }
}

export class McpStdioClient {
  constructor({
    name,
    command,
    args = [],
    env = {},
    timeoutMs = 30000,
    spawn = nodeSpawn,
    clientInfo = { name: 'cipher', version: '0.1.0' },
  }) {
    this.name = String(name);
    this.command = String(command);
    this.args = Array.isArray(args) ? args.map((a) => String(a)) : [];
    this.env = env && typeof env === 'object' ? { ...env } : {};
    this.timeoutMs = Number(timeoutMs) > 0 ? Number(timeoutMs) : 30000;
    this.spawn = spawn;
    this.clientInfo = clientInfo;
    this.child = null;
    this.started = null;
    this.exited = false;
    this.buffer = '';
    this.stderr = '';
    this.nextId = 0;
    this.pending = new Map();
    this.serverInfo = null;
  }

  start() {
    if (this.started) return this.started;
    this.started = new Promise((resolve, reject) => {
      let child;
      try {
        child = this.spawn(this.command, this.args, {
          stdio: ['pipe', 'pipe', 'pipe'],
          windowsHide: true,
          shell: false,
          env: childEnvironment(this.env),
        });
      } catch (err) {
        reject(new McpError('MCP_SPAWN_FAILED', String(err && err.message ? err.message : err)));
        return;
      }
      this.child = child;
      // A broken pipe on stdin (the server exited) must never become an
      // unhandled stream error: the exit handler reports the truth.
      if (child.stdin) child.stdin.on('error', () => { /* the exit handler reports it */ });
      if (child.stdout) {
        child.stdout.setEncoding('utf8');
        child.stdout.on('data', (chunk) => this.onData(chunk));
      }
      if (child.stderr) {
        child.stderr.setEncoding('utf8');
        child.stderr.on('data', (chunk) => { this.stderr = (this.stderr + chunk).slice(-MAX_STDERR_BYTES); });
      }
      child.on('error', (err) => this.fail(new McpError('MCP_SPAWN_FAILED', String(err && err.message ? err.message : err))));
      child.on('exit', (code, signal) => {
        this.exited = true;
        this.fail(new McpError('MCP_SERVER_EXITED', 'the server exited (' + (code == null ? signal : code) + ')' + (this.stderr.trim() ? ': ' + this.stderr.trim().slice(-300) : '')));
      });
      this.initialize().then(resolve, reject);
    });
    return this.started;
  }

  onData(chunk) {
    this.buffer += chunk;
    if (this.buffer.length > MAX_LINE_BYTES) {
      this.fail(new McpError('MCP_MESSAGE_TOO_LARGE', 'a message from the server exceeded ' + MAX_LINE_BYTES + ' bytes'));
      this.buffer = '';
      return;
    }
    let index = this.buffer.indexOf('\n');
    while (index >= 0) {
      const line = this.buffer.slice(0, index).trim();
      this.buffer = this.buffer.slice(index + 1);
      if (line) this.onLine(line);
      index = this.buffer.indexOf('\n');
    }
  }

  onLine(line) {
    let msg = null;
    try { msg = JSON.parse(line); } catch { return; }
    if (!msg || typeof msg !== 'object') return;
    if (msg.id === undefined || msg.id === null) return; // a notification
    const entry = this.pending.get(msg.id);
    if (entry) {
      this.pending.delete(msg.id);
      if (msg.error) entry.reject(new McpError('MCP_SERVER_ERROR', String(msg.error.message || 'the server returned an error'), msg.error));
      else entry.resolve(msg.result === undefined ? null : msg.result);
      return;
    }
    // A request FROM the server that Cipher does not implement: answer with a
    // JSON-RPC error so the server is never left waiting.
    if (typeof msg.method === 'string' && this.child && this.child.stdin) {
      try { this.child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: msg.id, error: { code: -32601, message: 'method not supported by this client: ' + msg.method } }) + '\n'); } catch { /* the server is gone */ }
    }
  }

  fail(err) {
    for (const [, entry] of this.pending) entry.reject(err);
    this.pending.clear();
  }

  write(payload) {
    if (!this.child || !this.child.stdin || this.exited) throw new McpError('MCP_NOT_RUNNING', 'the server is not running');
    this.child.stdin.write(JSON.stringify(payload) + '\n');
  }

  request(method, params = {}, { timeoutMs } = {}) {
    const id = ++this.nextId;
    const ms = Number(timeoutMs) > 0 ? Number(timeoutMs) : this.timeoutMs;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new McpError('MCP_TIMEOUT', method + ' did not answer within ' + ms + ' ms'));
      }, ms);
      this.pending.set(id, {
        resolve: (value) => { clearTimeout(timer); resolve(value); },
        reject: (err) => { clearTimeout(timer); reject(err); },
      });
      try { this.write({ jsonrpc: '2.0', id, method, params }); }
      catch (err) { clearTimeout(timer); this.pending.delete(id); reject(err); }
    });
  }

  notify(method, params = {}) {
    try { this.write({ jsonrpc: '2.0', method, params }); } catch { /* a notification is best-effort */ }
  }

  async initialize() {
    const result = await this.request('initialize', {
      protocolVersion: PROTOCOL_VERSION,
      capabilities: {},
      clientInfo: this.clientInfo,
    });
    this.serverInfo = result && result.serverInfo ? result.serverInfo : null;
    this.notify('notifications/initialized', {});
    return result;
  }

  async listTools() {
    const result = await this.request('tools/list', {});
    const tools = result && Array.isArray(result.tools) ? result.tools : [];
    return tools.map((tool) => ({
      name: String(tool && tool.name ? tool.name : ''),
      description: tool && typeof tool.description === 'string' ? tool.description : '',
      inputSchema: tool && tool.inputSchema && typeof tool.inputSchema === 'object' ? tool.inputSchema : null,
      readOnly: Boolean(tool && tool.annotations && tool.annotations.readOnlyHint === true),
    })).filter((tool) => tool.name);
  }

  async callTool(name, args = {}) {
    return this.request('tools/call', { name, arguments: args && typeof args === 'object' && !Array.isArray(args) ? args : {} });
  }

  close() {
    const child = this.child;
    this.child = null;
    if (!child) return;
    try { if (child.stdin) child.stdin.end(); } catch { /* already closed */ }
    if (process.platform === 'win32' && child.pid) {
      try { spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true, timeout: 5000 }); } catch { /* best effort */ }
    }
    try { child.kill(); } catch { /* already gone */ }
    this.exited = true;
    this.fail(new McpError('MCP_CLOSED', 'the connection was closed'));
  }
}
