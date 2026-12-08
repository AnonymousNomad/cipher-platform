// WHAT DOES THE NEW ENVIRONMENT DO?
//
// Two questions, measured rather than asserted:
//   1. can a sandboxed process still see the host's environment? (it must not)
//   2. does a sandboxed build work when its toolchain homes are redirected into
//      a granted directory? (that is the gap the last evidence named)

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execute } from 'file:///E:/pc-manager/src/workstation/v0/terminal.mjs';
import { build } from 'file:///E:/pc-manager/src/workstation/v0/build.mjs';

const marker = 'CIPHER_LEAK_MARKER_' + Date.now();
process.env[marker] = 'HOST-SECRET-VALUE';

const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-envprobe-'));
const out = { schema: 'cipher-phase08-env-probe/1', at: new Date().toISOString(), marker, repo, runs: [] };

const leak = await execute({ env: 'windows', argv: ['cmd.exe', '/c', 'set'], cwd: repo, sandbox: { read: repo }, timeoutMs: 60000 });
out.runs.push({
  name: 'leak-check',
  layer: leak.layer,
  ok: leak.ok,
  code: leak.code,
  sees_host_marker: String(leak.stdout).includes(marker),
  env_line_count: String(leak.stdout).split(/\r?\n/).filter(Boolean).length,
  stdout_head: String(leak.stdout).slice(0, 400),
});

const override = await execute({
  env: 'windows',
  argv: ['cmd.exe', '/c', 'echo %CIPHER_SANDBOX_SET%'],
  cwd: repo,
  sandbox: { read: repo, env: { CIPHER_SANDBOX_SET: 'yes-from-caller' } },
  timeoutMs: 60000,
});
out.runs.push({ name: 'override', layer: override.layer, ok: override.ok, code: override.code, stdout: String(override.stdout).slice(0, 200) });

const cargoHome = path.join(repo, '.cargo');
const rustupHome = path.join(repo, '.rustup');
const b = await build({
  repo,
  system: 'cargo',
  args: ['--version'],
  sandbox: { write: repo, env: { CARGO_HOME: cargoHome, RUSTUP_HOME: rustupHome } },
  timeoutMs: 120000,
});
out.runs.push({
  name: 'sandboxed-cargo-with-redirected-homes',
  layer: b.layer,
  ok: b.ok,
  exit_code: b.exit_code,
  error: b.error,
  tail: String(b.tail).slice(0, 300),
  granted_write: b.sandbox ? b.sandbox.granted_write : null,
});

fs.writeFileSync('E:/cipher-platform/evidence/phase-08-env-probe.json', JSON.stringify(out, null, 2) + '\n');
console.log(JSON.stringify(out, null, 1));
