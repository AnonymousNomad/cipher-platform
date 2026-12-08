// Does a contained process reach OUTSIDE the machine?
//
// The test proves the container cannot reach a loopback listener. Egress is
// about the outside, so this probe asks the outside question once and records
// what happened. It is a probe and not a test on purpose: a test that needs the
// internet fails for reasons that have nothing to do with the sandbox.
//
// The control is the same request from outside the container, under a deadline.

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { runInAppContainerAsync } from 'file:///E:/pc-manager/src/sandbox/appcontainer.mjs';

const target = 'https://example.com/';

const contained = await runInAppContainerAsync({ command: 'curl.exe -s -I -m 8 ' + target, timeoutMs: 45000 });

const control = await new Promise((resolve) => {
  const child = spawn('curl.exe', ['-s', '-I', '-m', '8', target], { windowsHide: true });
  let stdout = '';
  let stderr = '';
  child.stdout.on('data', (chunk) => { stdout += String(chunk); });
  child.stderr.on('data', (chunk) => { stderr += String(chunk); });
  const deadline = setTimeout(() => {
    try { child.kill(); } catch { /* already gone */ }
    resolve({ status: null, stdout, stderr, timed_out: true });
  }, 20000);
  child.on('close', (status) => { clearTimeout(deadline); resolve({ status, stdout, stderr, timed_out: false }); });
});

const result = {
  schema: 'cipher-phase08-egress-probe/1',
  at: new Date().toISOString(),
  target,
  contained: {
    ok: contained.ok ?? null,
    exit_code: contained.exit_code ?? null,
    timed_out: contained.timed_out ?? null,
    capability_count: contained.capability_count ?? null,
    stdout: String(contained.stdout || '').slice(0, 200),
    stderr: String(contained.stderr || '').slice(0, 200),
  },
  control: {
    status: control.status,
    timed_out: control.timed_out,
    stdout: String(control.stdout).slice(0, 200),
    stderr: String(control.stderr).slice(0, 200),
  },
};

fs.writeFileSync('E:/cipher-platform/evidence/phase-08-egress-probe.json', JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify(result, null, 2));
