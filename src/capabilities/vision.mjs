import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { homePath } from '../home.mjs';
import { senses, updateSenses } from './state.mjs';
import { organs } from '../engine/admission.mjs';
import { observe } from '../memory.mjs';

const PS = path.join(path.dirname(fileURLToPath(import.meta.url)), 'ps');
export const MODES = ['OFF', 'ON_DEMAND', 'ACTIVE_ASSISTANCE'];

function runPowerShell(script, args, { timeoutMs = 25000 } = {}) {
  return new Promise((resolve) => {
    const child = spawn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script, ...args],
      { windowsHide: true },
    );
    let stdout = '';
    let stderr = '';
    let settled = false;
    const settle = (r) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      clearTimeout(force);
      resolve(r);
    };
    child.stdout.on('data', (d) => (stdout += d));
    child.stderr.on('data', (d) => (stderr += d));
    // Hard timeout: kill, then force-resolve even if 'exit' never fires, so a
    // stuck PowerShell can never hang Cipher.
    const timer = setTimeout(() => {
      try { child.kill(); } catch { /* already gone */ }
    }, timeoutMs);
    const force = setTimeout(() => settle({ code: -1, stdout: stdout.trim(), stderr: stderr.trim() || 'POWERSHELL_TIMEOUT' }), timeoutMs + 3000);
    child.on('exit', (code) => settle({ code, stdout: stdout.trim(), stderr: stderr.trim() }));
    child.on('error', (err) => settle({ code: -1, stdout: stdout.trim(), stderr: String(err?.message || err) }));
  });
}

export function mode() {
  return senses().vision.mode;
}

export function setMode(next) {
  if (!MODES.includes(next)) throw new Error(`vision mode must be one of ${MODES.join(', ')}`);
  updateSenses({ vision: { mode: next } });
  return mode();
}

function scratchPath(prefix) {
  const dir = homePath('scratchpad');
  fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, `${prefix}-${Date.now()}.png`);
}

// Capture the current screen to a transient PNG. Not retained by default:
// captures live in scratchpad and are meant to be inspected then discarded.
export async function capture_screen({ attempts = 2 } = {}) {
  if (mode() === 'OFF') return { ok: false, error: 'VISION_OFF' };
  const out = scratchPath('screen');
  let r;
  for (let i = 0; i < attempts; i++) {
    r = await runPowerShell(path.join(PS, 'capture-screen.ps1'), ['-Out', out], { timeoutMs: 40000 });
    if (r.code === 0 && fs.existsSync(out) && fs.statSync(out).size > 0) break;
  }
  if (r.code !== 0 || !fs.existsSync(out) || fs.statSync(out).size === 0) {
    return { ok: false, error: 'CAPTURE_FAILED', detail: r.stderr };
  }
  const bytes = fs.statSync(out).size;
  const m = r.stdout.match(/(\d+)x(\d+)/);
  const cur = senses().vision;
  updateSenses({ vision: { last_capture_ts: new Date().toISOString(), captures: (cur.captures || 0) + 1 } });
  return {
    ok: true,
    path: out,
    bytes,
    width: m ? Number(m[1]) : null,
    height: m ? Number(m[2]) : null,
    ephemeral: true,
    ts: new Date().toISOString(),
  };
}

export async function foreground_window() {
  const r = await runPowerShell(path.join(PS, 'foreground-window.ps1'), []);
  try {
    return JSON.parse(r.stdout);
  } catch {
    return { title: '', process: '' };
  }
}

export async function capture_window() {
  const cap = await capture_screen();
  if (!cap.ok) return cap;
  const win = await foreground_window();
  return { ...cap, window: win };
}

// The interpret operations need a VL runtime. Until one is admitted they fail
// closed — Cipher never invents what it saw.
function noRuntime() {
  const v = organs().vision;
  return { ok: false, error: v.reason, note: v.note, model: v.model };
}

export async function inspect_image({ path: p, question } = {}) {
  const v = organs().vision;
  if (!v.admitted) return { ...noRuntime(), question: question || null, path: p || null };
  // (unreachable until a VL runtime is wired) — would return a structured observation.
  return { ok: false, error: 'NOT_IMPLEMENTED' };
}

export async function inspect_screen({ question, remember = false } = {}) {
  const cap = await capture_screen();
  if (!cap.ok) return cap;
  const v = organs().vision;
  if (!v.admitted) {
    return { ok: false, error: v.reason, note: v.note, capture: cap, question: question || null };
  }
  return { ok: false, error: 'NOT_IMPLEMENTED', capture: cap };
}

export async function compare_frames() {
  const v = organs().vision;
  if (!v.admitted) return noRuntime();
  return { ok: false, error: 'NOT_IMPLEMENTED' };
}

// Record a screen observation as an OBSERVATION (with confidence), never a fact.
export function remember_observation({ text, confidence = 0.8, evidence = null } = {}) {
  return observe({ text, confidence, source: 'screen observation', tags: ['screen'], evidence, form: 'sensory' });
}
