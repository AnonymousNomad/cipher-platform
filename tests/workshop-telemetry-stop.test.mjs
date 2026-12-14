// The Cipher telemetry probe reads performance counters through ONE long-lived
// typeperf child. Nothing stopped that child when an embedded server closed, so its
// pipes kept the host process alive after its work was done: the defect that made the
// Phase-1 acceptance runner print its verdict and then refuse to exit.
//
// Two behavioural controls. Each runs a host inside a child process and never calls
// process.exit: if a child handle survives, that process stays alive, the parent kills
// the tree and the test fails instead of hanging the suite.
//   1. stopTelemetry() must leave no child process.
//   2. An embedded server must stop the probe when it closes, with no help from the caller.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MODULE_URL = new URL('../src/workshop/telemetry.mjs', import.meta.url).href;
const SERVER_URL = new URL('../src/server.mjs', import.meta.url).href;
const ACCESS_URL = new URL('../src/http-access.mjs', import.meta.url).href;
const RUNNER = path.join(ROOT, 'scripts', 'verify-covert-phase1-live.mjs');
const TYPEPERF = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'typeperf.exe');
const skip = process.platform !== 'win32' || !fs.existsSync(TYPEPERF) ? 'typeperf is not available on this host' : false;

function runHost(source) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-telemetry-stop-'));
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['--input-type=module', '-e', source], {
      cwd: ROOT,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, CIPHER_HOME: home, CIPHER_PRODUCTION: '0', CIPHER_HOST: '127.0.0.1' },
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', chunk => { stdout += chunk.toString(); });
    child.stderr.on('data', chunk => { stderr += chunk.toString(); });
    const timer = setTimeout(() => {
      try { execFileSync('taskkill.exe', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true }); } catch { /* already gone */ }
      finish({ exited: false, code: null, stdout, stderr });
    }, 120000);
    function finish(result) {
      clearTimeout(timer);
      try { fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch { /* best effort */ }
      resolve(result);
    }
    child.on('error', error => { clearTimeout(timer); reject(error); });
    child.on('exit', code => finish({ exited: true, code, stdout, stderr }));
  });
}

function evidenceOf(result) {
  const line = result.stdout.split(/\r?\n/).find(row => row.startsWith('PROBE '));
  assert.ok(line, 'the host printed no evidence: ' + result.stdout + result.stderr);
  return JSON.parse(line.slice('PROBE '.length));
}

test('stopTelemetry leaves no child process, so a host that used the probe exits on its own', { skip }, async () => {
  const result = await runHost([
    'const { readSignals, stopTelemetry } = await import(' + JSON.stringify(MODULE_URL) + ');',
    'await readSignals({ force: true });',
    'const before = process.getActiveResourcesInfo();',
    'stopTelemetry();',
    'const until = Date.now() + 10000;',
    "let after = process.getActiveResourcesInfo();",
    "while (Date.now() < until && after.includes('ProcessWrap')) {",
    '  await new Promise(resolve => setTimeout(resolve, 100));',
    "  after = process.getActiveResourcesInfo();",
    '}',
    "console.log('PROBE ' + JSON.stringify({ before, after }));",
    '// No explicit exit: a leaked child keeps this process alive and the parent fails the test.',
  ].join('\n'));
  assert.equal(result.exited, true, 'the probe host never exited: ' + result.stdout + result.stderr);
  assert.equal(result.code, 0, result.stderr);
  const evidence = evidenceOf(result);
  assert.ok(evidence.before.includes('ProcessWrap'), 'the probe must have started a typeperf child');
  assert.ok(!evidence.after.includes('ProcessWrap'), 'a child process survived stopTelemetry: ' + evidence.after.join(','));
});

test('an embedded server stops the probe when it closes, so its host exits with no caller help', { skip }, async () => {
  const result = await runHost([
    'const { HttpAccess } = await import(' + JSON.stringify(ACCESS_URL) + ');',
    'const { createServer } = await import(' + JSON.stringify(SERVER_URL) + ');',
    'const { readSignals } = await import(' + JSON.stringify(MODULE_URL) + ');',
    "const server = createServer({ access: new HttpAccess({ operatorToken: 'a'.repeat(64) }), sameDeviceBootstrap: true });",
    "await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });",
    'await readSignals({ force: true });',
    'const before = process.getActiveResourcesInfo();',
    'server.closeAllConnections?.();',
    'await new Promise(resolve => server.close(resolve));',
    'const until = Date.now() + 10000;',
    "let after = process.getActiveResourcesInfo();",
    "while (Date.now() < until && after.includes('ProcessWrap')) {",
    '  await new Promise(resolve => setTimeout(resolve, 100));',
    "  after = process.getActiveResourcesInfo();",
    '}',
    "console.log('PROBE ' + JSON.stringify({ before, after }));",
    '// No explicit exit and no caller-side stop: closing the server must own the probe.',
  ].join('\n'));
  assert.equal(result.exited, true, 'the embedded server host never exited: ' + result.stdout + result.stderr);
  assert.equal(result.code, 0, result.stderr);
  const evidence = evidenceOf(result);
  assert.ok(evidence.before.includes('ProcessWrap'), 'the probe must have started a typeperf child');
  assert.ok(!evidence.after.includes('ProcessWrap'), 'a child process survived the server close: ' + evidence.after.join(','));
});

test('the Phase-1 runner verifies the probe stop instead of performing it', () => {
  const source = fs.readFileSync(RUNNER, 'utf8');
  assert.match(source, /await verifyTelemetryProbeStopped\(\)/);
  assert.match(source, /report\.cleanup\.telemetry_probe_stopped/);
  assert.doesNotMatch(source, /stopTelemetry\s*\(/);
  assert.doesNotMatch(source, /workshop\/telemetry\.mjs/);
});
