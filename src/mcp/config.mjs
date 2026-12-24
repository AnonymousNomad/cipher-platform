// MCP SERVERS - the operator's own configuration, read at call time.
//
// File: CIPHER_HOME/mcp.json, shape { "mcpServers": { "<name>": { ... } } }.
//
// A server is a PROGRAM THE OPERATOR CHOSE TO RUN (stdio) or a URL (http /
// sse, refused by name in this build). Cipher never invents a server, never
// starts one because a prompt asked for it, and never reads or stores a
// credential of its own: an `env` entry is a name/value pair the operator
// wrote in his own file and wants handed to the child process, and nothing
// else from the daemon's environment travels with it.

import fs from 'node:fs';
import path from 'node:path';
import { homePath } from '../home.mjs';

export const MCP_CONFIG_SCHEMA = 'cipher-mcp-config/1';
export const MCP_STATE_SCHEMA = 'cipher-mcp-state/1';
export const MAX_CONFIG_BYTES = 262144;
export const SERVER_NAME_RE = /^[A-Za-z0-9_.-]{1,80}$/;
export const TOOL_NAME_RE = /^[A-Za-z0-9_-]{1,80}$/;
export const DEFAULT_TIMEOUT_MS = 30000;
export const MIN_TIMEOUT_MS = 1000;
export const MAX_TIMEOUT_MS = 600000;
export const SUPPORTED_TRANSPORTS = Object.freeze(['stdio']);

const FILE = () => homePath('mcp.json');

function text(value) {
  const s = String(value == null ? '' : value).trim();
  return s ? s : null;
}

function bool(value, fallback) {
  if (value === true || value === false) return value;
  if (typeof value === 'string') {
    const t = value.trim().toLowerCase();
    if (t === 'true' || t === 'on' || t === 'yes' || t === '1') return true;
    if (t === 'false' || t === 'off' || t === 'no' || t === '0') return false;
  }
  return fallback;
}

export function normalizeServer(name, raw) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const args = Array.isArray(src.args) ? src.args.map((a) => String(a)) : [];
  const env = {};
  if (src.env && typeof src.env === 'object' && !Array.isArray(src.env)) {
    for (const [key, value] of Object.entries(src.env)) {
      const k = text(key);
      if (k) env[k] = String(value == null ? '' : value);
    }
  }
  const timeout = Number(src.timeout_ms === undefined ? src.timeout : src.timeout_ms);
  return {
    name: String(name),
    type: text(src.type) || (text(src.url) ? 'http' : 'stdio'),
    command: text(src.command),
    args,
    env,
    url: text(src.url),
    enabled: bool(src.enabled, true),
    timeout_ms: Number.isFinite(timeout) && timeout > 0
      ? Math.min(MAX_TIMEOUT_MS, Math.max(MIN_TIMEOUT_MS, Math.floor(timeout)))
      : DEFAULT_TIMEOUT_MS,
    description: text(src.description),
  };
}

export function normalizeConfig(raw) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const source = src.mcpServers && typeof src.mcpServers === 'object' && !Array.isArray(src.mcpServers)
    ? src.mcpServers
    : (src.servers && typeof src.servers === 'object' && !Array.isArray(src.servers) ? src.servers : {});
  const servers = {};
  for (const [name, value] of Object.entries(source)) {
    // A malformed name is dropped, never repaired into a valid one.
    if (!SERVER_NAME_RE.test(String(name))) continue;
    servers[String(name)] = normalizeServer(String(name), value);
  }
  return { schema: MCP_CONFIG_SCHEMA, servers, error: null };
}

export function readConfig({ file = null } = {}) {
  const target = file || FILE();
  try {
    const stat = fs.statSync(target);
    if (stat.size > MAX_CONFIG_BYTES) return { ...normalizeConfig(null), error: 'MCP_CONFIG_TOO_LARGE' };
    return normalizeConfig(JSON.parse(fs.readFileSync(target, 'utf8')));
  } catch (err) {
    // An absent file is an empty configuration, not a fault.
    const absent = err && err.code === 'ENOENT';
    return { ...normalizeConfig(null), error: absent ? null : 'MCP_CONFIG_UNREADABLE' };
  }
}

// patch: { servers: { "<name>": <server object> | null } } - null removes.
// A refusal returns { ok:false, error, detail } and writes nothing.
export function writeConfig(patch = {}, { file = null } = {}) {
  const target = file || FILE();
  const current = readConfig({ file: target });
  if (current.error) return { ok: false, error: current.error, detail: 'the existing configuration was not read; nothing was written' };
  const next = { schema: MCP_CONFIG_SCHEMA, servers: { ...current.servers } };
  const incoming = patch && patch.servers && typeof patch.servers === 'object' && !Array.isArray(patch.servers) ? patch.servers : {};
  for (const [rawName, value] of Object.entries(incoming)) {
    const name = String(rawName);
    if (!SERVER_NAME_RE.test(name)) return { ok: false, error: 'INVALID_SERVER_NAME', detail: name.slice(0, 80) };
    if (value === null) { delete next.servers[name]; continue; }
    const server = normalizeServer(name, value);
    if (!SUPPORTED_TRANSPORTS.includes(server.type)) return { ok: false, error: 'MCP_TRANSPORT_NOT_SUPPORTED', detail: server.type };
    if (!server.command) return { ok: false, error: 'MCP_COMMAND_REQUIRED', detail: name };
    next.servers[name] = server;
  }
  try {
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, JSON.stringify({ ...next, at: new Date().toISOString() }, null, 2), 'utf8');
  } catch (err) {
    return { ok: false, error: 'MCP_CONFIG_WRITE_FAILED', detail: String(err && err.message ? err.message : err) };
  }
  return { ok: true, config: readConfig({ file: target }) };
}

export function mcpConfigPath() { return FILE(); }
