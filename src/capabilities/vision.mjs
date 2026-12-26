import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { homePath } from '../home.mjs';
import { resolveInScope, SCOPES, refusalCode } from '../containment.mjs';
import { COVERT_VISION_EXE } from '../config.mjs';
import { senses, updateSenses } from './state.mjs';
import { supervisorState } from '../engine/supervisor.mjs';
import { organs } from '../engine/admission.mjs';
import { observe } from '../memory.mjs';

const PS = path.join(path.dirname(fileURLToPath(import.meta.url)), 'ps');
export const MODES = ['OFF', 'ON_DEMAND', 'ACTIVE_ASSISTANCE'];

// Bounded task selection. The organ observes; it does not chat. The question
// picks the narrowest task that answers it, defaulting to plain description.
function taskFor(question = '') {
  const q = String(question).toLowerCase();
  if (/\berror|dialog|popup|alert\b/.test(q)) return 'error-dialog';
  if (/\bapp|ide|editor|state|which (application|program)|open\b/.test(q)) return 'app-state';
  if (/\bdefect|broken|wrong|overlap|clipped|glitch|misalign\b/.test(q)) return 'ui-defect';
  if (/\bread|transcribe|ocr|terminal|text\b/.test(q)) return 'technical-text';
  return 'describe';
}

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
  const dir = homePath('captures');
  fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, `${prefix}-${Date.now()}.png`);
}

// Capture the current screen to a transient PNG. Not retained by default:
// captures live in the captures folder and are meant to be inspected then discarded.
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

// The interpret operations run the R1 vision organ through the engine-owned
// covert-vision CLI. That CLI enforces Resource Admission (artifacts, backend,
// envelope, RAM, measured VRAM, coexistence) BEFORE inference and cannot be
// bypassed, so a refusal here is the real admission decision, not a guess.
// Observation only: this path can never click, type, execute, apply, or
// authorize — those remain Authority's business.

function runVisionCli(args, { timeoutMs = 340_000 } = {}) {
  return new Promise((resolve) => {
    let child;
    try {
      child = spawn(COVERT_VISION_EXE, args, { windowsHide: true });
    } catch (err) {
      return resolve({ ok: false, error: 'VISION_RUNTIME_UNAVAILABLE', detail: String(err?.message || err) });
    }
    let stdout = '';
    let stderr = '';
    let settled = false;
    const settle = (r) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(r);
    };
    const timer = setTimeout(() => {
      try { child.kill(); } catch { /* already gone */ }
      settle({ ok: false, error: 'VISION_TIMEOUT', detail: `no result within ${timeoutMs}ms` });
    }, timeoutMs);
    child.stdout.on('data', (d) => (stdout += d));
    child.stderr.on('data', (d) => (stderr += d));
    child.on('error', (err) => settle({ ok: false, error: 'VISION_RUNTIME_UNAVAILABLE', detail: String(err?.message || err) }));
    child.on('exit', (code) => {
      // The CLI prints exactly one JSON object on stdout.
      const text = stdout.trim();
      let j = null;
      try {
        j = JSON.parse(text.startsWith('{') ? text : text.slice(text.indexOf('{')));
      } catch {
        return settle({ ok: false, error: 'VISION_MALFORMED_OUTPUT', detail: (stderr || text).slice(0, 400), exit: code });
      }
      settle({ exit: code, json: j });
    });
  });
}

// The text brain is the resident heavy organ when the supervisor has it alive.
// The caller who KNOWS the residency reports it; the CLI never guesses it.
function residentHeavyOrgan() {
  try {
    return supervisorState().running === true;
  } catch {
    return false;
  }
}

export async function inspect_image({ path: p, question, max_tokens: maxTokens = 384 } = {}) {
  if (!p) {
    return { ok: false, error: 'IMAGE_UNREADABLE', detail: 'not found: (no path given)', question: question || null };
  }
  // Containment is decided BEFORE the organ is consulted and before the file
  // is probed: an unauthorised path must never reach the vision runtime.
  let abs;
  try {
    abs = resolveInScope(SCOPES.WORKSTATION, p);
  } catch (error) {
    return { ok: false, error: refusalCode(error), question: question || null, path: String(p) };
  }
  const v = organs().vision;
  if (!v.admitted) return { ok: false, error: v.reason, note: v.note, question: question || null, path: abs };
  if (!fs.existsSync(abs)) {
    return { ok: false, error: 'IMAGE_UNREADABLE', detail: `not found: ${abs}`, question: question || null };
  }
  const r = await runVisionCli([
    '--image', abs,
    '--task', taskFor(question),
    '--max-tokens', String(Math.max(16, Math.min(1024, Number(maxTokens) || 384))),
    '--resident-heavy-organ', residentHeavyOrgan() ? 'true' : 'false',
  ]);
  if (!r.json) return { ...r, question: question || null, path: abs };
  if (r.exit === 4 || r.json.error === 'NOT_ADMITTED') {
    return { ok: false, error: 'NOT_ADMITTED', admission: r.json.admission ?? null, question: question || null, path: abs };
  }
  if (r.exit !== 0 || r.json.ok !== true) {
    return { ok: false, error: r.json.error || 'VISION_BACKEND_FAILED', detail: r.json.detail ?? null, question: question || null, path: abs };
  }
  return {
    ok: true,
    observation: r.json.observation,
    admission: r.json.admission ?? null,
    question: question || null,
    path: abs,
  };
}

export async function inspect_screen({ question, remember = false } = {}) {
  const cap = await capture_screen();
  if (!cap.ok) return { ...cap, question: question || null };
  const v = organs().vision;
  if (!v.admitted) {
    return { ok: false, error: v.reason, note: v.note, capture: cap, question: question || null };
  }
  const r = await inspect_image({ path: cap.path, question, max_tokens: 384 });
  if (!r.ok) return { ...r, capture: cap };
  updateSenses({ vision: { last_observation_ts: new Date().toISOString() } });
  if (remember) {
    remember_observation({ text: r.observation.summary, confidence: r.observation.confidence ?? null, evidence: { path: cap.path } });
  }
  return { ...r, capture: cap };
}

export async function compare_frames() {
  const v = organs().vision;
  if (!v.admitted) return { ok: false, error: v.reason, note: v.note };
  return { ok: false, error: 'NOT_IMPLEMENTED' };
}

// Record a screen observation as an OBSERVATION (with confidence), never a fact.
export function remember_observation({ text, confidence = 0.8, evidence = null } = {}) {
  return observe({ text, confidence, source: 'screen observation', tags: ['screen'], evidence, form: 'sensory' });
}
