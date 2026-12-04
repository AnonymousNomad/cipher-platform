import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { attachChildLog, authorityEvents, browserBundleIdentity, classifyAdapterLedger, classifyUiLedger, negativeControls, portListening, productionListeners, publicRepoSnapshot, repoSnapshot, safePath, sleep, waitFor, withDeadline, writeJson } from './covert-phase1-acceptance-lib.mjs';
import { captureCovert, captureSurface, captureWork, launchBrowser } from './covert-phase1-browser.mjs';
import { OPERATION_POLICY } from 'file:///E:/covert-nightshift-integration/common/security/operation-policy.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const COVERT = 'E:/covert-nightshift-integration';
const stamp = new Date().toISOString().replaceAll(':', '-').replaceAll('.', '-');
const scratch = `L:/CipherScratch/covert-phase1-${stamp}-${process.pid}`;
const workspace = path.join(scratch, 'workspace');
const home = path.join(scratch, 'home');
const artifacts = path.join(ROOT, 'artifacts', `covert-phase1-${stamp}`);
const excluded = `artifacts/covert-phase1-${stamp}`;
const facade = 'http://127.0.0.1:4780';
const ui = 'http://127.0.0.1:4174';
const cipher = 'http://127.0.0.1:8799';
const ports = [4174, 4780, 4781, 4782, 4898, 8799];
const report = { schema: 'cipher.covert.phase1.acceptance/1', started_at: new Date().toISOString(), lease_id: process.env.COVERT_PHASE1_LEASE_ID || null, errors: [], captures: {}, cleanup: {} };
const adapterLedger = [];
const uiLedger = [];
const websockets = [];
const cipherRequests = [];
const observations = [];
let covertChild = null;
let covertLog = null;
let cipherServer = null;
let browserRun = null;
let before = null;
let after = null;
const originalFetch = globalThis.fetch;
const git = args => execFileSync('git', ['-C', workspace, ...args], { env: { ...process.env, GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' }, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, timeout: 120000 }).toString().trim();

async function stopBrowser() { if (browserRun) { await browserRun.close(); browserRun = null; } }
// Every network wait in this harness gets an explicit deadline. An unbounded await
// is a measurement defect: it can consume the whole run budget and destroy the
// report it was supposed to produce.
const deadline = withDeadline;
async function stopCovert() {
  if (!covertChild) return;
  const child = covertChild;
  covertChild = null;
  if (child.exitCode === null && !child.signalCode) child.kill();
  for (let i = 0; i < 60 && child.exitCode === null && !child.signalCode; i++) await sleep(250);
  if (child.exitCode === null && !child.signalCode && child.pid) {
    try { execFileSync('taskkill.exe', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true }); } catch {}
  }
  for (const port of [4174, 4780, 4781, 4782]) await waitFor(async () => !(await portListening(port)), `Covert port ${port} closed`, 30000);
}
async function stopCovertLog() {
  if (!covertLog) return;
  const log = covertLog;
  covertLog = null;
  await log.close();
}
async function stopCipher() {
  if (!cipherServer) return;
  const server = cipherServer;
  cipherServer = null;
  server.closeAllConnections?.();
  await new Promise(resolve => server.close(resolve));
  await waitFor(async () => !(await portListening(8799)), 'Cipher port closed', 30000);
}
// The in-process Cipher server reads its performance counters through ONE long-lived
// typeperf child. Nothing stops that child when the HTTP server closes, so its stdout
// and stderr pipes keep this process alive after the report is written. Stop the probe
// and prove the child handle is gone instead of asserting it.
async function stopTelemetryProbe() {
  const { stopTelemetry } = await import('../src/workshop/telemetry.mjs');
  stopTelemetry();
  const until = Date.now() + 10000;
  while (Date.now() < until) {
    const resources = typeof process.getActiveResourcesInfo === 'function' ? process.getActiveResourcesInfo() : [];
    if (!resources.includes('ProcessWrap')) { report.cleanup.telemetry_probe_stopped = true; return; }
    await sleep(100);
  }
  report.cleanup.telemetry_probe_stopped = false;
}
async function startBrowser() {
  await stopBrowser();
  browserRun = await launchBrowser({ facade, ui, cipher, uiLedger, websockets, cipherRequests, observations });
}

try {
  assert.equal(fs.existsSync(scratch), false, 'fresh scratch required');
  assert.ok(fs.existsSync(path.join(COVERT, 'browser/dist/index.html')));
  report.covert_browser_bundle = browserBundleIdentity(COVERT);
  for (const port of ports) assert.equal(await portListening(port), false, `port ${port} busy`);
  fs.mkdirSync(workspace, { recursive: true });
  fs.mkdirSync(home, { recursive: true });
  fs.mkdirSync(artifacts, { recursive: true });
  fs.writeFileSync(path.join(workspace, 'alpha.txt'), 'phase1 fixture\n');
  fs.mkdirSync(path.join(workspace, 'notes'));
  git(['init', '-b', 'fixture']);
  git(['config', 'user.name', 'Phase1 Fixture']);
  git(['config', 'user.email', 'phase1@fixture.invalid']);
  git(['add', '--', 'alpha.txt']);
  git(['commit', '-m', 'phase1 fixture']);
  const fixtureOid = git(['rev-parse', 'HEAD']);
  before = {
    cipher: await repoSnapshot(ROOT, excluded), covert: await repoSnapshot(COVERT),
    production: await productionListeners(),
  };
  report.negative_controls = negativeControls();
  report.fixture = { branch: 'fixture', oid: fixtureOid, visible_entry_count: 3, covert_generated_entries: ['plugins'] };
  report.before = { cipher: publicRepoSnapshot(before.cipher), covert: publicRepoSnapshot(before.covert), production: before.production };

  const env = {
    ...process.env,
    AIDE_WORKSPACE: workspace, AIDE_UI_PORT: '4174', AIDE_FACADE_PORT: '4780', AIDE_ARCH_PORT: '4781', AIDE_LEGACY_PORT: '4782', AIDE_DAEMON_PORT: '4782',
    AIDE_ALLOWED_ORIGINS: `${ui},${facade}`, AIDE_CLOSED_LOOP: 'false', AIDE_SELFIMPROVE_ROOT: path.join(scratch, 'selfimprove'), AIDE_MODEL_DIR: path.join(scratch, 'models'), AIDE_START_TIMEOUT_MS: '30000',
    CIPHER_HOME: home, CIPHER_MISSION_ROOT: path.join(scratch, 'missions'), CIPHER_HOST: '127.0.0.1', CIPHER_PORT: '8799', CIPHER_PRODUCTION: '0', CIPHER_SAME_DEVICE_BOOTSTRAP: '1', CIPHER_SILENT_ORIGINS: '',
    COVERT_FACADE_URL: facade, COVERT_UI_URL: ui, COVERT_HOST: '127.0.0.1', COVERT_PORT: '4898', COVERT_TOKEN_FILE: path.join(scratch, 'no-engine-token'),
  };
  Object.assign(process.env, env);
  covertChild = spawn(process.execPath, ['scripts/start.mjs', '--frontend=typed'], { cwd: COVERT, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  covertLog = attachChildLog(covertChild, path.join(scratch, 'covert-launch.log'));
  await waitFor(async () => {
    if (covertChild?.exitCode !== null) throw new Error('COVERT_LAUNCH_EXIT');
    const response = await originalFetch(`${facade}/api/health`, { signal: AbortSignal.timeout(1000) });
    return response.ok ? true : false;
  }, 'Covert facade ready');
  const uiResponse = await originalFetch(ui, { signal: AbortSignal.timeout(15000) }); assert.equal(uiResponse.status, 200);

  globalThis.fetch = async (input, init = {}) => {
    const target = safePath(typeof input === 'string' ? input : input.url);
    if (target.origin !== facade) return originalFetch(input, init);
    const row = { ...target, facade, method: String(init.method || (typeof input === 'object' ? input.method : 'GET')).toUpperCase(), origin: new Headers(init.headers || (typeof input === 'object' ? input.headers : undefined)).get('origin'), status: null };
    adapterLedger.push(row);
    try { const response = await originalFetch(input, init); row.status = response.status; return response; }
    catch (error) { row.error = String(error?.cause?.code || error?.code || 'FETCH_FAILED').slice(0, 80); throw error; }
  };
  const { HttpAccess } = await import('../src/http-access.mjs');
  const { createServer } = await import('../src/server.mjs');
  const client = await import('../src/covert/workbench-client.mjs');
  cipherServer = createServer({ access: new HttpAccess({ operatorToken: 'a'.repeat(64) }), sameDeviceBootstrap: true });
  await new Promise((resolve, reject) => { cipherServer.once('error', reject); cipherServer.listen(8799, '127.0.0.1', resolve); });
  const unauthenticated = await originalFetch(`${cipher}/api/covert/status`, { signal: AbortSignal.timeout(15000) });
  assert.equal(unauthenticated.status, 401);
  report.unauthenticated = { http: 401, body: await unauthenticated.json() };

  const health = await deadline(client.read('/api/health'), 30000, 'read /api/health');
  const [workspaceValue, gitValue, lspValue] = await Promise.all(['/api/workspace', '/api/git/status', '/api/lsp/status'].map(route => deadline(client.read(route), 30000, 'read ' + route)));
  assert.deepEqual(workspaceValue.entries.map(entry => entry.name).sort(), ['alpha.txt', 'notes', 'plugins']);
  assert.equal(gitValue.git_repo, true); assert.equal(gitValue.branch, 'fixture'); assert.equal(gitValue.oid, fixtureOid);
  assert.ok(lspValue.servers.every(server => !['starting', 'running'].includes(server.status)));
  const beforeRefusal = adapterLedger.length;
  await assert.rejects(deadline(client.callApproved('POST', '/api/file/write', {}), 15000, 'callApproved'), error => error.code === 'COVERT_MUTATIONS_DISABLED');
  await assert.rejects(deadline(client.read('/api/workspace/tree'), 15000, 'read tree'), error => error.code === 'COVERT_MUTATIONS_DISABLED');
  assert.equal(adapterLedger.length, beforeRefusal);
  report.direct_reads = { health_state: health.state, visible_entry_count: 3, git: { branch: 'fixture', oid: fixtureOid, change_count: gitValue.changes.length }, lsp_rows: lspValue.servers.length, pre_network_refusals: 2 };

  await startBrowser();
  const connected = await captureWork(browserRun, 'connected', artifacts, health.state === 'HEALTHY' ? 'AVAILABLE' : 'DEGRADED');
  assert.equal(connected.status.git.observed, true);
  const covertCapture = await captureCovert(browserRun, connected.page, artifacts);
  report.captures.connected = { state: connected.status.state, health: connected.status.health.state, file: 'connected.png' };
  report.captures.covert = { file: 'covert-connected.png', automatic_session: true, daemon: covertCapture.daemon };
  const chatSurface = await captureSurface(browserRun, `${cipher}/desktop/index.html`, artifacts, 'chat-surface');
  await chatSurface.page.close();
  report.captures.chat_surface = { file: 'chat-surface.png', fullpage: 'chat-surface-fullpage.png' };
  await stopBrowser();

  fs.writeFileSync(path.join(workspace, '.git', 'HEAD'), 'not-a-valid-git-head\n');
  await startBrowser();
  const degraded = await captureWork(browserRun, 'degraded-git', artifacts, 'DEGRADED');
  report.captures.degraded = { state: degraded.status.state, git_observed: true, git_repo: false, file: 'degraded-git.png' };
  await stopBrowser();
  await stopCovert();
  await startBrowser();
  const unavailable = await captureWork(browserRun, 'unavailable', artifacts, 'UNAVAILABLE');
  report.captures.unavailable = { state: unavailable.status.state, reason: unavailable.status.reason, file: 'unavailable.png' };
  await stopBrowser();

  report.cipher_request_methods = [...new Set(cipherRequests.map(row => row.method))].sort();
  report.browser_observations = observations;
  report.ui_websockets = websockets;
  report.ledger_errors = [
    ...classifyAdapterLedger(adapterLedger),
    ...classifyUiLedger(uiLedger, websockets, authorityEvents(workspace), OPERATION_POLICY, facade, ui),
  ];
  assert.ok(cipherRequests.every(row => ['GET', 'HEAD', 'OPTIONS'].includes(row.method)));
  assert.ok(observations.every(item => item.consoleErrors.length === 0 && item.pageErrors.length === 0 && item.dialogs.length === 0));
  assert.deepEqual(report.ledger_errors, []);
} catch (error) {
  report.errors.push(String(error?.stack || error?.message || error).slice(0, 4000));
} finally {
  await stopBrowser().catch(error => report.errors.push(`browser cleanup: ${error.message}`));
  await stopCovert().catch(error => report.errors.push(`Covert cleanup: ${error.message}`));
  await stopCovertLog().catch(error => report.errors.push(`Covert log cleanup: ${error.message}`));
  await stopCipher().catch(error => report.errors.push(`Cipher cleanup: ${error.message}`));
  await stopTelemetryProbe().catch(error => report.errors.push(`telemetry probe cleanup: ${error.message}`));
  globalThis.fetch = originalFetch;
  for (const port of ports) report.cleanup[`port_${port}_closed`] = !(await portListening(port));
  // Evidence that the teardown left nothing behind: an empty list means the process
  // can exit on its own instead of waiting for an external reaper.
  report.cleanup.active_resources = typeof process.getActiveResourcesInfo === 'function' ? process.getActiveResourcesInfo() : null;
  after = { cipher: await repoSnapshot(ROOT, excluded), covert: await repoSnapshot(COVERT), production: await productionListeners() };
  report.after = { cipher: publicRepoSnapshot(after.cipher), covert: publicRepoSnapshot(after.covert), production: after.production };
  report.cleanup.repositories_preserved = before && JSON.stringify(before.cipher) === JSON.stringify(after.cipher) && JSON.stringify(before.covert) === JSON.stringify(after.covert);
  report.cleanup.production_listeners_unchanged = before && JSON.stringify(before.production) === JSON.stringify(after.production);
  report.cleanup.generated_token_files = fs.existsSync(path.join(home, 'state/http-auth/operator.token')) ? ['UNEXPECTED_TOKEN_FILE'] : [];
  report.finished_at = new Date().toISOString();
  report.verdict = report.errors.length === 0 && Object.values(report.cleanup).every(value => value !== false) && report.cleanup.generated_token_files.length === 0 ? 'PASS_PHASE1_LIVE_ACCEPTANCE' : 'FAIL_PHASE1_LIVE_ACCEPTANCE';
  writeJson(path.join(artifacts, 'cipher-adapter-ledger.json'), adapterLedger);
  writeJson(path.join(artifacts, 'covert-ui-ledger.json'), uiLedger);
  writeJson(path.join(artifacts, 'report.json'), report);
  console.log(JSON.stringify({ verdict: report.verdict, errors: report.errors, cleanup: report.cleanup, artifacts }, null, 2));
  process.exitCode = report.verdict.startsWith('PASS') ? 0 : 1;
}
