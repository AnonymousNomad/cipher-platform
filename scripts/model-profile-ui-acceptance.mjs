// Model onboarding acceptance: per-collaborator profile, license/resource
// evidence, explicit selection, explicit hash verification, and UI wiring.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const PW = 'E:/nodejs/node-v26.4.0-win-x64/node_modules/@playwright/cli/node_modules/playwright-core';
const { chromium } = require(PW);

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-model-ui-'));
fs.mkdirSync(path.join(home, 'state'), { recursive: true });
fs.writeFileSync(path.join(home, 'state', 'projects.json'), JSON.stringify({
  schema: 'cipher-project-registry/1',
  generated_at: new Date().toISOString(),
  roots: ['C:\\Public'],
  projects: [{
    project_id: 'model-ui', name: 'model-ui', path: 'C:\\Public\\model-ui', type: 'Node/JavaScript',
    git: { repo: true, availability: 'AVAILABLE', branch: 'main', dirty: false },
  }],
  relationships: [],
}), 'utf8');

process.env.CIPHER_HOME = home;
process.env.CIPHER_HOST = '127.0.0.1';
process.env.CIPHER_PORT = '8796';
process.env.CIPHER_EDITION = 'operator';
process.env.CIPHER_COLLABORATOR_ID = 'operator';
process.env.CIPHER_LLAMA_SERVER_EXE = 'L:\\llama-cpp-lfm3\\b11946\\llama-server.exe';
process.env.CIPHER_LLAMA_MODEL_PATH = 'E:\\models\\lfm3-1.7b\\LFM3-1.7B-Q4_K_M.gguf';
process.env.CIPHER_LLAMA_TEMPLATE_PATH = 'E:\\models\\lfm3-1.7b\\chat_template.jinja';
process.env.COVERT_ENGINE_EXE = 'E:\\covert-engine-first-inference\\certified\\covert-engine-afc9898d86ce.exe';
process.env.COVERT_ENGINE_MODEL = 'C:\\CipherModels\\qwen25-coder-3b\\Qwen2.5-Coder-3B-Instruct-Q4_K_M.gguf';
process.env.COVERT_ENGINE_TOKENIZER = 'E:\\models\\qwen2.5-coder-3b\\tokenizer.json';
process.env.OPENAI_API_KEY = 'sk-model-ui-test-must-not-leak';

const evidenceDir = path.resolve('artifacts', 'barry-capabilities-20261028');
fs.mkdirSync(evidenceDir, { recursive: true });
const checks = [];
function check(name, ok, detail = '') {
  checks.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
}

const { startServer } = await import('../src/server.mjs');
const { server, url } = await startServer();
const base = url.replace(/\/$/, '');
let browser = null;
try {
  let r = await fetch(`${base}/api/model/profile`).then((x) => x.json());
  check('model profile starts NOT_READY', r.status === 'NOT_READY', r.status);

  r = await fetch(`${base}/api/model/refresh`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }).then((x) => x.json());
  check('model discovery completes', r.ok === true && r.profile?.status === 'AVAILABLE', r.error || r.profile?.status);
  const profile = r.profile || {};
  check('LFM3 primary route is detected', profile.recommendation?.route_id === 'lfm3-certified', profile.recommendation?.route_id || 'none');
  check('license evidence is present', (profile.routes || []).some((x) => x.license?.name === 'LFM Open License v1.0'));
  check('fallback is configured but not falsely live-tested', profile.fallback?.status === 'CONFIGURED_NOT_LIVE_TESTED');
  check('external key is candidate only', profile.external_candidates?.some((c) => c.route_id === 'openai-route' && c.can_activate === false));
  check('credential value is not serialized', !JSON.stringify(profile).includes('sk-model-ui-test-must-not-leak'));

  r = await fetch(`${base}/api/model/select`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ route_id: 'qwen-covert-certified', confirm: true }) }).then((x) => x.json());
  check('restricted route refuses selection without acknowledgement', r.ok === false && r.error === 'LICENSE_ACKNOWLEDGEMENT_REQUIRED', r.error);

  browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--no-first-run', '--disable-gpu'] });
  const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
  const consoleErrors = [];
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => consoleErrors.push(`pageerror: ${e.message}`));
  page.on('dialog', (d) => d.accept());
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('button[data-surface="model"]');
  await page.click('button[data-surface="model"]');
  await page.waitForFunction(() => document.querySelector('#panel-body')?.textContent.includes('Model / route profile'), null, { timeout: 15000 });
  const panelText = await page.locator('#panel-body').innerText();
  check('UI shows license, resource fit and route status', panelText.includes('LFM Open License v1.0') && panelText.includes('Resource fit') && panelText.includes('ASSETS_PRESENT'));
  check('UI shows no credential value', !panelText.includes('sk-model-ui-test-must-not-leak'));
  await page.screenshot({ path: path.join(evidenceDir, 'model-panel.png') });

  await page.click('button[data-act="model-verify"][data-arg="lfm3-certified"]');
  await page.waitForFunction(() => /VERIFIED/.test(document.querySelector('#panel-body')?.textContent || ''), null, { timeout: 180000 });
  check('UI verification compares pinned hashes', /VERIFIED/.test(await page.locator('#panel-body').innerText()));
  await page.screenshot({ path: path.join(evidenceDir, 'model-verified.png') });

  await page.click('button[data-act="model-select"][data-arg="lfm3-certified"]');
  await page.waitForFunction(() => document.querySelector('#log')?.textContent.includes('Route preference saved'), null, { timeout: 30000 });
  await page.waitForFunction(() => document.querySelector('#panel-body')?.textContent.includes('RESTART_REQUIRED'), null, { timeout: 15000 });
  check('UI selection records restart-required state', (await page.locator('#panel-body').innerText()).includes('RESTART_REQUIRED'));
  await page.screenshot({ path: path.join(evidenceDir, 'model-selected.png') });

  check('no browser console/page errors', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '));

  const after = await fetch(`${base}/api/model/profile`).then((x) => x.json());
  check('selection is persisted locally', after.selected_route?.route_id === 'lfm3-certified' && after.selected_route?.status === 'RESTART_REQUIRED');
  check('selection env contains paths only', !!after.selected_route?.activation_env?.CIPHER_LLAMA_MODEL_PATH && !JSON.stringify(after.selected_route).includes('sk-model-ui-test'));

  fs.writeFileSync(path.join(evidenceDir, 'model-ui-acceptance.json'), JSON.stringify({
    generated_at: new Date().toISOString(),
    checks,
    profile: {
      status: after.status,
      revision: after.revision,
      recommendation: after.recommendation,
      fallback: after.fallback,
      selected_route: after.selected_route,
      routes: after.routes.map((x) => ({ route_id: x.route_id, status: x.status, license: x.license?.name, commercial_use: x.license?.commercial_use, fit: x.resource_fit?.fit, verification: x.verification?.status })),
      external_candidates: after.external_candidates.map((x) => ({ route_id: x.route_id, status: x.status, reason: x.reason })),
    },
    policy: after.policy,
  }, null, 2));
} finally {
  try { if (browser) await browser.close(); } catch { /* closed */ }
  await new Promise((resolve) => server.close(resolve));
  fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}

const failed = checks.filter((c) => !c.ok);
console.log(`\n${failed.length ? 'MODEL_UI_PARTIAL' : 'MODEL_UI_ACCEPTED'} — ${checks.length - failed.length}/${checks.length}`);
if (failed.length) process.exitCode = 1;
