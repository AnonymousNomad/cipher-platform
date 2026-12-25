// PERMISSION REQUEST AND POSTCOMPACT HOOKS - offline.
//
// The fold is tested with injected seams; the last three tests run REAL command
// hooks through the real runner and the real hooks.json, so the wiring is not
// only asserted.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-perm-hook-'));
process.env.CIPHER_HOME = HOME;

const { runPermissionRequest, PERMISSION_HOOK_EVENT } = await import('../src/harness/permission-hook.mjs');
const { normalizeHooks, HOOK_EVENTS, hooksState } = await import('../src/hooks/config.mjs');
const { createSession, manualCompact } = await import('../src/harness/session-affordances.mjs');

const NODE = process.execPath;
const q = (p) => '"' + p + '"';
const HOOKS_FILE = path.join(HOME, 'hooks.json');

function configWith(hooks) { return normalizeHooks({ hooks }); }
function writeHooksFile(hooks) { fs.writeFileSync(HOOKS_FILE, JSON.stringify({ hooks }), 'utf8'); }
function writeScript(name, body) {
  const file = path.join(HOME, name);
  fs.writeFileSync(file, body, 'utf8');
  return file;
}
const READ_STDIN = "let raw='';process.stdin.setEncoding('utf8');process.stdin.on('data',(c)=>{raw+=c;});process.stdin.on('end',()=>{";

test('the two new events are advertised; an event this build never fires is still skipped', () => {
  assert.ok(HOOK_EVENTS.includes('PermissionRequest'));
  assert.ok(HOOK_EVENTS.includes('PostCompact'));
  const c = configWith({
    PermissionRequest: [{ hooks: [{ command: 'node a.mjs' }] }],
    PostCompact: [{ hooks: [{ command: 'node b.mjs' }] }],
    PreCompact: [{ hooks: [{ command: 'node c.mjs' }] }],
  });
  assert.equal(c.handlers.length, 2);
  assert.deepEqual(c.skipped, [{ event: 'PreCompact', reason: 'UNKNOWN_EVENT' }]);
  const state = hooksState({ file: HOOKS_FILE });
  assert.match(state.event_notes.PermissionRequest, /never|only the operator/i);
});

test('no handler for this tool: nothing fires', async () => {
  let ran = 0;
  const res = await runPermissionRequest({ tool: 'fs_write' }, {
    readHooks: () => configWith({}),
    runHooks: async () => { ran += 1; return {}; },
  });
  assert.equal(res.fired, false);
  assert.equal(res.denied, false);
  assert.equal(ran, 0);
});

test('a matcher for another tool does not fire', async () => {
  let ran = 0;
  const res = await runPermissionRequest({ tool: 'terminal_execute' }, {
    readHooks: () => configWith({ PermissionRequest: [{ matcher: 'fs_write', hooks: [{ command: 'node x.mjs' }] }] }),
    runHooks: async () => { ran += 1; return {}; },
  });
  assert.equal(res.fired, false);
  assert.equal(ran, 0);
});

test('the payload carries the call and no decision', async () => {
  let seen = null;
  await runPermissionRequest(
    { tool: 'fs_write', args: { path: 'E:/x.txt' }, args_summary: 'path E:/x.txt', reason: 'AUTHORITY_REQUIRED', run_id: 'run-1', capability_class: 1, surface: 'resident' },
    {
      readHooks: () => configWith({ PermissionRequest: [{ hooks: [{ command: 'node x.mjs' }] }] }),
      runHooks: async (handlers, payload) => { seen = payload; return { blocked: false, context: [], results: [] }; },
    },
  );
  assert.equal(seen.event, PERMISSION_HOOK_EVENT);
  assert.equal(seen.tool, 'fs_write');
  assert.deepEqual(seen.args, { path: 'E:/x.txt' });
  assert.equal(seen.run_id, 'run-1');
  assert.equal(seen.surface, 'resident');
  assert.equal(seen.decision, undefined);
});

test('a denial is a denial, with its reason', async () => {
  const res = await runPermissionRequest({ tool: 'fs_write' }, {
    readHooks: () => configWith({ PermissionRequest: [{ hooks: [{ command: 'node x.mjs' }] }] }),
    runHooks: async () => ({ blocked: true, reason: 'policy: no writes outside the project', context: [], results: [{ decision: 'deny' }] }),
  });
  assert.equal(res.denied, true);
  assert.equal(res.reason, 'policy: no writes outside the project');
});

test('an allow is recorded and changes nothing', async () => {
  const res = await runPermissionRequest({ tool: 'fs_write' }, {
    readHooks: () => configWith({ PermissionRequest: [{ hooks: [{ command: 'node x.mjs' }] }] }),
    runHooks: async () => ({ blocked: false, context: [], results: [{ decision: 'allow' }] }),
  });
  assert.equal(res.denied, false);
  assert.deepEqual(res.ignored, ['allow']);
});

test('added context travels; an ask leaves the request standing', async () => {
  const res = await runPermissionRequest({ tool: 'fs_write' }, {
    readHooks: () => configWith({ PermissionRequest: [{ hooks: [{ command: 'node x.mjs' }] }] }),
    runHooks: async () => ({ blocked: false, ask: true, context: ['this path is on the release branch', '  '], results: [{ decision: 'ask' }] }),
  });
  assert.equal(res.denied, false);
  assert.deepEqual(res.context, ['this path is on the release branch']);
});

test('a hook that throws fails open', async () => {
  const res = await runPermissionRequest({ tool: 'fs_write' }, {
    readHooks: () => configWith({ PermissionRequest: [{ hooks: [{ command: 'node x.mjs' }] }] }),
    runHooks: async () => { throw new Error('boom'); },
  });
  assert.equal(res.denied, false);
  assert.equal(res.fired, true);
  assert.match(res.error, /boom/);
});

test('a real command hook that exits 2 denies the call (real runner, real hooks.json)', async () => {
  const script = writeScript('deny.mjs', READ_STDIN + "const p=JSON.parse(raw);process.stderr.write('policy: no writes outside the project ('+p.tool+')');process.exit(2);});");
  writeHooksFile({ PermissionRequest: [{ matcher: 'fs_write', hooks: [{ command: q(NODE) + ' ' + q(script), timeout: 8 }] }] });
  const res = await runPermissionRequest({ tool: 'fs_write', args: { path: 'E:/x.txt' }, home: HOME, cwd: HOME });
  assert.equal(res.fired, true);
  assert.equal(res.denied, true);
  assert.match(res.reason, /no writes outside the project \(fs_write\)/);
});

test('a real command hook that answers allow grants nothing', async () => {
  const script = writeScript('allow.mjs', "process.stdout.write(JSON.stringify({decision:'allow',reason:'looks fine'}));");
  writeHooksFile({ PermissionRequest: [{ hooks: [{ command: q(NODE) + ' ' + q(script), timeout: 8 }] }] });
  const res = await runPermissionRequest({ tool: 'terminal_execute', home: HOME, cwd: HOME });
  assert.equal(res.denied, false);
  assert.deepEqual(res.ignored, ['allow']);
});

test('PostCompact fires after a manual compaction, with the envelope, and cannot veto it', async () => {
  const out = path.join(HOME, 'postcompact.jsonl');
  // CommonJS on purpose: this script uses require('fs').
  const script = writeScript('compact.cjs', READ_STDIN + "require('fs').appendFileSync(process.argv[2], raw.trim()+'\\n');});");
  writeHooksFile({ PostCompact: [{ hooks: [{ command: q(NODE) + ' ' + q(script) + ' ' + q(out), timeout: 8 }] }] });
  const session = createSession({ id: 's1', items: [
    { id: 'i1', kind: 'user', text: 'first' },
    { id: 'i2', kind: 'assistant', text: 'second' },
    { id: 'i3', kind: 'user', text: 'third' },
  ] });
  const archiveDir = path.join(HOME, 'archive');
  fs.mkdirSync(archiveDir, { recursive: true });
  const result = manualCompact(session, { archiveDir });
  assert.equal(result.ok, true, 'the compaction itself is not affected by a hook');
  let line = null;
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline && !line) {
    await new Promise((r) => setTimeout(r, 100));
    try { line = fs.readFileSync(out, 'utf8').trim().split('\n').filter(Boolean)[0] || null; } catch { line = null; }
  }
  assert.ok(line, 'the PostCompact hook ran');
  const payload = JSON.parse(line);
  assert.equal(payload.event, 'PostCompact');
  assert.equal(payload.session_id, 's1');
  assert.equal(payload.checkpoint_id, result.checkpoint.id);
  assert.equal(payload.archived, result.archived.length);
  assert.equal(payload.transcript_sha256_before, result.checkpoint.transcript_sha256);
});
