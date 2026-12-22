// COMPUTER USE - capability surface + overlay signal.
// The PowerShell/Win32 helpers are exercised for real (display/window list,
// verify_state, screenshot); the overlay host is not spawned in this test
// (CIPHER_COMPUTER_OVERLAY=off) so no window is left behind.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

process.env.CIPHER_COMPUTER_OVERLAY = 'off';
const computer = await import(pathToFileURL('E:/pc-manager/src/capabilities/computer.mjs').href);
const { listCapabilities } = await import(pathToFileURL('E:/pc-manager/src/workstation/index.mjs').href);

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

test('signalOverlay writes the overlay signal file', () => {
  computer.signalOverlay();
  const sig = 'E:/CipherHome/state/computer-use-overlay.signal';
  assert.ok(fs.existsSync(sig));
  const age = Date.now() - fs.statSync(sig).mtimeMs;
  assert.ok(age < 5000 && age > -5000, 'signal must be fresh (small clock skew allowed)');
});
