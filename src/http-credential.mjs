import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const httpTokenPath = home => path.join(home, 'state', 'http-auth', 'operator.token');

// Generic model-facing file tools must never return or replace the native
// credential. Native provisioning/bootstrap deliberately do not use this gate.
export function assertHttpAuthToolAccess(home, target) {
  const auth = path.dirname(httpTokenPath(home));
  const inside = (root, file) => {
    const rel = path.relative(path.resolve(root), path.resolve(file));
    return rel === '' || (rel !== '..' && !rel.startsWith('..' + path.sep) && !path.isAbsolute(rel));
  };
  const refuse = () => { const error = new Error('PROTECTED_AUTH_STATE'); error.code = error.message; throw error; };
  if (inside(auth, target)) refuse();
  // Resolve existing ancestors as well as existing files, so a junction cannot
  // turn a nominal documents/scratch path into an auth-state read or write.
  const canonical = file => {
    const tail = [];
    let current = path.resolve(file);
    for (;;) {
      try { return path.resolve(fs.realpathSync.native(current), ...tail); }
      catch (error) {
        if (!['ENOENT', 'ENOTDIR'].includes(error.code)) refuse();
        const parent = path.dirname(current);
        if (parent === current) refuse();
        tail.unshift(path.basename(current)); current = parent;
      }
    }
  };
  if (inside(canonical(auth), canonical(target))) refuse();
  // A hard link has no different real path. Compare file identity without
  // reading either file's contents, including aliases with a text extension.
  try {
    const candidate = fs.statSync(target, { bigint: true });
    const token = fs.statSync(httpTokenPath(home), { bigint: true });
    if (candidate.isFile() && candidate.dev === token.dev && candidate.ino === token.ino) refuse();
  } catch (error) {
    if (!['ENOENT', 'ENOTDIR'].includes(error.code)) throw error;
  }
}
function privateDirectory(directory) {
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
  if (fs.lstatSync(directory).isSymbolicLink()) throw new Error('HTTP_AUTH_STORE_UNSAFE');
  if (process.platform === 'win32') {
    const powershell = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    execFileSync(powershell, ['-NoProfile', '-NonInteractive', '-File',
      fileURLToPath(new URL('./ps/protect-http-auth.ps1', import.meta.url)), '-Directory', directory],
    { windowsHide: true, stdio: 'ignore', timeout: 10000 });
  } else fs.chmodSync(directory, 0o700);
}
export function readHttpToken(home) {
  try {
    const file = httpTokenPath(home);
    if (fs.lstatSync(file).isSymbolicLink()) throw new Error();
    const value = fs.readFileSync(file, 'utf8').trim();
    return /^[a-f0-9]{64}$/.test(value) ? value : null;
  } catch { return null; }
}
export function ensureHttpToken(home) {
  const file = httpTokenPath(home);
  try {
    privateDirectory(path.dirname(file));
    if (!fs.existsSync(file)) {
      try { fs.writeFileSync(file, crypto.randomBytes(32).toString('hex'), { flag: 'wx', mode: 0o600 }); }
      catch (e) { if (e.code !== 'EEXIST') throw e; }
    }
    const token = readHttpToken(home);
    if (!token) throw new Error();
    return token;
  } catch {
    // Never include command output, credentials, or private paths in an error.
    throw new Error('HTTP_AUTH_STORE_UNAVAILABLE');
  }
}
