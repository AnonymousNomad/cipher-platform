// THE THREE DEFECTS THAT BLOCKED THE FULL NAVIGATION PROOF (D158 live run):
// WINDOW_NOT_FOUND after launch, UNKNOWN_KEY: meta, and a click at 0,0 with
// nothing grounding the model. These contracts are written FIRST (red); the
// product is then fixed to green. Real helpers, real windows - the same
// convention as tests/computer-use.test.mjs; the overlay host never spawns
// (CIPHER_COMPUTER_OVERLAY=off) and the test window closes itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';

process.env.CIPHER_COMPUTER_OVERLAY = 'off';
const computer = await import(pathToFileURL('E:/pc-manager/src/capabilities/computer.mjs').href);
const { listCapabilities } = await import(pathToFileURL('E:/pc-manager/src/workstation/index.mjs').href);
const { computerToolFor } = await import(pathToFileURL('E:/pc-manager/src/harness/computer-tools.mjs').href);

test.after(() => { try { computer.endComputerUse(); } catch { /* best effort */ } });

// --- Defect 2: UNKNOWN_KEY: meta ------------------------------------------

test('computer_key refuses an unknown key before any keystroke is sent', async () => {
  const r = await computer.key({ keys: 'banana' });
  assert.equal(r.ok, false);
  assert.equal(r.error, 'UNKNOWN_KEY');
  assert.match(r.detail || '', /known/i);
});

// --- Defect 1: WINDOW_NOT_FOUND -------------------------------------------

test('app_activate without any target is refused with guidance, not WINDOW_NOT_FOUND', async () => {
  const r = await computer.appActivate({});
  assert.equal(r.ok, false);
  assert.equal(r.error, 'ACTIVATE_TARGET_REQUIRED');
  assert.match(r.detail || '', /pid/i);
});

test('app_activate resolves a window by pid and waits for it to appear', async () => {
  const title = 'Cipher CU Defect Test ' + Date.now();
  // MEASURED 2026-12-19 (scripts/cu-window-probe.mjs): a WinForms helper spawned with
  // windowsHide:true NEVER enumerates (IsWindowVisible stays false under CREATE_NO_WINDOW),
  // and a short self-close timer races the 4 s poll after Add-Type startup. Hence:
  // windowsHide:false + a 60 s safety timer; the finally-kill still ends it promptly.
  const script = "Add-Type -AssemblyName System.Windows.Forms; $f = New-Object System.Windows.Forms.Form; $f.Text = '" + title + "'; $f.Show(); $t = New-Object System.Windows.Forms.Timer; $t.Interval = 60000; $t.Add_Tick({ $f.Close(); $t.Stop() }); $t.Start(); [System.Windows.Forms.Application]::Run()";
  const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script], { stdio: 'ignore', windowsHide: false });
  try {
    await new Promise((res) => setTimeout(res, 3000));
    const deadline = Date.now() + 30000;
    let r = null;
    while (Date.now() < deadline) {
      r = await computer.appActivate({ pid: child.pid });
      if (r && r.ok) break;
      await new Promise((res) => setTimeout(res, 1000));
    }
    assert.ok(r && r.ok === true, 'activate by pid must find the window, got: ' + JSON.stringify(r));
    assert.ok(r.hwnd > 0);
  } finally { try { child.kill(); } catch { /* already gone */ } }
});

test('app_activate failure says what it could see, so the model can correct itself', async () => {
  const r = await computer.appActivate({ pid: 999999 });
  assert.equal(r.ok, false);
  assert.equal(r.error, 'WINDOW_NOT_FOUND');
  assert.match(r.detail || '', /titled windows visible/i);
});

// --- Defect 3: ungrounded coordinates -------------------------------------

test('click refuses coordinates outside the virtual screen without clicking', async () => {
  const r = await computer.click({ x: 99999, y: 99999 });
  assert.equal(r.ok, false);
  assert.equal(r.error, 'COORDS_OUT_OF_BOUNDS');
  assert.match(r.detail || '', /virtual screen/i);
});

test('click refuses non-finite coordinates', async () => {
  const r = await computer.click({ x: 'x', y: 5 });
  assert.equal(r.ok, false);
  assert.equal(r.error, 'COORDS_INVALID');
});

test('app_state is offered as a class-0 read with pid and title targeting', () => {
  const names = new Map(listCapabilities().map((c) => [c.name, c.class]));
  assert.equal(names.get('computer_app_state'), 0, 'computer_app_state must be a class 0 read');
  const tool = computerToolFor('computer_app_state');
  assert.ok(tool, 'computer_app_state must be offered to models');
  assert.equal(tool.capability_class, 'observe');
  const props = (tool.arguments && tool.arguments.properties) || {};
  assert.ok(props.pid && props.title, 'the model must see pid and title targeting');
});

test('app_state refuses without a target instead of failing silently', async () => {
  const r = await computer.appState({});
  assert.equal(r.ok, false);
  assert.equal(r.error, 'APP_STATE_TARGET_REQUIRED');
});

test('shapeAppState keeps interactive on-screen controls with rectangles and drops the rest', () => {
  const raw = {
    ok: true, capability: 'uia',
    window: { name: 'Test Window', control_type: 'ControlType.Window', pid: 4242, bounding_rectangle: { x: 100, y: 50, width: 800, height: 600 } },
    elements: [
      { name: 'Test Window', control_type: 'ControlType.Window', depth: 0, offscreen: false, pid: 4242, patterns: [], bounding_rectangle: { x: 100, y: 50, width: 800, height: 600 } },
      { name: 'Search box', control_type: 'ControlType.Edit', depth: 3, offscreen: false, pid: 4242, patterns: ['ValuePattern'], bounding_rectangle: { x: 200, y: 100, width: 400, height: 30 } },
      { name: 'Go', control_type: 'ControlType.Button', depth: 3, offscreen: false, pid: 4242, patterns: ['InvokePattern'], bounding_rectangle: { x: 620, y: 100, width: 60, height: 30 } },
      { name: 'Offscreen thing', control_type: 'ControlType.Button', depth: 4, offscreen: true, pid: 4242, patterns: ['InvokePattern'], bounding_rectangle: { x: 0, y: 0, width: 10, height: 10 } },
      { name: 'Label', control_type: 'ControlType.Text', depth: 4, offscreen: false, pid: 4242, patterns: [], bounding_rectangle: { x: 200, y: 200, width: 100, height: 20 } }
    ],
    count: 5
  };
  const s = computer.shapeAppState(raw);
  assert.equal(s.ok, true);
  assert.equal(s.window.width, 800);
  assert.deepEqual(s.controls.map((c) => c.name), ['Search box', 'Go'], 'interactive, on-screen, non-root controls only');
  const edit = s.controls[0];
  assert.equal(edit.x, 200); assert.equal(edit.y, 100); assert.equal(edit.width, 400); assert.equal(edit.height, 30);
  assert.equal(computer.shapeAppState({ ok: false, error: 'UIA_UNAVAILABLE' }).ok, false);
});

test('app_activate schema documents pid targeting (what app_launch returns)', () => {
  const tool = computerToolFor('computer_app_activate');
  const props = (tool.arguments && tool.arguments.properties) || {};
  assert.ok(props.pid, 'app_activate must accept pid');
});
