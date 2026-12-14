import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { promisify } from 'node:util';

const exec = promisify(execFile);
export const sha256 = value => createHash('sha256').update(value).digest('hex');
export function browserBundleIdentity(root) {
  const dist = path.resolve(root, 'browser', 'dist');
  const indexBytes = fs.readFileSync(path.join(dist, 'index.html'));
  const sources = [...indexBytes.toString('utf8').matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/g)].map(match => match[1]);
  assert.equal(sources.length, 1, 'typed browser entry must have exactly one script module');
  const source = new URL(sources[0], 'http://covert.local');
  assert.equal(source.origin, 'http://covert.local', 'typed browser module must be same-origin');
  assert.equal(sources[0], source.pathname, 'typed browser module cannot carry credentials, query, or fragment');
  const relative = decodeURIComponent(source.pathname).replace(/^\/+/, '');
  const moduleFile = path.resolve(dist, relative);
  assert.ok(moduleFile.startsWith(dist + path.sep), 'typed browser module must remain inside dist');
  return {
    index_sha256: sha256(indexBytes),
    module_path: relative,
    module_sha256: sha256(fs.readFileSync(moduleFile)),
  };
}
export const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
export const writeJson = (file, value) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n', 'utf8');
};
export const safePath = value => {
  const url = new URL(value);
  return { origin: url.origin, path: url.pathname };
};

export function portListening(port, timeoutMs = 500) {
  return new Promise(resolve => {
    const socket = new net.Socket();
    let settled = false;
    const done = value => { if (!settled) { settled = true; socket.destroy(); resolve(value); } };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => done(true));
    socket.once('timeout', () => done(false));
    socket.once('error', () => done(false));
    socket.connect(port, '127.0.0.1');
  });
}

// A deadline guard that clears its own timer when the guarded work settles. An
// uncleared timer is an open handle: it keeps the process alive long after the work
// finished, which is how an acceptance run can print its verdict and then refuse to
// exit.
function rejectAfter(ms, message) {
  let timer = null;
  const guard = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(message)), ms); });
  guard.clear = () => { if (timer) { clearTimeout(timer); timer = null; } };
  return guard;
}

export async function withDeadline(promise, ms, label) {
  const guard = rejectAfter(ms, 'DEADLINE ' + label);
  try { return await Promise.race([promise, guard]); }
  finally { guard.clear(); }
}

// The Covert child writes stdout and stderr into one append-only log. The stream
// must be ended once the child is gone: an open write stream is an open file handle
// and keeps the acceptance process alive after it has printed its verdict.
export function attachChildLog(child, file) {
  const stream = fs.createWriteStream(file, { flags: 'a' });
  child.stdout.pipe(stream);
  child.stderr.pipe(stream);
  let closing = null;
  return {
    stream,
    close() {
      if (!closing) {
        try { child.stdout.unpipe(stream); child.stderr.unpipe(stream); } catch {}
        closing = new Promise(resolve => stream.end(resolve));
      }
      return closing;
    },
  };
}

export async function waitFor(predicate, label, timeoutMs = 60000) {
  const deadline = Date.now() + timeoutMs;
  let last;
  while (Date.now() < deadline) {
    try {
      // A predicate that never settles (an unbounded page.evaluate, a stalled fetch)
      // must not be able to consume the whole run budget. Bound each attempt by the
      // remaining wait budget so the harness always reaches its report.
      const remaining = Math.max(1, deadline - Date.now());
      const guard = rejectAfter(remaining, 'PREDICATE_DEADLINE ' + label);
      let value;
      try { value = await Promise.race([predicate(), guard]); }
      finally { guard.clear(); }
      if (value) return value; last = value;
    }
    catch (error) { last = String(error?.code || error?.message || error).slice(0, 160); }
    await sleep(250);
  }
  throw new Error(`TIMEOUT ${label}: ${String(last).slice(0, 160)}`);
}

export async function productionListeners() {
  const { stdout } = await exec('netstat.exe', ['-ano', '-p', 'tcp'], { windowsHide: true, maxBuffer: 8 * 1024 * 1024, timeout: 60000 });
  const wanted = new Set([8741, 8788, 4173, 4777, 4778, 4779]);
  return stdout.split(/\r?\n/).filter(line => {
    const match = /^\s*TCP\s+\S+:(\d+)\s+\S+:(\d+)\s+LISTENING\s+(\d+)\s*$/.exec(line);
    return match && wanted.has(Number(match[1]));
  }).map(line => line.trim()).sort();
}

export async function repoSnapshot(root, excludedArtifact = null) {
  const env = { ...process.env, GIT_OPTIONAL_LOCKS: '0' };
  const run = async args => (await exec('git', ['-C', root, ...args], { env, windowsHide: true, maxBuffer: 64 * 1024 * 1024, timeout: 120000 })).stdout;
  const exclusion = excludedArtifact ? [':(exclude)' + excludedArtifact.replaceAll('\\', '/') + '/**'] : [];
  const selector = ['--', '.', ...exclusion];
  const indexFile = path.resolve(root, (await run(['rev-parse', '--git-path', 'index'])).trim());
  const [head, branch, status, staged, unstaged, names, index] = await Promise.all([
    run(['rev-parse', 'HEAD']),
    run(['branch', '--show-current']),
    run(['status', '--porcelain=v1', '-z', '--untracked-files=all', ...selector]),
    run(['diff', '--cached', '--binary', ...selector]),
    run(['diff', '--binary', ...selector]),
    run(['ls-files', '-m', '-o', '--exclude-standard', '-z', ...selector]),
    fs.promises.readFile(indexFile),
  ]);
  const rows = [];
  for (const relative of names.split('\0').filter(Boolean).sort()) {
    const file = path.join(root, relative);
    let data;
    try { data = await fs.promises.readFile(file); }
    catch (error) {
      // `git ls-files -m` also reports tracked files that are deleted in the
      // working tree, and those have no bytes to hash. Record that state
      // explicitly so a before/after comparison still detects a file appearing
      // or disappearing during a run. Any other read failure stays fatal.
      if (error?.code !== 'ENOENT') throw error;
      rows.push({ path_hash: sha256(relative), bytes: 0, sha256: null, missing: true });
      continue;
    }
    rows.push({ path_hash: sha256(relative), bytes: data.length, sha256: sha256(data) });
  }
  return {
    head: head.trim(), branch: branch.trim(), status_sha256: sha256(status),
    staged_diff_sha256: sha256(staged), unstaged_diff_sha256: sha256(unstaged),
    index_sha256: sha256(index), dirty_untracked_file_count: rows.length,
    files_sha256: sha256(JSON.stringify(rows)), files: rows,
  };
}

export function publicRepoSnapshot(snapshot) {
  return { ...snapshot, files: undefined };
}

export function authorityEvents(workspace) {
  const file = path.join(workspace, '.aide', 'cipher-state.jsonl');
  if (!fs.existsSync(file)) return [];
  return fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line));
}

export function classifyAdapterLedger(entries) {
  const allowed = new Set(['POST /api/pairing/offer', 'POST /api/authority/pair', 'GET /api/health', 'GET /api/workspace', 'GET /api/git/status', 'GET /api/lsp/status']);
  const errors = [];
  for (const entry of entries) {
    const operation = `${entry.method} ${entry.path}`;
    if (!allowed.has(operation)) errors.push(`ADAPTER_UNCLASSIFIED ${operation}`);
    if (entry.origin !== entry.facade) errors.push(`ADAPTER_ORIGIN ${operation}`);
  }
  for (const route of ['/api/health', '/api/workspace', '/api/git/status', '/api/lsp/status']) {
    if (!entries.some(entry => entry.method === 'GET' && entry.path === route)) errors.push(`MISSING_READ ${route}`);
  }
  return errors;
}

export function classifyUiLedger(entries, websockets, events, policy, facade, ui) {
  const errors = [];
  const publicOperations = new Set(['GET /api/health', 'GET /api/health/ts', 'GET /api/health/legacy', 'POST /api/pairing/offer', 'POST /api/authority/pair']);
  const consumed = new Map(events.filter(event => event.type === 'authority' && event.decision === 'consumed').map(event => [event.task_id, event]));
  const succeeded = new Map(events.filter(event => event.type === 'authority' && event.decision === 'execution-succeeded').map(event => [event.operation_id, event]));
  for (const event of events) {
    if (event.type === 'authority' && event.decision === 'approve') errors.push('SELF_APPROVAL_RECEIPT');
    if (event.type === 'authority' && event.kind && policy[event.kind] && policy[event.kind] !== 'read') errors.push(`NONREAD_RECEIPT ${event.kind}`);
  }
  for (const entry of entries) {
    if (![facade, ui].includes(entry.origin)) { errors.push(`FOREIGN_ORIGIN ${entry.origin}`); continue; }
    const operation = `${entry.method} ${entry.path}`;
    if (entry.origin === ui && !entry.path.startsWith('/api/')) {
      if (entry.method !== 'GET' && entry.method !== 'HEAD') errors.push(`STATIC_MUTATION ${operation}`);
      continue;
    }
    if (entry.method === 'OPTIONS') continue;
    if (publicOperations.has(operation)) continue;
    const receipt = consumed.get(entry.task_id);
    if (!receipt) { errors.push(`MISSING_CONSUMED_RECEIPT ${operation}`); continue; }
    if (policy[receipt.kind] !== 'read') errors.push(`NONREAD_OPERATION ${receipt.kind}`);
    if (!succeeded.has(receipt.operation_id)) errors.push(`MISSING_SUCCESS_RECEIPT ${operation}`);
  }
  const facadeUrl = new URL(facade);
  const expectedSocketProtocol = facadeUrl.protocol === 'https:' ? 'wss:' : 'ws:';
  for (const socket of websockets) {
    const socketUrl = new URL(socket.origin);
    if (socketUrl.protocol !== expectedSocketProtocol || socketUrl.host !== facadeUrl.host || socket.path !== '/ws') {
      errors.push('UNCLASSIFIED_WEBSOCKET');
    }
  }
  if (!entries.some(entry => entry.method === 'POST' && entry.path === '/api/pairing/offer')) errors.push('UI_AUTOMATIC_OFFER_NOT_OBSERVED');
  if (!entries.some(entry => entry.method === 'POST' && entry.path === '/api/authority/pair')) errors.push('UI_AUTOMATIC_PAIR_NOT_OBSERVED');
  if (!websockets.some(socket => socket.path === '/ws')) errors.push('UI_WEBSOCKET_NOT_OBSERVED');
  return errors;
}

export function negativeControls() {
  const policy = { 'capability.read': 'read', 'capability.write': 'write' };
  const facade = 'http://127.0.0.1:4780';
  const ui = 'http://127.0.0.1:4174';
  const base = [
    { origin: ui, method: 'GET', path: '/' },
    { origin: facade, method: 'POST', path: '/api/pairing/offer' },
    { origin: facade, method: 'POST', path: '/api/authority/pair' },
    { origin: facade, method: 'GET', path: '/api/workspace', task_id: 'phase1-read' },
  ];
  const receipt = { type: 'authority', task_id: 'phase1-read', operation_id: 'op', kind: 'capability.read', decision: 'consumed' };
  const success = { type: 'authority', operation_id: 'op', decision: 'execution-succeeded' };
  assert.deepEqual(classifyUiLedger(base, [{ origin: 'ws://127.0.0.1:4780', path: '/ws' }], [receipt, success], policy, facade, ui), []);
  assert.ok(classifyUiLedger(base, [{ origin: 'ws://127.0.0.1:4780', path: '/ws' }], [], policy, facade, ui).some(error => error.includes('MISSING_CONSUMED')));
  assert.ok(classifyUiLedger(base, [{ origin: 'ws://127.0.0.1:4780', path: '/ws' }], [{ ...receipt, kind: 'capability.write' }, success], policy, facade, ui).some(error => error.includes('NONREAD')));
  assert.ok(classifyUiLedger([...base, { origin: facade, method: 'POST', path: '/api/unknown', task_id: randomUUID() }], [{ origin: 'ws://127.0.0.1:4780', path: '/ws' }], [receipt, success], policy, facade, ui).some(error => error.includes('MISSING_CONSUMED')));
  assert.ok(classifyAdapterLedger([{ origin: facade, facade, method: 'POST', path: '/api/file/write' }]).some(error => error.includes('ADAPTER_UNCLASSIFIED')));
  return ['missing-receipt', 'write-receipt', 'unknown-route', 'adapter-mutation'].map(name => ({ name, verdict: 'REJECTED_AS_REQUIRED' }));
}
