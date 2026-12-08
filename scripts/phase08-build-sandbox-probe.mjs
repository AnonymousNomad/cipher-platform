// WHAT DOES A SANDBOXED BUILD ACTUALLY DO?
//
// build_execute and test_execute now take the same opt-in layer as the terminal
// path. Before any assertion is written, this measures three runs of the same
// command: on the host, in the sandbox with only the repository granted, and in
// the sandbox with the toolchain directory granted as well. A toolchain under the
// user profile may be out of the container's reach, and that has to be a fact
// before it is a test.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { build } from 'file:///E:/pc-manager/src/workstation/v0/build.mjs';

const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-buildprobe-repo-'));
const cargoPath = execFileSync('where.exe', ['cargo'], { encoding: 'utf8' }).split(/\r?\n/).map((l) => l.trim()).find(Boolean);
const toolchain = cargoPath ? path.dirname(cargoPath) : null;

const show = (name, r) => ({
  name,
  layer: r.layer ?? null,
  ok: r.ok ?? null,
  exit_code: r.exit_code ?? null,
  error: r.error ?? null,
  command: r.command ?? null,
  tail: String(r.tail || '').slice(0, 160),
  sandbox: r.sandbox ? { sid: String(r.sandbox.sid).slice(0, 24) + '...', granted_read: r.sandbox.granted_read, granted_write: r.sandbox.granted_write } : null,
  storage: r.storage_preflight ? { allowed: r.storage_preflight.allowed ?? null, verdict: r.storage_preflight.verdict ?? null } : null,
});

const out = {
  schema: 'cipher-phase08-build-sandbox-probe/1',
  at: new Date().toISOString(),
  repo,
  cargo: cargoPath,
  toolchain,
  runs: [],
};

out.runs.push(show('host', await build({ repo, system: 'cargo', args: ['--version'], timeoutMs: 120000 })));
out.runs.push(show('sandbox-repo-only', await build({ repo, system: 'cargo', args: ['--version'], sandbox: { write: repo }, timeoutMs: 120000 })));
if (toolchain) {
  out.runs.push(show('sandbox-repo-and-toolchain', await build({ repo, system: 'cargo', args: ['--version'], sandbox: { read: toolchain, write: repo }, timeoutMs: 120000 })));
}

fs.writeFileSync('E:/cipher-platform/evidence/phase-08-build-sandbox-probe.json', JSON.stringify(out, null, 2) + '\n');
console.log(JSON.stringify(out, null, 1));
