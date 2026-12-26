import fs from 'node:fs';
import path from 'node:path';
import { exec } from '../v0/proc.mjs';
import { execPreflight } from '../v0/storage.mjs';
import { resolveInScope, resolveWithinRoot, SCOPES, refusalCode } from '../../containment.mjs';
import { PRODUCT_CODES } from '../../prerequisites/ids.mjs';

// Godot is a first-class installed development tool, not a file that merely
// exists. These capabilities expose a version probe (class 0) and a bounded,
// headless project run (class 1). Launch is still subject to assignment scope
// and Authority; the tool does not grant either.

const CANDIDATES = [
  process.env.GODOT_EXE,
  'E:/Tools/Godot-4.7.2-stable/Godot_v4.7.2-stable_win64_console.exe',
  'E:/Tools/Godot-4.7.2-stable/Godot_v4.7.2-stable_win64.exe',
  'L:/Godot/Godot_v4.7.2-stable_win64_console.exe',
  'C:/Godot/Godot_v4.7.2-stable_win64_console.exe',
];

export function executable() {
  for (const cand of CANDIDATES.filter(Boolean)) {
    try { if (fs.statSync(cand).isFile()) return cand; } catch { /* not here */ }
  }
  for (const root of ['E:/Tools']) {
    try {
      for (const d of fs.readdirSync(root)) {
        if (!/^Godot/i.test(d)) continue;
        const dir = path.join(root, d);
        try {
          for (const e of fs.readdirSync(dir)) {
            if (/godot.*[.]exe$/i.test(e)) return path.join(dir, e);
          }
        } catch { /* unreadable */ }
      }
    } catch { /* unreadable */ }
  }
  return null;
}

export async function version() {
  const exe = executable();
  if (!exe) return { ok: false, error: PRODUCT_CODES.GODOT_NOT_FOUND, availability: 'UNAVAILABLE' };
  const r = await exec(exe, ['--version'], { timeoutMs: 20000 });
  const text = (r.stdout || '').trim().split(/\r?\n/).filter(Boolean).pop() || null;
  const ok = r.code === 0 && !!text;
  return {
    ok,
    availability: ok ? 'AVAILABLE' : 'VERSION_PROBE_FAILED',
    path: exe,
    version: text,
    code: r.code,
    timed_out: !!r.timedOut,
    error: ok ? null : (r.stderr || 'VERSION_PROBE_FAILED').trim().slice(0, 500),
  };
}

export async function run({ project, cwd, scene = null, quit_after: quitAfter = 120, timeoutMs = 60000 } = {}) {
  const projectPath = project || cwd;
  if (!projectPath) return { ok: false, error: 'PROJECT_REQUIRED' };
  // Containment is decided BEFORE existence AND BEFORE the binary probe: an
  // unauthorised project root must never be stat-ed, read or launched, and a
  // missing Godot binary must never mask the containment decision (D90).
  let root;
  try {
    root = resolveInScope(SCOPES.CIPHER_AND_PROJECTS, projectPath);
  } catch (error) {
    return { ok: false, error: refusalCode(error), project: path.resolve(String(projectPath)) };
  }
  const exe = executable();
  if (!exe) return { ok: false, error: PRODUCT_CODES.GODOT_NOT_FOUND, project: root };
  let st;
  try { st = fs.statSync(root); } catch { return { ok: false, error: 'PROJECT_NOT_FOUND', project: root }; }
  if (!st.isDirectory()) return { ok: false, error: 'PROJECT_NOT_A_DIRECTORY', project: root };
  if (!fs.existsSync(path.join(root, 'project.godot'))) return { ok: false, error: 'NOT_A_GODOT_PROJECT', project: root };
  const storage = await execPreflight(root, 'BUILD_HEAVY');
  if (!storage.allowed) return { ok: false, error: 'STORAGE_RESTRICTED', project: root, storage_preflight: storage, spawned: false };
  const frames = Math.max(1, Math.min(3600, Number(quitAfter) || 120));
  const argv = ['--headless', '--path', root, '--quit-after', String(frames)];
  if (scene) argv.push('--scene', String(scene));
  const started = Date.now();
  const r = await exec(exe, argv, { timeoutMs: Math.max(5000, Math.min(180000, Number(timeoutMs) || 60000)), cwd: root });
  return {
    ok: r.code === 0 && !r.timedOut,
    path: exe,
    project: root,
    scene: scene || null,
    quit_after: frames,
    code: r.code,
    timed_out: !!r.timedOut,
    elapsed_ms: Date.now() - started,
    stdout: String(r.stdout || '').slice(-4000),
    stderr: String(r.stderr || '').slice(-4000),
  };
}

/**
 * Export a shippable build.
 *
 * A project that can be RUN but not BUILT is not shippable. This runs Godot's
 * headless export against a named preset and returns EVIDENCE about the
 * artifact that was produced - its path, its size, its digest - rather than
 * a claim that an export happened.
 *
 * The export templates must already be installed for the project's Godot
 * version, and an Android export additionally needs the SDK, a JDK and a
 * signing keystore. When any of those is missing, Godot says so and the
 * refusal is reported as-is rather than smoothed over.
 */
export async function exportBuild({
  project, cwd, preset, output, mode = 'release', timeoutMs = 20 * 60 * 1000, godot_home = null, approval = false,
} = {}) {
  const projectPath = project || cwd;
  if (!projectPath) return { ok: false, error: 'PROJECT_REQUIRED' };
  if (!preset) return { ok: false, error: 'PRESET_REQUIRED' };
  // Containment is decided BEFORE existence AND BEFORE the binary probe (the
  // run() law, D90): an unauthorised project root is never stat-ed, read or
  // built, and a missing Godot binary never masks the containment decision.
  let root;
  try {
    root = resolveInScope(SCOPES.CIPHER_AND_PROJECTS, projectPath);
  } catch (error) {
    return { ok: false, error: refusalCode(error), project: path.resolve(String(projectPath)) };
  }
  const exe = executable();
  if (!exe) return { ok: false, error: PRODUCT_CODES.GODOT_NOT_FOUND, project: root };
  let st;
  try { st = fs.statSync(root); } catch { return { ok: false, error: 'PROJECT_NOT_FOUND', project: root }; }
  if (!st.isDirectory()) return { ok: false, error: 'PROJECT_IS_NOT_A_DIRECTORY', project: root };
  if (!fs.existsSync(path.join(root, 'project.godot'))) {
    return { ok: false, error: 'NOT_A_GODOT_PROJECT', project: root };
  }
  const presetsFile = path.join(root, 'export_presets.cfg');
  if (!fs.existsSync(presetsFile)) {
    return { ok: false, error: 'NO_EXPORT_PRESETS', project: root, detail: 'the project has no export_presets.cfg' };
  }
  const presetNames = fs.readFileSync(presetsFile, 'utf8')
    .split(/\r?\n/)
    .map((l) => /^\s*name\s*=\s*"(.+)"\s*$/.exec(l))
    .filter(Boolean)
    .map((m) => m[1]);
  if (!presetNames.includes(preset)) {
    return {
      ok: false,
      error: 'PRESET_NOT_FOUND',
      project: root,
      requested: preset,
      available: presetNames,
    };
  }

  // The storage-admission preflight is the shared boundary for every heavy
  // build. On a DEGRADED volume a heavy build needs the operator's explicit
  // approval - and that approval is carried out of band, so a model can never
  // supply it.
  const storage = await execPreflight(root, 'BUILD_HEAVY', { approval: approval === true });
  if (!storage.allowed) {
    return { ok: false, error: 'STORAGE_RESTRICTED', project: root, storage_preflight: storage, spawned: false };
  }

  // The output path is resolved INSIDE the project so an export cannot be
  // aimed at an arbitrary location.
  let outPath;
  try {
    outPath = resolveWithinRoot(root, String(output || `builds/${preset}.apk`));
  } catch (error) {
    return { ok: false, error: refusalCode(error), project: root };
  }
  fs.mkdirSync(path.dirname(outPath), { recursive: true });

  const flag = mode === 'debug' ? '--export-debug' : '--export-release';
  const argv = ['--headless', '--path', root, flag, preset, outPath];
  if (godot_home) argv.push('--editor-pseudolocalization');

  const started = Date.now();
  const r = await exec(exe, argv, {
    timeoutMs: Math.max(30_000, Math.min(30 * 60 * 1000, Number(timeoutMs) || 20 * 60 * 1000)),
    cwd: root,
  });

  let stat = null;
  let sha256 = null;
  try {
    const s = fs.statSync(outPath);
    stat = { bytes: s.size, modified_at: s.mtime.toISOString() };
    const crypto = await import('node:crypto');
    sha256 = crypto.createHash('sha256').update(fs.readFileSync(outPath)).digest('hex');
  } catch { /* the export did not produce the artifact */ }

  const produced = Boolean(stat && stat.bytes > 0);
  const combined = `${r.stdout || ''}\n${r.stderr || ''}`;
  return {
    ok: r.code === 0 && produced && !r.timedOut,
    path: exe,
    project: root,
    preset,
    mode,
    artifact: produced ? outPath : null,
    bytes: stat?.bytes ?? null,
    sha256,
    elapsed_ms: Date.now() - started,
    code: r.code,
    timed_out: !!r.timedOut,
    // The failure reason is what Godot actually said. An export that did not
    // happen is reported as a failure with its cause, never as a success.
    error: produced && r.code === 0 ? null : (combined.trim().slice(-1500) || `export exited with ${r.code}`),
    stdout: String(r.stdout || '').slice(-3000),
    stderr: String(r.stderr || '').slice(-3000),
  };
}

/** The export presets a project actually declares. */
export function listPresets(project) {
  // A refusal is THROWN, never returned as an empty list: an unauthorised
  // project must not look like a project that declares no presets.
  const root = resolveInScope(SCOPES.CIPHER_AND_PROJECTS, project);
  const file = path.join(root, 'export_presets.cfg');
  try {
    const text = fs.readFileSync(file, 'utf8');
    const out = [];
    let current = null;
    for (const line of text.split(/\r?\n/)) {
      const section = /^\s*\[preset\.(\d+)\]\s*$/.exec(line);
      if (section) { current = { index: Number(section[1]), name: null, platform: null, export_path: null }; continue; }
      if (!current) continue;
      const name = /^\s*name\s*=\s*"(.+)"\s*$/.exec(line);
      if (name) { current.name = name[1]; continue; }
      const platform = /^\s*platform\s*=\s*"(.+)"\s*$/.exec(line);
      if (platform) { current.platform = platform[1]; continue; }
      const exportPath = /^\s*export_path\s*=\s*"(.+)"\s*$/.exec(line);
      if (exportPath) {
        current.export_path = exportPath[1];
        out.push(current);
        current = null;
      }
    }
    return out;
  } catch {
    return [];
  }
}
