// COMPUTER USE - capability surface + overlay signal.
// The PowerShell/Win32 helpers are exercised for real (display/window list,
// verify_state, screenshot); the overlay host is not spawned in this test
// (CIPHER_COMPUTER_OVERLAY=off) so no window is left behind.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { registerHooks } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const PROC_URL = pathToFileURL(path.join(ROOT, 'src', 'workstation', 'v0', 'proc.mjs')).href;
const REAL_PROC_URL = PROC_URL + '?real=1';

// ISOLATED HOME. The overlay signal and the fake desktop capture land under a
// private mkdtemp home, never in the operator's live home.
process.env.CIPHER_COMPUTER_OVERLAY = 'off';
process.env.CIPHER_HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-computer-use-'));

// STUB ONLY THE DESKTOP CAPTURE. computer.mjs calls exec() from proc.mjs for
// every operation. This hook replaces desktop_state with a deterministic fake
// PNG in the temp home; every other operation still goes to the real
// workstation executor.
const STUB_PROC = `
  import fs from 'node:fs';
  import path from 'node:path';
  import * as real from ${JSON.stringify(REAL_PROC_URL)};
  export const spawnProc = real.spawnProc;
  export const which = real.which;
  export async function exec(file, args = [], opts = {}) {
    const opIndex = args.indexOf('-Op');
    const op = opIndex >= 0 ? args[opIndex + 1] : '';
    if (op !== 'desktop_state') return real.exec(file, args, opts);
    const b64Index = args.indexOf('-ArgsB64');
    const req = b64Index >= 0 ? JSON.parse(Buffer.from(args[b64Index + 1], 'base64').toString('utf8')) : {};
    const out = req.path;
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, Buffer.alloc(1200, 7));
    return {
      code: 0,
      stdout: JSON.stringify({ ok: true, op: 'desktop_state', path: out, width: 1920, height: 1080, bytes: 1200 }),
      stderr: '',
      timedOut: false,
      error: null,
      ms: 1,
    };
  }
`;
registerHooks({
  load(url, context, nextLoad) {
    if (url === PROC_URL) return { format: 'module', shortCircuit: true, source: STUB_PROC };
    return nextLoad(url, context);
  },
});

const computer = await import(pathToFileURL(path.join(ROOT, 'src', 'capabilities', 'computer.mjs')).href);
const { listCapabilities } = await import(pathToFileURL(path.join(ROOT, 'src', 'workstation', 'index.mjs')).href);

test('the registry exposes the computer_* capabilities with read/write classes', () => {
  const names = new Map(listCapabilities().map((c) => [c.name, c.class]));
  for (const n of ['computer_desktop_state', 'computer_display_list', 'computer_window_list', 'computer_app_list', 'computer_verify_state']) {
    assert.equal(names.get(n), 0, n + ' must be a class 0 read');
  }
  for (const n of ['computer_click', 'computer_type', 'computer_key', 'computer_scroll', 'computer_drag', 'computer_window_set_frame', 'computer_app_launch', 'computer_app_activate', 'computer_batch']) {
    assert.equal(names.get(n), 1, n + ' must be a class 1 action');
  }
});

test('display_list and window_list answer truthfully', async () => {
  const d = await computer.displayList();
  assert.equal(d.ok, true);
  assert.ok(Array.isArray(d.screens) && d.screens.length >= 1);
  assert.ok(d.screens[0].width > 0);
  const w = await computer.windowList();
  assert.equal(w.ok, true);
  assert.ok(Array.isArray(w.windows));
});

test('verify_state returns found=false for a title that is not there', async () => {
  const r = await computer.verifyState({ title: 'NEVER_A_WINDOW_TITLE_XYZ_912', timeoutMs: 300 });
  assert.equal(r.ok, true);
  assert.equal(r.found, false);
});

test('desktop_state captures the screen to a png', async () => {
  const r = await computer.desktopState();
  assert.equal(r.ok, true);
  assert.ok(r.width >= 800 && r.height >= 600);
  assert.ok(r.bytes > 1000);
  assert.ok(fs.existsSync(r.path));
});

test('every computer-use call touches the overlay signal, including the read-only ones', async () => {
  // The file's own contract says every computer-use call touches the signal, and
  // the owner's rule is that the pulse shows whenever Cipher uses the computer.
  // The four read-only calls did not signal before 2026-12-23.
  const sig = path.join(process.env.CIPHER_HOME, 'state', 'computer-use-overlay.signal');
  const calls = [
    ['display_list', () => computer.displayList()],
    ['window_list', () => computer.windowList()],
    ['app_list', () => computer.appList()],
    ['verify_state', () => computer.verifyState({ title: 'NEVER_A_WINDOW_TITLE_XYZ_913', timeoutMs: 200 })],
  ];
  for (const [name, call] of calls) {
    const before = fs.existsSync(sig) ? fs.statSync(sig).mtimeMs : 0;
    await call();
    assert.ok(fs.existsSync(sig), name + ' left no overlay signal');
    const after = fs.statSync(sig).mtimeMs;
    assert.ok(after > before, name + ' did not touch the overlay signal');
  }
});
test('signalOverlay writes the overlay signal file', () => {
  computer.signalOverlay();
  const sig = path.join(process.env.CIPHER_HOME, 'state', 'computer-use-overlay.signal');
  assert.ok(fs.existsSync(sig));
  const age = Date.now() - fs.statSync(sig).mtimeMs;
  assert.ok(age < 5000 && age > -5000, 'signal must be fresh (small clock skew allowed)');
});
