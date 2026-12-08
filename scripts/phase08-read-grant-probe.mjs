// WHY DOES A READ GRANT READ NOTHING?
//
// The test asserts a contained command can read a file in a directory granted
// read+execute. The first run read nothing and wrote nothing. Two candidate
// causes: the grant did not apply, or the container cannot TRAVERSE the
// ancestors of the directory. A full-control grant on the same directory
// separates them: if full control reads the file, traversal works and the read
// grant is the problem; if neither reads it, traversal is the problem.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runInAppContainer } from 'file:///E:/pc-manager/src/sandbox/appcontainer.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-readgrant-'));
const note = path.join(dir, 'note.txt');
fs.writeFileSync(note, 'readable');

const runs = {
  read_grant_type: { readDir: dir, command: 'type "' + note + '" 2>&1' },
  read_grant_dir: { readDir: dir, command: 'dir "' + dir + '" 2>&1' },
  full_grant_type: { workDir: dir, command: 'type "' + note + '" 2>&1' },
  no_grant_type: { command: 'type "' + note + '" 2>&1' },
  chained_read_and_write: { readDir: dir, command: 'type "' + note + '" & echo wrote > "' + path.join(dir, 'written.txt') + '"' },
};

const out = { schema: 'cipher-phase08-read-grant-probe/1', at: new Date().toISOString(), dir, runs: {} };
for (const [name, args] of Object.entries(runs)) {
  const run = runInAppContainer({ ...args, timeoutMs: 30000 });
  out.runs[name] = {
    ok: run.ok ?? null,
    reason: run.reason ?? null,
    grant_failed: run.grant_failed ?? null,
    exit_code: run.exit_code ?? null,
    stdout: String(run.stdout || '').slice(0, 300),
    stderr: run.stderr === null ? null : String(run.stderr || '').slice(0, 300),
    granted_read: run.granted_read ?? null,
    granted_write: run.granted_write ?? null,
    revoked: run.revoked ?? null,
    revoke_failed: run.revoke_failed ?? null,
  };
}

out.written_file_exists = fs.existsSync(path.join(dir, 'written.txt'));
fs.writeFileSync('E:/cipher-platform/evidence/phase-08-read-grant-probe.json', JSON.stringify(out, null, 2) + '\n');
console.log(JSON.stringify(out, null, 1));
