import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { homePath } from '../home.mjs';
import { resolveInScope, SCOPES, refusalCode } from '../containment.mjs';

// Structured ADB capability: Cipher's tablet bridge.
// The model never assembles adb command strings — it asks for a named op and
// the workstation performs it. Reads are class 0; installs/uninstalls/push/
// reboot are class 1 (approval required). Inputs are validated, never shelled.

const CANDIDATES = [
  process.env.CIPHER_ADB,
  path.join(process.env.LOCALAPPDATA || '', 'Android', 'Sdk', 'platform-tools', 'adb.exe'),
  path.join(os.homedir(), 'AppData', 'Local', 'Android', 'Sdk', 'platform-tools', 'adb.exe'),
  'adb',
].filter(Boolean);

let resolved = null;

export function adbPath() {
  if (resolved) return resolved;
  for (const c of CANDIDATES) {
    if (c === 'adb') {
      resolved = c;
      return resolved;
    }
    try {
      if (fs.existsSync(c)) {
        resolved = c;
        return resolved;
      }
    } catch {
      /* ignore */
    }
  }
  resolved = 'adb';
  return resolved;
}

function run(args, { timeoutMs = 20000, input = null } = {}) {
  return new Promise((resolve) => {
    const child = execFile(
      adbPath(),
      args,
      { timeout: timeoutMs, windowsHide: true, maxBuffer: 16 * 1024 * 1024, encoding: 'utf8' },
      (err, stdout, stderr) => {
        resolve({
          code: err ? (typeof err.code === 'number' ? err.code : 1) : 0,
          stdout: (stdout || '').trim(),
          stderr: (stderr || '').trim(),
          error: err && err.code === 'ENOENT' ? 'ADB_NOT_FOUND' : null,
        });
      },
    );
    if (input != null && child.stdin) {
      child.stdin.end(input);
    }
  });
}

export function status() {
  const p = adbPath();
  const found = p === 'adb' || fs.existsSync(p);
  return {
    available: found,
    adb: p,
    reason: found ? null : 'ADB_NOT_FOUND',
    note: found ? 'Android platform-tools adb.' : 'Install Android platform-tools or set CIPHER_ADB.',
  };
}

function safeSerial(serial) {
  if (serial && !/^[A-Za-z0-9._:\-]+$/.test(serial)) throw new Error('invalid serial');
  return serial;
}

export async function devices() {
  const r = await run(['devices', '-l'], { timeoutMs: 12000 });
  if (r.error) return { ok: false, error: r.error };
  const lines = r.stdout.split(/\r?\n/).slice(1).filter((l) => l.trim());
  const list = lines.map((line) => {
    const [serial, state, ...rest] = line.split(/\s+/);
    const meta = {};
    for (const kv of rest) {
      const i = kv.indexOf(':');
      if (i > 0) meta[kv.slice(0, i)] = kv.slice(i + 1);
    }
    return { serial, state, model: meta.model || null, product: meta.product || null };
  });
  return { ok: true, count: list.length, online: list.filter((d) => d.state === 'device').length, devices: list };
}

export async function shell({ cmd, serial } = {}) {
  if (!cmd || typeof cmd !== 'string') throw new Error('shell requires cmd');
  const args = serial ? ['-s', safeSerial(serial)] : [];
  const r = await run([...args, 'shell', cmd], { timeoutMs: 20000 });
  return { ok: r.code === 0, output: r.stdout, error: r.code === 0 ? null : r.stderr || 'ADB_SHELL_FAILED' };
}

export async function packageInfo({ package: pkg, serial } = {}) {
  if (!pkg) throw new Error('package required');
  const args = serial ? ['-s', safeSerial(serial)] : [];
  const r = await run([...args, 'shell', 'dumpsys', 'package', pkg], { timeoutMs: 20000 });
  if (r.code !== 0) return { ok: false, error: r.stderr || 'ADB_FAILED' };
  const versionName = (r.stdout.match(/versionName=(\S+)/) || [])[1] || null;
  const versionCode = (r.stdout.match(/versionCode=(\d+)/) || [])[1] || null;
  const installed = /Package \[/.test(r.stdout);
  return { ok: true, package: pkg, installed, versionName, versionCode, raw_bytes: r.stdout.length };
}

export async function installApk({ path: apk, reinstall = false, serial } = {}) {
  if (!apk || !fs.existsSync(apk)) return { ok: false, error: 'APK_NOT_FOUND', apk: apk || null };
  const args = serial ? ['-s', safeSerial(serial)] : [];
  if (reinstall) args.push('-r');
  const r = await run([...args, 'install', apk], { timeoutMs: 120000 });
  return { ok: /Success/i.test(r.stdout), output: r.stdout, error: r.code === 0 ? null : r.stderr || 'INSTALL_FAILED' };
}

export async function uninstall({ package: pkg, serial } = {}) {
  if (!pkg) throw new Error('package required');
  const args = serial ? ['-s', safeSerial(serial)] : [];
  const r = await run([...args, 'uninstall', pkg], { timeoutMs: 60000 });
  return { ok: /Success/i.test(r.stdout), output: r.stdout, error: r.code === 0 ? null : r.stderr || 'UNINSTALL_FAILED' };
}

export async function logcat({ lines = 200, filter, serial } = {}) {
  const n = Math.max(1, Math.min(Number(lines) || 200, 2000));
  const args = serial ? ['-s', safeSerial(serial)] : [];
  const r = await run([...args, 'logcat', '-d', '-t', String(n)], { timeoutMs: 25000 });
  let out = r.stdout;
  if (filter && typeof filter === 'string') {
    const re = new RegExp(filter, 'i');
    out = out.split(/\r?\n/).filter((l) => re.test(l)).join('\n');
  }
  return { ok: r.code === 0, lines: out ? out.split(/\r?\n/).length : 0, output: out, error: r.code === 0 ? null : r.stderr };
}

// Every local path this capability touches is contained by the shared policy.
// With no path given the capture lands in Cipher's OWN captures folder - the system
// temp directory is not an authorised root.
export function resolveLocalPath(local) {
  if (!local) return path.join(homePath('captures'), 'adb-' + Date.now() + '.png');
  return resolveInScope(SCOPES.WORKSTATION, local);
}

export async function screenshot({ local, serial } = {}) {
  let dir;
  try {
    dir = resolveLocalPath(local);
  } catch (error) {
    return { ok: false, error: refusalCode(error), local: local || null };
  }
  fs.mkdirSync(path.dirname(dir), { recursive: true });
  const args = serial ? ['-s', safeSerial(serial)] : [];
  return new Promise((resolve) => {
    const child = execFile(adbPath(), [...args, 'exec-out', 'screencap', '-p'], { timeout: 25000, encoding: 'buffer', maxBuffer: 64 * 1024 * 1024, windowsHide: true }, (err, stdout) => {
      if (err || !stdout || stdout.length === 0) return resolve({ ok: false, error: err?.code === 'ENOENT' ? 'ADB_NOT_FOUND' : 'SCREENCAP_FAILED' });
      try {
        fs.writeFileSync(dir, stdout);
        resolve({ ok: true, path: dir, bytes: stdout.length });
      } catch (e) {
        resolve({ ok: false, error: String(e.message) });
      }
    });
    void child;
  });
}

export async function pull({ remote, local, serial } = {}) {
  if (!remote || !local) throw new Error('pull requires remote and local');
  let target;
  try {
    target = resolveLocalPath(local);
  } catch (error) {
    return { ok: false, error: refusalCode(error), local };
  }
  const args = serial ? ['-s', safeSerial(serial)] : [];
  const r = await run([...args, 'pull', remote, target], { timeoutMs: 120000 });
  return { ok: r.code === 0, output: r.stdout, local: target, error: r.code === 0 ? null : r.stderr || 'PULL_FAILED' };
}

export async function push({ local, remote, serial } = {}) {
  if (!local || !remote) throw new Error('push requires local and remote');
  let source;
  try {
    source = resolveLocalPath(local);
  } catch (error) {
    return { ok: false, error: refusalCode(error), local };
  }
  if (!fs.existsSync(source)) return { ok: false, error: 'LOCAL_NOT_FOUND', local: source };
  const args = serial ? ['-s', safeSerial(serial)] : [];
  const r = await run([...args, 'push', source, remote], { timeoutMs: 120000 });
  return { ok: r.code === 0, output: r.stdout, remote, error: r.code === 0 ? null : r.stderr || 'PUSH_FAILED' };
}

export async function storage({ serial } = {}) {
  const args = serial ? ['-s', safeSerial(serial)] : [];
  const r = await run([...args, 'shell', 'df', '/sdcard'], { timeoutMs: 15000 });
  return { ok: r.code === 0, output: r.stdout, error: r.code === 0 ? null : r.stderr };
}

export async function openActivity({ package: pkg, activity, serial } = {}) {
  if (!pkg) throw new Error('package required');
  const component = activity ? `${pkg}/${activity}` : pkg;
  const args = serial ? ['-s', safeSerial(serial)] : [];
  const r = await run([...args, 'shell', 'am', 'start', '-n', component], { timeoutMs: 15000 });
  return { ok: r.code === 0, output: r.stdout || r.stderr, error: r.code === 0 ? null : r.stderr };
}

export async function reboot({ serial } = {}) {
  const args = serial ? ['-s', safeSerial(serial)] : [];
  const r = await run([...args, 'reboot'], { timeoutMs: 15000 });
  return { ok: r.code === 0, error: r.code === 0 ? null : r.stderr };
}
