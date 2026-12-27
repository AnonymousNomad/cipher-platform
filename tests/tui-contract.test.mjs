// D006 R1 — THE MACHINE-READABLE CLI CONTRACT, tested.
//
// G1 --help --json: valid JSON, schema_version, command list EQUALS the
//    registered COMMANDS table (the interactive shell's own source).
// G2 rulebook: modes/authority/slash commands derived from the registries;
//    authority class counts must equal the registry itself; every literal API
//    route in the manifest must exist in src/server.mjs (pin to source).
// G3 exit codes: exitForHttp directly, plus REAL CLI probes against a stub
//    daemon: turn delivered -> 0, auth refused -> 4, daemon down -> 3,
//    usage -> 2.
// G4 non-TTY: piped --help carries no ANSI; --help --json parses ANSI-free.

import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MAIN = path.join(HERE, '..', 'src', 'tui', 'main.mjs');

const { buildHelpManifest, buildRulebook, EXIT_CODES, CONTRACT_SCHEMA_VERSION } = await import('../src/tui/contract.mjs');
const { COMMANDS } = await import('../src/tui/commands.mjs');
const { parseArgs, exitForHttp } = await import('../src/tui/main.mjs');
const { listCapabilities } = await import('../src/workstation/index.mjs');

function runCli(args, env = {}) {
  // spawnSync on the real bin path: no shell, no cwd change, no redirection.
  return execFileSync(process.execPath, [MAIN, ...args], { encoding: 'utf8', timeoutMs: 60000, env: { ...process.env, CIPHER_PORT: '59999', ...env } });
}

// A STUB DAEMON for the exit-code probes. SOCKET HYGIENE: every answer sets
// Connection: close (keep-alive sockets would hold node --test open after the
// tests pass), /api/events ends immediately (the client opens the SSE lane),
// and close() is followed by closeAllConnections() so the server always dies.
function stubDaemon(mode) {
  const server = http.createServer((req, res) => {
    const auth = String(req.headers.authorization || '');
    res.setHeader('Connection', 'close');
    if (req.url === '/api/events') { res.writeHead(200, { 'Content-Type': 'text/event-stream' }); res.end(); return; }
    if (mode === 'auth' && req.url === '/api/chat') { res.writeHead(401, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'ACCESS_REQUIRED' })); return; }
    if (req.url === '/api/capabilities') { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ capabilities: [{ name: 'device_state', class: 0, desc: 'probe' }] })); return; }
    if (req.url === '/api/chat' && req.method === 'POST') {
      if (auth === 'Bearer ' + STUB_TOKEN) { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ intent: 'model', state: 'idle', reply: 'ACK from the stub' })); }
      else { res.writeHead(401, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'ACCESS_REQUIRED' })); }
      return;
    }
    res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({}));
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port })));
}
async function stopStub(server) {
  if (!server) return;
  if (typeof server.closeAllConnections === 'function') server.closeAllConnections();
  await new Promise((r) => server.close(r));
}

// readHttpToken only accepts a 64-char lowercase-hex token; anything else
// reads as NO_TOKEN (which is exactly the family-3 path the probes exercise).
const STUB_TOKEN = 'a'.repeat(64);
const WRONG_TOKEN = 'b'.repeat(64);
function stubHome() {
  // The client reads the operator token from CIPHER_HOME/state/http-auth/operator.token.
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-d006-stub-'));
  const dir = path.join(home, 'state', 'http-auth');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'operator.token'), STUB_TOKEN, 'utf8');
  return home;
}

test('G1: --help --json parses, carries schema_version, and equals the registered command table', () => {
  const manifest = JSON.parse(runCli(['--help', '--json']));
  assert.equal(manifest.schema_version, CONTRACT_SCHEMA_VERSION);
  assert.ok(manifest.version && manifest.version.length > 0, 'version present');
  assert.ok(Array.isArray(manifest.commands) && manifest.commands.length === COMMANDS.length,
    'command list length equals COMMANDS (' + manifest.commands.length + ' vs ' + COMMANDS.length + ')');
  for (const c of COMMANDS) {
    const row = manifest.commands.find((r) => r.name === '/' + c.name);
    assert.ok(row, '/' + c.name + ' present in the manifest');
    assert.equal(row.description, c.summary, '/' + c.name + ' description matches the table');
    assert.equal(row.category, c.group || null);
    assert.equal(row.takes_args, Boolean(c.args));
    assert.equal(row.shell_handled, c.shell === true);
  }
  assert.ok(Array.isArray(manifest.flags) && manifest.flags.length >= 10, 'flags documented');
  assert.ok(Array.isArray(manifest.exit_codes) && manifest.exit_codes.length >= 6, 'exit codes documented');
});

test('G1: every documented flag is understood by parseArgs', () => {
  const manifest = buildHelpManifest();
  for (const f of manifest.flags) {
    const raw = f.flag.split(',')[0].split(' ')[0]; // first spelling, no value placeholder
    const primary = raw === '--color' ? '--color=none' : raw;
    const argv = primary === '--print' || primary === '--cmd' ? [primary, 'x'] : [primary];
    const parsed = parseArgs(argv);
    assert.ok(parsed._.length === 0, primary + ' is consumed by parseArgs, got ' + JSON.stringify(parsed._));
  }
});

test('G2: the rulebook derives modes and authority from the registries', () => {
  const book = buildRulebook({ apiBase: 'http://127.0.0.1:8741' });
  assert.equal(book.schema_version, CONTRACT_SCHEMA_VERSION);
  assert.deepEqual(book.modes.map((m) => m.mode), ['talk', 'plan', 'build']);
  const talk = book.modes.find((m) => m.mode === 'talk');
  assert.equal(talk.tools, 'NONE');
  const plan = book.modes.find((m) => m.mode === 'plan');
  assert.equal(plan.tools, 'CLASS_0_ONLY');
  assert.ok(plan.tool_count > 0, 'plan mode sees the class-0 tools');
  const build = book.modes.find((m) => m.mode === 'build');
  assert.equal(build.tools, 'ALL');
  assert.equal(build.tool_count, listCapabilities().length, 'build tool_count equals the live registry');
  const caps = listCapabilities();
  for (const a of book.authority_classes) {
    assert.equal(a.count, caps.filter((c) => Number(c.class) === a.class).length, 'class ' + a.class + ' count derives from the registry');
  }
  assert.deepEqual(book.authority_classes.map((a) => a.name), ['read', 'action', 'destructive']);
  assert.ok(book.tool_call_format.includes('"tool"'), 'tool-call format documented');
  assert.equal(book.capabilities_source.live, false, 'without a fetch the manifest names itself not-live');
  assert.deepEqual(book.slash_commands.map((c) => c.name), buildHelpManifest().commands.map((c) => c.name), 'slash list identical to help manifest');
  assert.deepEqual(book.exit_codes, EXIT_CODES);
});

test('G2: every literal API route in the manifest exists in its source of truth', async () => {
  const { readFileSync } = await import('node:fs');
  const serverSrc = readFileSync(path.join(HERE, '..', 'src', 'server.mjs'), 'utf8');
  const cloudSrc = readFileSync(path.join(HERE, '..', 'src', 'cloud', 'contract.mjs'), 'utf8');
  const book = buildRulebook({});
  assert.ok(book.api_routes.length >= 5, 'the route summary is populated');
  for (const r of book.api_routes) {
    // inline routes live in server.mjs as 'path' && req.method === 'METHOD';
    // declarative routes live in the CLOUD_ROUTES table.
    const inline = new RegExp("'" + r.path.replace(/\//g, '\\/') + "' && req.method === '" + r.method + "'");
    const declared = new RegExp("path: '" + r.path.replace(/\//g, '\\/') + "'");
    const found = inline.test(serverSrc) || declared.test(cloudSrc);
    assert.ok(found, r.method + ' ' + r.path + ' is registered (inline in server.mjs or in CLOUD_ROUTES)');
  }
});

test('G2: the rulebook JSON parse of the real CLI matches the module shape', async () => {
  const { port, server } = await stubDaemon('ok');
  const home = stubHome();
  try {
    // ASYNC SPAWN: a sync exec would freeze this test process's event loop
    // and the stub could never answer (the hang this replaced).
    const out = await new Promise((resolve, reject) => {
      const child = spawn(process.execPath, [MAIN, '--rulebook', '--json'], { env: { ...process.env, CIPHER_PORT: String(port), CIPHER_HOME: home }, windowsHide: true });
      let buf = '';
      child.stdout.on('data', (d) => { buf += d; });
      child.on('close', () => resolve(buf));
      child.on('error', reject);
    });
    const book = JSON.parse(out);
    assert.equal(book.schema_version, CONTRACT_SCHEMA_VERSION);
    assert.equal(book.capabilities_source.live, true, 'the orphan /api/capabilities route was consumed live');
    assert.equal(book.capabilities_source.count, 1);
    assert.deepEqual(book.modes.map((m) => m.mode), ['talk', 'plan', 'build']);
  } finally { await stopStub(server); fs.rmSync(home, { recursive: true, force: true }); }
});

test('G3: exit codes are the documented families', () => {
  assert.deepEqual(EXIT_CODES.map((e) => e.code), [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(EXIT_CODES.map((e) => e.name), ['OK', 'OPERATION_FAILED', 'USAGE_ERROR', 'DAEMON_UNREACHABLE', 'AUTH_FAILURE', 'TURN_REFUSED']);
});

test('G3: exitForHttp maps the families directly', () => {
  assert.equal(exitForHttp(0, 'UNREACHABLE'), 3);
  assert.equal(exitForHttp(0, 'TIMEOUT'), 3);
  assert.equal(exitForHttp(0, 'ABORTED'), 3);
  assert.equal(exitForHttp(null, 'NO_TOKEN'), 3);
  assert.equal(exitForHttp(401, 'HTTP_ERROR'), 4, 'daemon answered 401: auth family');
  assert.equal(exitForHttp(403, null), 4);
  assert.equal(exitForHttp(429, 'HTTP_ERROR'), 5, 'daemon answered 429: refused, not unreachable');
  assert.equal(exitForHttp(500, 'HTTP_ERROR'), 5);
  assert.equal(exitForHttp(503, 'HTTP_ERROR'), 5, 'a 503 the daemon SENT is a refusal, not unreachability');
  assert.equal(exitForHttp(400, null), 5);
});

test('G3: real CLI exits — help 0, usage 2, daemon-down 3, auth 4, turn delivered 0', async () => {
  // Sync probes are safe ONLY where no server in THIS process must answer:
  // a blocking exec would freeze the event loop and the stub could never
  // respond (the hang this split replaces).
  const probeSync = (args, env = {}) => {
    try { execFileSync(process.execPath, [MAIN, ...args], { encoding: 'utf8', timeoutMs: 30000, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, CIPHER_PORT: '59999', ...env } }); return { code: 0 }; }
    catch (e) { return { code: e.status, stderr: String(e.stderr || '') }; }
  };
  assert.equal(probeSync(['--help']).code, 0, 'help exits 0');
  assert.equal(probeSync(['/definitely-not-a-command']).code, 2, 'unknown command exits 2 (USAGE_ERROR)');
  assert.equal(probeSync(['-p', 'ping']).code, 3, 'one-shot with no daemon exits 3 (DAEMON_UNREACHABLE)');
  const probeAsync = (args, env = {}) => new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [MAIN, ...args], { env: { ...process.env, ...env }, windowsHide: true });
    let err = '';
    child.stderr.on('data', (d) => { err += d; });
    child.on('close', (code) => resolve({ code, err }));
    child.on('error', reject);
  });

  const { port, server } = await stubDaemon('ok');
  const home = stubHome();
  try {
    const env = { CIPHER_PORT: String(port), CIPHER_HOME: home };
    assert.equal((await probeAsync(['-p', 'ping'], env)).code, 0, 'one-shot turn delivered against the stub exits 0');
    assert.equal((await probeAsync(['-p', 'ping', '--json'], env)).code, 0, 'one-shot --json delivered exits 0');
    // auth family: overwrite the token so the stub refuses (still a valid hex
    // token, so the client reaches the daemon and gets a real 401).
    fs.writeFileSync(path.join(home, 'state', 'http-auth', 'operator.token'), WRONG_TOKEN, 'utf8');
    const auth = await probeAsync(['-p', 'ping'], env);
    assert.equal(auth.code, 4, 'daemon-answered 401 exits 4 (AUTH_FAILURE), got ' + JSON.stringify(auth) + ' ' + auth.err);
  } finally { await stopStub(server); fs.rmSync(home, { recursive: true, force: true }); }
});

test('G4: piped output is ANSI-clean and --json stays parseable', () => {
  const help = runCli(['--help']);
  assert.doesNotMatch(help, /\x1b\[/, 'piped --help carries no ANSI escapes');
  const manifest = JSON.parse(runCli(['--help', '--json']));
  assert.doesNotMatch(JSON.stringify(manifest), /\x1b\[/, 'the JSON manifest carries no ANSI escapes');
});
