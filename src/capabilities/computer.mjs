// COMPUTER USE - the model drives the real desktop: windows, mouse, keyboard, screen.
//
// Design mirrors MiniMax Code's computer use: the same verbs (desktop_state,
// display_list, window_list, window_set_frame, app_list, app_launch,
// app_activate, click, drag, scroll, type, key, verify_state, batch) and the
// same visible operator signal: while the computer is in use the screen glows
// and a banner says "Cipher is using your computer" (purplish pink, our colour).
//
// Implementation: PowerShell + Win32 P/Invoke (no binary dependencies), the same
// pattern capabilities/desktop.mjs uses. Every op is registered in the
// workstation registry; mutating ops are class 1 (operator grant required).

import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { homePath } from '../home.mjs';
import { exec } from '../workstation/v0/proc.mjs';
import { createUseSession } from './computer-session.mjs';
import { normalizeKeyCombo } from './computer-keys.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PS = path.join(HERE, 'ps', 'computer-use.ps1');
const OVERLAY_PS = path.join(HERE, 'ps', 'computer-overlay.ps1');
const UIA_PS = path.join(HERE, 'ps', 'desktop-uia.ps1');

const overlaySignal = () => homePath('state', 'computer-use-overlay.signal');
const overlayPid = () => homePath('state', 'computer-use-overlay.pid');
const CURSOR_PS = path.join(HERE, 'ps', 'computer-cursor.ps1');
const cursorState = () => homePath('state', 'computer-use-cursor.state');
// THE IN-USE SESSION. One continuous use of the computer is ONE session, so
// the operator's pink indicator stays up for the whole sequence instead of
// blinking out 2.6 s after each click.
const useSession = () => createUseSession({ dir: homePath('state') });
const cursorPid = () => homePath('state', 'computer-use-cursor.pid');
let cursorSeq = 0;

// THE OPERATOR SIGNAL. Every computer-use call touches the signal file; the
// overlay host shows the purplish-pink glow and the banner for ~2.6 s after the
// last touch and exits by itself after a minute of quiet.
export function signalOverlay() {
  try {
    useSession().begin({ capability: 'computer_use' });
    const sig = overlaySignal();
    fs.mkdirSync(path.dirname(sig), { recursive: true });
    fs.writeFileSync(sig, String(Date.now()), 'utf8');
    if (process.env.CIPHER_COMPUTER_OVERLAY === 'off') return;
    let alive = false;
    try {
      const pid = Number(fs.readFileSync(overlayPid(), 'utf8'));
      if (Number.isFinite(pid) && pid > 0) { process.kill(pid, 0); alive = true; }
    } catch { alive = false; }
    if (!alive) {
      // NOT detached. MEASURED 2026-12-19: with detached:true the PowerShell
      // WinForms overlay host exits 0 immediately (no window, no pidfile);
      // without it the host runs and shows the edge glow for the signal's
      // 2.6 s window (and exits itself after 60 s of quiet).
      const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', OVERLAY_PS, '-Signal', sig, '-PidFile', overlayPid(), '-Session', useSession().file], { stdio: 'ignore', windowsHide: true });
      child.unref();
    }
  } catch { /* the signal is best-effort; it never blocks the action */ }
}

// THE OPERATOR'S CURSOR. MiniMax Code draws its own blue arrow where it acts;
// ours is a NEON PURPLE arrow (the face's violet) with a click ripple and a
// short glide to the target, drawn by a layered click-through window. Every
// pointer action writes the target here; the host follows the latest state
// while fresh (< 2.6 s) and exits after a minute of quiet.
export function signalCursor(x, y, act = 'move') {
  try {
    const nx = Number(x); const ny = Number(y);
    // A pointer action is part of the sequence, so it opens the session too.
    useSession().touch({ capability: 'computer_cursor' });
    if (!Number.isFinite(nx) || !Number.isFinite(ny)) return;
    if (process.env.CIPHER_COMPUTER_OVERLAY === 'off') return;
    cursorSeq += 1;
    const state = cursorState();
    fs.mkdirSync(path.dirname(state), { recursive: true });
    fs.writeFileSync(state, Math.round(nx) + ' ' + Math.round(ny) + ' ' + String(act || 'move') + ' ' + String(cursorSeq) + ' ' + String(Date.now()), 'utf8');
    let alive = false;
    try {
      const pid = Number(fs.readFileSync(cursorPid(), 'utf8'));
      if (Number.isFinite(pid) && pid > 0) { process.kill(pid, 0); alive = true; }
    } catch { alive = false; }
    if (!alive) {
      const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', CURSOR_PS, '-StateFile', state, '-PidFile', cursorPid(), '-Session', useSession().file], { stdio: 'ignore', windowsHide: true });
      child.unref();
    }
  } catch { /* the cursor cue is best-effort; it never blocks the action */ }
}

function b64(obj) { return Buffer.from(JSON.stringify(obj || {}), 'utf8').toString('base64'); }

async function run(op, args = {}, timeoutMs = 30000) {
  const argv = ['powershell.exe', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', PS, '-Op', op, '-ArgsB64', b64(args)];
  const r = await exec(argv[0], argv.slice(1), { timeoutMs });
  const line = String(r.stdout || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean).pop();
  if (!line) return { ok: false, op, error: 'COMPUTER_NO_OUTPUT', detail: (r.stderr || '').slice(-300), exit: r.code };
  try { return JSON.parse(line); } catch { return { ok: false, op, error: 'COMPUTER_PARSE_FAILED', detail: line.slice(0, 200) }; }
}

// END THE SEQUENCE. The operator's indicator is turned off when the run
// that was using the computer is over - not on a timer.
export function endComputerUse() {
  try { useSession().end(); } catch { /* the indicator is best-effort */ }
}

export async function desktopState() {
  signalOverlay();
  const dir = homePath('state', 'computer-use');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'desktop-' + Date.now() + '.png');
  return run('desktop_state', { path: file }, 30000);
}
export async function displayList() { signalOverlay(); return run('display_list', {}); }
export async function windowList() { signalOverlay(); return run('window_list', {}); }
export async function windowSetFrame(a = {}) { signalOverlay(); return run('window_set_frame', a); }
export async function appList() { signalOverlay(); return run('app_list', {}); }
export async function appLaunch(a = {}) { signalOverlay(); return run('app_launch', a); }
export async function appActivate(a = {}) {
  // ACTIVATE_TARGET_REQUIRED with guidance: the D158 live run showed a model
  // calling this with nothing and getting a bare WINDOW_NOT_FOUND it could not
  // act on. pid is what computer_app_launch returns - say so.
  const hasHwnd = Number(a && a.hwnd) > 0;
  const hasPid = Number(a && a.pid) > 0;
  const hasTitle = String((a && a.title) || '').trim().length > 0;
  if (!hasHwnd && !hasPid && !hasTitle) return { ok: false, op: 'app_activate', error: 'ACTIVATE_TARGET_REQUIRED', detail: 'pass pid (computer_app_launch returns it), hwnd, or a window title' };
  signalOverlay(); return run('app_activate', a);
}
export async function click(a = {}) {
  // COORDS_INVALID before anything moves: a model that cannot ground a click
  // must get an error it can act on, never a silent cast failure at the PS layer.
  const cx = Number(a && a.x); const cy = Number(a && a.y);
  if (!Number.isFinite(cx) || !Number.isFinite(cy)) return { ok: false, op: 'click', error: 'COORDS_INVALID', detail: 'x and y must be finite screen coordinates, got ' + JSON.stringify([a && a.x, a && a.y]) };
  signalOverlay(); signalCursor(cx, cy, 'click'); return run('click', { ...a, x: cx, y: cy });
}
export async function drag(a = {}) { signalOverlay(); signalCursor(a.x1, a.y1, 'down'); const r = await run('drag', a); signalCursor(a.x2, a.y2, 'drop'); return r; }
export async function scroll(a = {}) { signalOverlay(); signalCursor(a.x, a.y, 'scroll'); return run('scroll', a); }
export async function type(a = {}) { signalOverlay(); return run('type', a); }
export async function key(a = {}) {
  // The model vocabulary is normalized BEFORE the keystroke (D158: meta died
  // at the Win32 layer). Unknown keys are refused whole, before anything moves.
  const n = normalizeKeyCombo(a && a.keys);
  if (!n.ok) return { ok: false, op: 'key', error: n.error, detail: n.detail };
  signalOverlay(); return run('key', { ...a, keys: n.keys });
}
export async function verifyState(a = {}) { signalOverlay(); return run('verify_state', a); }

// APP STATE - the model's eyes on a window (Phase A.3, MCode's shape, our own
// code). computer_app_state reads the window's structured UIA tree and keeps
// the interactive, on-screen controls WITH their screen rectangles, so a model
// can click the centre of "Address and search bar" instead of guessing pixels
// (D158: the cloud click landed at 0,0 because nothing told it where anything
// was). The UIA helper already existed (desktop-uia.ps1); this shapes it for
// targeting. Contract: tests/computer-use-defects.test.mjs.
const INTERACTIVE_TYPES = new Set(['Button', 'Edit', 'CheckBox', 'RadioButton', 'ComboBox', 'ListItem', 'TabItem', 'Hyperlink', 'Slider', 'ScrollBar', 'MenuItem', 'TreeItem', 'DataItem', 'SplitButton', 'Spinner']);
const ACTION_PATTERNS = ['Invoke', 'Value', 'Toggle', 'SelectionItem', 'ExpandCollapse'];
function isInteractive(e) {
  const ct = String(e.control_type || '').replace(/^ControlType\./, '');
  const patterns = Array.isArray(e.patterns) ? e.patterns : [];
  return INTERACTIVE_TYPES.has(ct) || patterns.some((p) => ACTION_PATTERNS.some((ap) => String(p).includes(ap)));
}
export function shapeAppState(raw, opts = {}) {
  const max = Math.max(1, Number(opts.maxControls) || 60);
  if (!raw || raw.ok !== true) {
    return { ok: false, op: 'app_state', error: (raw && raw.error) || 'APP_STATE_FAILED', detail: (raw && raw.detail) || 'no UIA output' };
  }
  const els = Array.isArray(raw.elements) ? raw.elements : [];
  const controls = [];
  let offscreen = 0;
  for (const e of els) {
    if (!e || Number(e.depth) === 0) continue;
    if (e.offscreen) { offscreen += 1; continue; }
    if (!isInteractive(e)) continue;
    const r = e.bounding_rectangle || null;
    controls.push({
      name: String(e.name || ''),
      control_type: String(e.control_type || '').replace(/^ControlType\./, ''),
      automation_id: String(e.automation_id || ''),
      x: r ? r.x : null, y: r ? r.y : null, width: r ? r.width : null, height: r ? r.height : null,
      patterns: (Array.isArray(e.patterns) ? e.patterns : []).filter((p) => ACTION_PATTERNS.some((ap) => String(p).includes(ap))),
    });
    if (controls.length >= max) break;
  }
  const w = raw.window || {};
  const wr = w.bounding_rectangle || null;
  return {
    ok: true, op: 'app_state', pid: w.pid || null,
    window: { name: String(w.name || ''), control_type: String(w.control_type || '').replace(/^ControlType\./, ''), x: wr ? wr.x : null, y: wr ? wr.y : null, width: wr ? wr.width : null, height: wr ? wr.height : null },
    controls, count: controls.length, skipped_offscreen: offscreen,
    truncated: els.length > controls.length + offscreen,
  };
}
async function uiaRun(args, timeoutMs = 25000) {
  const argv = ['powershell.exe', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', UIA_PS].concat(args);
  const r = await exec(argv[0], argv.slice(1), { timeoutMs });
  const text = String(r.stdout || '').replace(/^\uFEFF/, '').trim();
  if (!text) return { ok: false, error: 'UIA_NO_OUTPUT', detail: String(r.stderr || '').slice(-300) };
  try { return JSON.parse(text); } catch { /* fall through to the line scan */ }
  const line = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).pop();
  try { return JSON.parse(line); } catch { return { ok: false, error: 'UIA_PARSE_FAILED', detail: line.slice(0, 200) }; }
}
export async function appState(a = {}) {
  const pid = Number(a && a.pid) || 0;
  const title = String((a && a.title) || '').trim();
  if (!pid && !title) return { ok: false, op: 'app_state', error: 'APP_STATE_TARGET_REQUIRED', detail: 'pass pid (computer_app_launch / computer_app_list return it) or a window title' };
  signalOverlay();
  const args = ['-Mode', 'inspect', '-Depth', '6'];
  if (pid) args.push('-Pid2', String(pid)); else args.push('-Title', title);
  return shapeAppState(await uiaRun(args));
}
const STEPS = { click, drag, scroll, type, key, app_launch: appLaunch, app_activate: appActivate, window_set_frame: windowSetFrame, desktop_state: desktopState, verify_state: verifyState, app_state: appState };
export async function batch(a = {}) {
  const steps = Array.isArray(a.steps) ? a.steps : [];
  const results = [];
  for (const step of steps) {
    const name = String(step && step.op ? step.op : '');
    const fn = STEPS[name];
    if (!fn) { results.push({ ok: false, op: name, error: 'UNKNOWN_STEP' }); break; }
    const r = await fn(step.args || step);
    results.push(r);
    if (r && r.ok === false) break;
  }
  return { ok: results.every((r) => r.ok === true), op: 'batch', steps: results.length, results };
}
