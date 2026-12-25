// THE TERMINALS (slice 3) - PTY session contracts.
//
// A real ConPTY session (tools/cipher-pty) runs typed input through cmd and
// pwsh; the operator/model ownership wall is absolute; the ring buffer is
// bounded with a monotonic seq; every refusal has a name.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  openSession, listSessions, readSession, writeSession, resizeSession, signalSession, closeSession,
  ptyAvailable, ptyHelperPath, promptProfilePath,
  MAX_SESSIONS, MAX_BUFFER_CHARS, CHUNK_CHARS, READ_MAX_CHARS, SIGNALS, SHELLS,
} from '../src/terminal/pty-sessions.mjs';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// The helper is a built artifact (tools/cipher-pty/bin is not committed). Build
// it on demand when a .NET 10 SDK is present; where it genuinely cannot be
// built, the session tests are SKIPPED with the reason - never passed.
function ensureHelper() {
  if (ptyAvailable()) return true;
  try {
    const r = spawnSync('dotnet', ['build', path.join(REPO_ROOT, 'tools', 'cipher-pty'), '-c', 'Release'], { cwd: REPO_ROOT, encoding: 'utf8', timeout: 180000 });
    if (r.status === 0) return ptyAvailable();
  } catch { /* no dotnet SDK here */ }
  return ptyAvailable();
}
const HELPER_READY = ensureHelper();
const NEEDS_HELPER = HELPER_READY ? false : 'cipher-pty helper unavailable (needs the .NET 10 SDK: dotnet build tools/cipher-pty -c Release)';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(pred, ms = 15000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (pred()) return true;
    await sleep(60);
  }
  return false;
}
const strip = (s) => String(s).replace(/\u001b\[[0-9;?]*[ -/]*[@-~]/g, '').replace(/\u001b\][^\u0007]*\u0007/g, '');

function reader(id, owner) {
  const st = { cursor: 0, raw: '', text: '', alive: true, exit_code: null };
  st.poll = () => {
    const r = readSession(id, { owner, after: st.cursor });
    if (!r.ok) return st;
    st.cursor = r.cursor;
    const added = r.chunks.map((c) => c.text).join('');
    st.raw += added;
    st.text = strip(st.raw);
    st.alive = r.alive;
    st.exit_code = r.exit_code;
    return st;
  };
  return st;
}

async function withSession(opts, fn) {
  const s = openSession(opts);
  assert.equal(s.ok, true, 'openSession: ' + JSON.stringify(s));
  try {
    return await fn(s);
  } finally {
    await closeSession(s.id, { owner: opts.owner });
  }
}

test('the Parrot prompt profile and shell tables ship with the repo', () => {
  assert.equal(ptyHelperPath().endsWith(path.join('tools', 'cipher-pty', 'bin', 'Release', 'net10.0', 'cipher-pty.exe')), true);
  assert.equal(fs.existsSync(promptProfilePath()), true, 'prompt profile exists: ' + promptProfilePath());
  const profile = fs.readFileSync(promptProfilePath(), 'utf8');
  assert.ok(profile.includes('operator@cipher'), 'prompt names the session');
  assert.ok(profile.includes('\u2514\u2500\u2500\u257c'), 'bottom line is the Parrot glyph \u257c, not \u256c');
  assert.equal(profile.includes('\u256c'), false, 'the wrong double glyph is gone');
  assert.deepEqual(Object.keys(SIGNALS), ['ctrl-c', 'ctrl-d', 'ctrl-z']);
  assert.deepEqual([...SHELLS], ['pwsh', 'powershell', 'cmd']);
});

test('a cmd session runs typed input, survives a resize and reports its exit code', { skip: NEEDS_HELPER }, async () => {
  const owner = 'operator';
  await withSession({ owner, shell: 'cmd', cwd: os.tmpdir(), cols: 100, rows: 30 }, async (s) => {
    await sleep(400);
    assert.equal(writeSession(s.id, { owner, data: '' }).error, 'EMPTY_DATA');
    assert.equal(signalSession(s.id, { owner, name: 'ctrl-break' }).error, 'UNKNOWN_SIGNAL');
    assert.equal(writeSession(s.id, { owner, data: 'echo PTY-OK\r\n' }).ok, true);
    const rd = reader(s.id, owner);
    const echoed = await waitFor(() => { rd.poll(); return /echo PTY-OK\s*\r?\n\s*PTY-OK/.test(rd.text); });
    assert.equal(echoed, true, 'echo output arrived: ' + JSON.stringify(rd.text.slice(-200)));
    assert.equal(resizeSession(s.id, { owner, cols: 120, rows: 40 }).ok, true);
    assert.equal(writeSession(s.id, { owner, data: 'echo AFTER-RESIZE\r\n' }).ok, true);
    const resized = await waitFor(() => { rd.poll(); return /echo AFTER-RESIZE\s*\r?\n\s*AFTER-RESIZE/.test(rd.text); });
    assert.equal(resized, true, 'output after resize: ' + JSON.stringify(rd.text.slice(-200)));
    writeSession(s.id, { owner, data: 'exit\r\n' });
    const dead = await waitFor(() => { rd.poll(); return rd.alive === false; }, 8000);
    assert.equal(dead, true, 'helper reported exit');
    assert.equal(rd.exit_code, 0);
    assert.equal(writeSession(s.id, { owner, data: 'echo TOO-LATE\r\n' }).error, 'SESSION_EXITED');
    const final = readSession(s.id, { owner, after: 0 });
    assert.equal(final.ok, true);
    assert.equal(final.alive, false);
    assert.equal(final.exit_code, 0);
  });
});

test('Ctrl+C reaches the running command and the prompt comes back', { skip: NEEDS_HELPER }, async () => {
  const owner = 'operator';
  await withSession({ owner, shell: 'cmd', cwd: os.tmpdir() }, async (s) => {
    const rd = reader(s.id, owner);
    // Evidence, never a clock. The child prints a COMPUTED marker (the echoed
    // command line cannot contain "READY-4"), so once it appears the child is
    // really running and attached to the console. A Ctrl+C sent in the gap
    // between cmd printing its echo and the child attaching is ignored by cmd
    // and lost - that race is what made this test flake under the gate's load.
    writeSession(s.id, { owner, data: 'node -e "console.log([\'READY\', 2+2].join(\'-\')); setInterval(()=>{}, 1000)"\r\n' });
    const running = await waitFor(() => { rd.poll(); return /READY-4\s*\r?\n/.test(rd.text); }, 15000);
    assert.equal(running, true, 'the child process is running: ' + JSON.stringify(rd.text.slice(-200)));
    const sig = signalSession(s.id, { owner, name: 'ctrl-c' });
    assert.equal(sig.ok, true, JSON.stringify(sig));
    // Assert on the WHOLE accumulated text: an offset into a re-stripped string
    // shifts whenever an ANSI sequence split across writes completes on the next.
    const interrupted = await waitFor(() => {
      rd.poll();
      return /\^C\s*\r?\n[A-Za-z]:\\[^\r\n>]*>/.test(rd.text);
    }, 12000);
    assert.equal(interrupted, true, 'Ctrl+C interrupted the child and returned the prompt: ' + JSON.stringify(rd.text.slice(-200)));
    writeSession(s.id, { owner, data: 'echo AFTER-SIGNAL\r\n' });
    const afterSignal = await waitFor(() => {
      rd.poll();
      return /echo AFTER-SIGNAL\s*\r?\n\s*AFTER-SIGNAL/.test(rd.text);
    }, 12000);
    assert.equal(afterSignal, true, 'prompt accepted the next command: ' + JSON.stringify(rd.text.slice(-200)));
    assert.equal(rd.alive, true);
  });
});

test('a pwsh session draws the Parrot prompt in Cipher colours and runs a command', { skip: NEEDS_HELPER }, async () => {
  const owner = 'operator';
  await withSession({ owner, shell: 'pwsh', cwd: os.tmpdir() }, async (s) => {
    const rd = reader(s.id, owner);
    const prompted = await waitFor(() => {
      rd.poll();
      return rd.text.includes('\u250c\u2500[operator@cipher]\u2500[') && rd.text.includes('\u2514\u2500\u2500\u257c $');
    }, 25000);
    assert.equal(prompted, true, 'prompt drawn: ' + JSON.stringify(rd.text.slice(-300)));
    assert.match(rd.raw, /38;2;57;197;230m/, 'blue frame');
    assert.match(rd.raw, /38;2;255;79;184m/, 'pink name');
    assert.match(rd.raw, /38;2;61;255;143m/, 'green dollar');
    assert.equal(rd.text.includes('\u256c'), false, 'no wrong glyph');
    writeSession(s.id, { owner, data: 'echo PWSH-SESSION-OK\r' });
    const ran = await waitFor(() => {
      rd.poll();
      return /echo PWSH-SESSION-OK[^]*?\r?\nPWSH-SESSION-OK\r?\n/.test(rd.text) && (rd.text.match(/\u250c\u2500\[operator@cipher\]/g) || []).length >= 2;
    }, 25000);
    assert.equal(ran, true, 'command ran and prompt returned: ' + JSON.stringify(rd.text.slice(-300)));
    writeSession(s.id, { owner, data: 'exit\r' });
    const dead = await waitFor(() => { rd.poll(); return rd.alive === false; }, 10000);
    assert.equal(dead, true);
    assert.equal(rd.exit_code, 0);
  });
});

test('operator and model sessions never cross: every verb answers SESSION_NOT_FOUND', { skip: NEEDS_HELPER }, async () => {
  const op = openSession({ owner: 'operator', shell: 'cmd', cols: 80, rows: 24 });
  assert.equal(op.ok, true, JSON.stringify(op));
  const md = openSession({ owner: 'model', shell: 'cmd', cols: 80, rows: 24 });
  assert.equal(md.ok, true, JSON.stringify(md));
  try {
    await sleep(350);
    const NF = { ok: false, error: 'SESSION_NOT_FOUND' };
    // model cannot read or drive an operator session
    assert.deepEqual(readSession(op.id, { owner: 'model' }), NF);
    assert.deepEqual(writeSession(op.id, { owner: 'model', data: 'echo HACK\r\n' }), NF);
    assert.deepEqual(resizeSession(op.id, { owner: 'model', cols: 80, rows: 20 }), NF);
    assert.deepEqual(signalSession(op.id, { owner: 'model' }), NF);
    assert.deepEqual(await closeSession(op.id, { owner: 'model' }), NF);
    // operator cannot see or drive a model session
    assert.deepEqual(readSession(md.id, { owner: 'operator' }), NF);
    assert.deepEqual(writeSession(md.id, { owner: 'operator', data: 'echo NOPE\r\n' }), NF);
    assert.deepEqual(await closeSession(md.id, { owner: 'operator' }), NF);
    // lists are filtered by owner
    assert.equal(listSessions('model').some((x) => x.id === op.id), false);
    assert.equal(listSessions('model').some((x) => x.id === md.id), true);
    assert.equal(listSessions('operator').some((x) => x.id === md.id), false);
    assert.equal(listSessions('operator').some((x) => x.id === op.id), true);
    assert.deepEqual(listSessions('intruder'), []);
    // the operator session survived every model attempt
    const live = readSession(op.id, { owner: 'operator' });
    assert.equal(live.ok, true);
    assert.equal(live.alive, true);
  } finally {
    await closeSession(op.id, { owner: 'operator' });
    await closeSession(md.id, { owner: 'model' });
  }
});

test('the ring buffer stays bounded, seq stays monotonic, and reads paginate', { skip: NEEDS_HELPER }, async () => {
  const owner = 'operator';
  const s = openSession({ owner, shell: 'cmd', cwd: os.tmpdir() });
  assert.equal(s.ok, true, JSON.stringify(s));
  try {
    await sleep(400);
    const line = '0123456789'.repeat(10);
    writeSession(s.id, { owner, data: 'for /L %i in (1,1,3000) do @echo ' + line + '\r\n' });
    const capped = await waitFor(() => {
      const l = listSessions(owner).find((x) => x.id === s.id);
      return !!l && l.buffered_chars >= MAX_BUFFER_CHARS - CHUNK_CHARS;
    }, 45000);
    assert.equal(capped, true, 'output reached the cap: ' + JSON.stringify(listSessions(owner).find((x) => x.id === s.id)));
    const listed = listSessions(owner).find((x) => x.id === s.id);
    assert.ok(listed.buffered_chars <= MAX_BUFFER_CHARS, 'buffer never exceeds its cap: ' + listed.buffered_chars);
    const page = readSession(s.id, { owner, after: 0 });
    assert.equal(page.ok, true);
    assert.ok(page.chunks.length > 0, 'at least one chunk');
    assert.ok(page.chunks.every((c, i, a) => typeof c.seq === 'number' && (i === 0 || c.seq > a[i - 1].seq)), 'seq strictly increasing');
    const pageChars = page.chunks.reduce((n, c) => n + c.text.length, 0);
    assert.ok(pageChars <= READ_MAX_CHARS + CHUNK_CHARS, 'default page bounded: ' + pageChars);
    assert.ok(page.cursor === page.chunks[page.chunks.length - 1].seq, 'cursor is the last returned seq');
    const next = readSession(s.id, { owner, after: page.cursor });
    assert.equal(next.ok, true);
    assert.ok(next.chunks.every((c) => c.seq > page.cursor), 'next page continues after the cursor');
    // walk the whole retained ring: it never exceeds the cap by more than one chunk
    let cursor = 0, seen = 0, guard = 0;
    while (guard++ < 500) {
      const r = readSession(s.id, { owner, after: cursor, maxChars: 65536 });
      if (!r.ok || r.chunks.length === 0) break;
      seen += r.chunks.reduce((n, c) => n + c.text.length, 0);
      cursor = r.cursor;
    }
    assert.ok(seen <= MAX_BUFFER_CHARS + CHUNK_CHARS, 'retained buffer bounded: ' + seen);
    assert.ok(cursor > 30, 'many chunks were emitted: ' + cursor);
    // an empty read after the cursor returns nothing and keeps the cursor
    const empty = readSession(s.id, { owner, after: cursor });
    assert.equal(empty.ok, true);
    assert.equal(empty.chunks.length, 0);
    assert.equal(empty.cursor, cursor);
  } finally {
    await closeSession(s.id, { owner });
  }
});

test('the session cap is eight across owners, and exited sessions are reaped', { skip: NEEDS_HELPER }, async () => {
  const opened = [];
  try {
    for (let i = 0; i < MAX_SESSIONS; i++) {
      const owner = i % 2 ? 'model' : 'operator';
      const s = openSession({ owner, shell: 'cmd', cwd: os.tmpdir(), cols: 80, rows: 24 });
      assert.equal(s.ok, true, 'open #' + i + ': ' + JSON.stringify(s));
      opened.push({ id: s.id, owner });
    }
    const over = openSession({ owner: 'operator', shell: 'cmd' });
    assert.equal(over.ok, false);
    assert.equal(over.error, 'TOO_MANY_SESSIONS');
    assert.equal(over.max, MAX_SESSIONS);
    const first = opened.shift();
    await sleep(350);
    writeSession(first.id, { owner: first.owner, data: 'exit\r\n' });
    const dead = await waitFor(() => {
      const r = readSession(first.id, { owner: first.owner });
      return r.ok && r.alive === false;
    }, 8000);
    assert.equal(dead, true, 'first session exited');
    const again = openSession({ owner: 'operator', shell: 'cmd', cwd: os.tmpdir() });
    assert.equal(again.ok, true, 'an exited session was reaped: ' + JSON.stringify(again));
    assert.equal(listSessions(first.owner).some((x) => x.id === first.id), false, 'reaped from the registry');
    opened.push({ id: again.id, owner: 'operator' });
  } finally {
    for (const o of opened) await closeSession(o.id, { owner: o.owner });
  }
});

test('refusals are named, never a silent fallback', () => {
  assert.equal(openSession({ owner: 'root' }).error, 'INVALID_OWNER');
  assert.equal(openSession({ owner: 'operator', shell: 'fish' }).error, 'UNKNOWN_SHELL');
  const missingDir = path.join(os.tmpdir(), 'cipher-no-such-dir-' + Date.now());
  assert.equal(openSession({ owner: 'operator', shell: 'cmd', cwd: missingDir }).error, 'INVALID_CWD');
  const missingProfile = path.join(os.tmpdir(), 'cipher-no-such-profile-' + Date.now() + '.ps1');
  assert.equal(openSession({ owner: 'operator', shell: 'pwsh', profile: missingProfile }).error, 'PROFILE_NOT_FOUND');
  const prev = process.env.CIPHER_PTY_HELPER;
  process.env.CIPHER_PTY_HELPER = path.join(os.tmpdir(), 'cipher-missing-pty-helper-' + Date.now() + '.exe');
  try {
    assert.equal(ptyAvailable(), false);
    const r = openSession({ owner: 'operator', shell: 'cmd' });
    assert.equal(r.ok, false);
    assert.equal(r.error, 'PTY_HELPER_UNAVAILABLE');
  } finally {
    if (prev === undefined) delete process.env.CIPHER_PTY_HELPER;
    else process.env.CIPHER_PTY_HELPER = prev;
  }
  assert.equal(ptyAvailable(), true);
});
