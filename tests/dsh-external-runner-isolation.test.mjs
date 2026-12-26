// The DSH specialist's credential resolver lives OUTSIDE this repository.
//
// WHAT THIS CONTRACT HOLDS
// ------------------------
// src/server.mjs imports the delegation adapters at boot. When the DSH adapter
// statically imports a module from another checkout, a machine without that
// checkout cannot start the product at all: one optional specialist takes the
// whole daemon down, and an install cannot be reproduced.
//
// THE LAW: an external, optional runner is loaded lazily from the ONE configured
// path and fails CLOSED for its own specialist. The product still boots, the
// delegation graph still resolves every other kind, and the DSH route reports
// that its runner is unavailable instead of claiming a route it cannot run.
//
// The missing runner is simulated with a module-resolution hook, so the test
// holds on a machine where the real runner is present. Every OTHER gate of the
// DSH route (the harness executable, its asar archive, the headless overlay and
// the credential file) is satisfied from a temporary fixture, so the runner is
// the only variable under test.
//
// The HARNESS CONTROL deliberately asserts nothing the fix introduces: it only
// proves the probe can load the real modules and report a payload.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ADAPTER = path.join(REPO, 'src', 'delegation', 'dsh-adapter.mjs');
const SPECIALIST_ADAPTER = path.join(REPO, 'src', 'delegation', 'specialist-adapter.mjs');
const DSH_MODEL = 'DeepSeek-V4.1-Flash';
const KNOWN_STATES = ['PUBLISHED', 'UNPUBLISHED', 'UNKNOWN', 'UNMAPPED'];
const NL = String.fromCharCode(10);

// The REAL DeepSeek Harness runner is operator-machine-local (CIPHER_DSH_HOME,
// default E:/DEEPSEEK HARNESS). Where it is not installed, the runner-present
// route state is NOT_TESTED with the named prerequisite; the missing-runner
// refusal cases below still run from fixtures.
const DSH_RUNNER_PRESENT = (() => {
  const dshHome = process.env.CIPHER_DSH_HOME || 'E:/DEEPSEEK HARNESS';
  return fs.existsSync(path.join(dshHome, 'DeepSeek Harness.exe'))
    && fs.existsSync(path.join(dshHome, 'resources', 'app.asar'));
})();
const NEEDS_DSH_RUNNER = DSH_RUNNER_PRESENT
  ? false
  : 'the real DeepSeek Harness runner is not installed (CIPHER_DSH_HOME, default E:/DEEPSEEK HARNESS); the runner-present route state is NOT_TESTED without it';

const LOADER_SOURCE = [
  'export async function resolve(specifier, context, next) {',
  "  if (String(specifier).includes('dsh-headless-runner')) {",
  "    const err = new Error('Cannot find module ' + specifier);",
  "    err.code = 'ERR_MODULE_NOT_FOUND';",
  '    throw err;',
  '  }',
  '  return next(specifier, context);',
  '}',
  '',
].join(NL);

const REGISTER_SOURCE = [
  "import { register } from 'node:module';",
  'register(process.env.CIPHER_TEST_LOADER_URL);',
  '',
].join(NL);

// Every DSH gate except the runner, satisfied from a fixture.
function dshFixture(dir) {
  const home = path.join(dir, 'dsh-home');
  fs.mkdirSync(path.join(home, 'resources'), { recursive: true });
  fs.writeFileSync(path.join(home, 'DeepSeek Harness.exe'), 'fixture');
  fs.writeFileSync(path.join(home, 'resources', 'app.asar'), 'fixture');
  const overlay = path.join(dir, 'overlay.yml');
  fs.writeFileSync(overlay, 'fixture');
  const credentials = path.join(dir, 'credentials.yaml');
  fs.writeFileSync(credentials, [
    'records: []',
    'refs:',
    '  AMD_TOKEN_PLAN2_API_KEY: dummy-test-value',
    '',
  ].join(NL));
  return { home, overlay, credentials };
}

function probe(simulateMissingRunner) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-dsh-isolation-'));
  const loaderUrl = pathToFileURL(path.join(dir, 'loader.mjs')).href;
  const registerUrl = pathToFileURL(path.join(dir, 'register.mjs')).href;
  fs.writeFileSync(path.join(dir, 'loader.mjs'), LOADER_SOURCE);
  fs.writeFileSync(path.join(dir, 'register.mjs'), REGISTER_SOURCE);
  const fixture = dshFixture(dir);

  const probeSource = [
    'const dsh = await import(' + JSON.stringify(pathToFileURL(ADAPTER).href) + ');',
    'const route = await import(' + JSON.stringify(pathToFileURL(SPECIALIST_ADAPTER).href) + ');',
    'const availability = dsh.routeAvailability(' + JSON.stringify(DSH_MODEL) + ');',
    'const status = dsh.status();',
    'process.stdout.write(JSON.stringify({',
    '  loaded: true,',
    '  runner: typeof dsh.runnerState === "function" ? dsh.runnerState() : null,',
    '  state: availability.state,',
    '  known: availability.known,',
    '  reason: availability.reason || null,',
    '  available: status.available,',
    '  published: status.published_routes,',
    '  dshKind: route.kindFor("ds-41"),',
    '  opencodeKind: route.kindFor("glm-zcode"),',
    '}));',
    '',
  ].join(NL);

  const args = [];
  if (simulateMissingRunner) args.push('--import', registerUrl);
  args.push('--input-type=module', '-e', probeSource);

  const result = spawnSync(process.execPath, args, {
    encoding: 'utf8',
    timeout: 120000,
    env: {
      ...process.env,
      CIPHER_TEST_LOADER_URL: loaderUrl,
      CIPHER_DSH_HOME: fixture.home,
      CIPHER_DSH_OVERLAY: fixture.overlay,
      CIPHER_DSH_CREDENTIALS: fixture.credentials,
    },
  });
  fs.rmSync(dir, { recursive: true, force: true });
  return result;
}

function payloadOf(result) {
  const out = String(result.stdout || '').trim();
  const line = out.split(NL).map((l) => l.trim()).filter((l) => l.startsWith('{')).pop();
  return line ? JSON.parse(line) : null;
}

function stderrOf(result) {
  return String(result.stderr || '').slice(0, 800);
}

test('HARNESS CONTROL the probe loads the real modules and reports a payload', () => {
  const result = probe(false);
  assert.equal(result.status, 0, 'stderr: ' + stderrOf(result));
  const payload = payloadOf(result);
  assert.ok(payload, 'the control probe must report a payload; stdout: ' + String(result.stdout || '').slice(0, 500));
  assert.equal(payload.loaded, true);
  assert.ok(KNOWN_STATES.includes(payload.state), 'unexpected state ' + payload.state);
  assert.equal(payload.dshKind, 'dsh');
  assert.equal(payload.opencodeKind, 'opencode');
});

test('the adapter and the delegation graph still load when the external runner is missing', () => {
  const result = probe(true);
  assert.equal(result.status, 0, 'the product modules must still load; stderr: ' + stderrOf(result));
  const payload = payloadOf(result);
  assert.ok(payload, 'the probe must report a payload; stdout: ' + String(result.stdout || '').slice(0, 500));
  assert.equal(payload.loaded, true);
  assert.equal(payload.dshKind, 'dsh', 'the dsh kind must still be claimed');
  assert.equal(payload.opencodeKind, 'opencode', 'no other kind may be stolen by the missing runner');
});

test('a missing runner fails CLOSED for the DSH route instead of claiming it', () => {
  const result = probe(true);
  const payload = payloadOf(result);
  assert.ok(payload, 'the probe must report a payload; stderr: ' + stderrOf(result));
  assert.ok(payload.runner, 'the adapter must expose runnerState()');
  assert.equal(payload.runner.available, false);
  assert.equal(payload.runner.reason, 'DSH_RUNNER_UNAVAILABLE');
  assert.notEqual(payload.state, 'PUBLISHED', 'a route whose runner is missing must never be published');
  assert.equal(payload.state, 'UNKNOWN');
  assert.equal(payload.known, false);
  assert.equal(payload.reason, 'DSH_RUNNER_UNAVAILABLE');
  assert.equal(payload.available, false);
  assert.equal(payload.published, 0);
});

test('with the runner present the adapter reports its runner as available', { skip: NEEDS_DSH_RUNNER }, () => {
  const result = probe(false);
  const payload = payloadOf(result);
  assert.ok(payload, 'the probe must report a payload; stderr: ' + stderrOf(result));
  assert.ok(payload.runner, 'the adapter must expose runnerState()');
  assert.equal(payload.runner.available, true);
  assert.equal(payload.runner.reason, null);
});

test('the shipped adapter holds no static import from outside this repository', () => {
  const source = fs.readFileSync(ADAPTER, 'utf8');
  const lines = source.split(NL);
  const staticImports = lines.filter((line) => {
    const t = line.trim();
    return t.startsWith('import ') && t.includes(' from ');
  });
  const outside = staticImports.filter((line) => {
    const raw = line.slice(line.lastIndexOf(' from ') + 6).trim();
    const quote = raw[0];
    if (quote !== '"' && quote !== String.fromCharCode(39)) return false;
    const end = raw.indexOf(quote, 1);
    const spec = end > 0 ? raw.slice(1, end) : raw;
    if (spec.startsWith('node:')) return false;
    if (spec.startsWith('.')) return false;
    return true;
  });
  assert.deepEqual(outside, [], 'the adapter must not statically import anything outside this repository: ' + outside.join(' | '));
});
