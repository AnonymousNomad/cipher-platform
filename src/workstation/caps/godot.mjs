import fs from 'node:fs';
import path from 'node:path';
import { exec } from '../v0/proc.mjs';
import { execPreflight } from '../v0/storage.mjs';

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
  if (!exe) return { ok: false, error: 'GODOT_NOT_FOUND', availability: 'UNAVAILABLE' };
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
  const exe = executable();
  if (!exe) return { ok: false, error: 'GODOT_NOT_FOUND' };
  const projectPath = project || cwd;
  if (!projectPath) return { ok: false, error: 'PROJECT_REQUIRED' };
  const root = path.resolve(String(projectPath));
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
