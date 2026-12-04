// The Cipher telemetry probe reads performance counters through ONE long-lived
// typeperf child. Nothing stopped that child when an embedded server closed, so its
// pipes kept the host process alive after its work was done: the defect that made the
// Phase-1 acceptance runner print its verdict and then refuse to exit.
//
// The control runs the probe inside a child process and never calls process.exit:
// if a child handle survives stopTelemetry(), that process stays alive, the parent
// kills the tree and the test fails instead of hanging the suite.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MODULE_URL = new URL('../src/workshop/telemetry.mjs', import.meta.url).href;
const RUNNER = path.join(ROOT, 'scripts', 'verify-covert-phase1-live.mjs');
const TYPEPERF = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'typeperf.exe');
const skip = process.platform !== 'win32' || !fs.existsSync(TYPEPERF) ? 'typeperf is not available on this host' : false;

function runProbeHost() {
  const source = [
    'const { readSignals, stopTelemetry } = await import(' + JSON.stringify(MODULE_URL) + ');',
    'await readSignals({ force: true });',
    'const before = process.getActiveResourcesInfo();',
    'stopTelemetry();',
    'const until = Date.now() + 10000;',
    "let after = process.getActiveResourcesInfo();",
    "while (Date.now() < until && after.includes('ProcessWrap')) {",
    '  await new Promise(resolve => setTimeout(resolve, 100));',
    '  after = process.getActiveResourcesInfo();',
    '}',
    "console.log('PROBE ' + JSON.stringify({ before, after }));",
    '// No explicit exit: a leaked child keeps this process alive and the parent fails the test.'
  ].join('\n');
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['--input-type=module', '-e', source], { cwd: ROOT, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', chunk => { stdout += chunk.toString(); });
    child.stderr.on('data', chunk => { stderr += chunk.toString(); });
    const timer = setTimeout(() => {
      try { execFileSync('taskkill.exe', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true }); } catch { /* already gone */ }
      resolve({ exited: false, code: null, stdout, stderr });
    }, 120000);
    child.on('error', error => { clearTimeout(timer); reject(error); });
    child.on('exit', code => { clearTimeout(timer); resolve({ exited: true, code, stdout, stderr }); });
  });
}

test('stopTelemetry leaves no child process, so a host that used the probe exits on its own', { skip }, async () => {
  const result = await runProbeHost();
  assert.equal(result.exited, true, `the probe host never exited: ${result.stdout}${result.stderr}`);
  assert.equal(result.code, 0, result.stderr);
  const line = result.stdout.split(/\r?\n/).find(row => row.startsWith('PROBE '));
  assert.ok(line, `the probe host printed no evidence: ${result.stdout}${result.stderr}`);
  const evidence = JSON.parse(line.slice('PROBE '.length));
  assert.ok(evidence.before.includes('ProcessWrap'), 'the probe must have started a typeperf child');
  assert.ok(!evidence.after.includes('ProcessWrap'), `a child process survived stopTelemetry: ${evidence.after.join(',')}`);
});

test('the Phase-1 runner stops the telemetry probe in its teardown', () => {
  const source = fs.readFileSync(RUNNER, 'utf8');
  assert.match(source, /import\('\.\.\/src\/workshop\/telemetry\.mjs'\)/);
  assert.match(source, /await stopTelemetryProbe\(\)/);
  assert.match(source, /report\.cleanup\.telemetry_probe_stopped/);
});
