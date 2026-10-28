// Cyber SOP adapter UI/API acceptance: inspection-only source status, partial
// test evidence, and an execute route that refuses even with approval.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const PW = 'E:/nodejs/node-v26.4.0-win-x64/node_modules/@playwright/cli/node_modules/playwright-core';
const { chromium } = require(PW);

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-cyber-ui-'));
fs.mkdirSync(path.join(home, 'state'), { recursive: true });
fs.writeFileSync(path.join(home, 'state', 'projects.json'), JSON.stringify({
  schema: 'cipher-project-registry/1',
  generated_at: new Date().toISOString(),
  roots: ['C:\\Public'],
  projects: [{
    project_id: 'cyber-ui', name: 'cyber-ui', path: 'C:\\Public\\cyber-ui', type: 'Node/JavaScript',
    git: { repo: true, availability: 'AVAILABLE', branch: 'main', dirty: false },
  }],
  relationships: [],
}), 'utf8');

process.env.CIPHER_HOME = home;
process.env.CIPHER_HOST = '127.0.0.1';
process.env.CIPHER_PORT = '8795';
process.env.CIPHER_EDITION = 'operator';
process.env.CIPHER_CYBER_SOP_EVIDENCE = 'C:\\NomadicLabs\\control-plane\\private\\barry\\evidence\\cyber-sop-verification.json';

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
  let r = await fetch(`${base}/api/cyber-sop`).then((x) => x.json());
  check('adapter exposes harness source as inspection-only', r.available === true && r.status === 'AVAILABLE_INSPECTION_ONLY');
  check('source license is MIT', r.source?.license?.verified === true && r.source?.license?.spdx === 'MIT');
  check('source revision is observed', String(r.source?.git?.head || '').startsWith('e92e2ea'));
  check('test evidence is partial, not a pass claim', r.tests_status === 'PARTIAL_ENVIRONMENT_BLOCKED_DPAPI' && r.tests?.phase3?.passed === 14 && r.tests?.phase3?.not_executed === 9);
  check('external execution is hard-disabled', r.adapter?.execution_enabled === false && r.adapter?.external_target_execution === 'DISABLED');

  const execRes = await fetch(`${base}/api/cyber-sop/execute`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ approval: true, target: 'example.invalid', sop: 'fixture', scope: 'test' }),
  });
  const execBody = await execRes.json();
  check('execute route refuses even with approval/scope', execRes.status === 403 && execBody.ok === false && execBody.error === 'EXTERNAL_TARGET_EXECUTION_DISABLED');
  check('execute response contains no target/tool result', !('result' in execBody) && !('target' in execBody));

  const chat = await fetch(`${base}/api/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: 'what is the cyber sop harness status?' }) }).then((x) => x.json());
  check('Resident route reports inspection-only status', String(chat.reply || '').includes('inspection-only') && String(chat.reply || '').includes('disabled'));
  check('Resident route states the no-certification boundary', String(chat.reply || '').includes('I do not claim a cybersecurity certification or DoD readiness.'));

  browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--no-first-run', '--disable-gpu'] });
  const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
  const consoleErrors = [];
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => consoleErrors.push(`pageerror: ${e.message}`));
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('button[data-surface="cyber"]');
  await page.click('button[data-surface="cyber"]');
  await page.waitForFunction(() => document.querySelector('#panel-body')?.textContent.includes('Cyber SOP Harness — inspection only'), null, { timeout: 15000 });
  const text = await page.locator('#panel-body').innerText();
  check('UI shows the adapter boundary and disabled status', text.includes('DISABLED') && text.includes('SOP execution') && text.includes('External targets'));
  check('UI shows the DPAPI test blocker truthfully', text.includes('ENVIRONMENT_DPAPI_ACCESS_DENIED') && text.includes('14/23'));
  check('UI exposes disclosed skills without executing them', /disclosed skills/i.test(text) && /cyber-authorization-scope-policy/i.test(text));
  await page.screenshot({ path: path.join(evidenceDir, 'cyber-sop-panel.png') });
  check('no browser console/page errors', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '));

  fs.writeFileSync(path.join(evidenceDir, 'cyber-sop-ui-acceptance.json'), JSON.stringify({
    generated_at: new Date().toISOString(),
    checks,
    source: { root: r.source?.root, license: r.source?.license, head: r.source?.git?.head, dirty: r.source?.git?.dirty },
    inventory: { skills: r.inventory?.skill_count, schemas: r.inventory?.schema_count },
    tests: r.tests,
    adapter: r.adapter,
    execute_refusal: { status: execRes.status, body: execBody },
    policy: r.policy,
  }, null, 2));
} finally {
  try { if (browser) await browser.close(); } catch { /* closed */ }
  await new Promise((resolve) => server.close(resolve));
  fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}

const failed = checks.filter((c) => !c.ok);
console.log(`\n${failed.length ? 'CYBER_SOP_UI_PARTIAL' : 'CYBER_SOP_UI_ACCEPTED'} — ${checks.length - failed.length}/${checks.length}`);
if (failed.length) process.exitCode = 1;
