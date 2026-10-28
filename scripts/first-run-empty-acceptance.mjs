// Empty-workspace first-run acceptance: consent -> read-only discovery ->
// incomplete assessment -> no early letter -> honest model/cyber gaps.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const PW = 'E:/nodejs/node-v26.4.0-win-x64/node_modules/@playwright/cli/node_modules/playwright-core';
const { chromium } = require(PW);

const letterPath = 'C:\\NomadicLabs\\control-plane\\private\\barry\\LETTER_FROM_NOMAD_APPROVED.md';
const manifestPath = 'C:\\NomadicLabs\\control-plane\\private\\barry\\letter-manifest.json';
const letterBuf = fs.readFileSync(letterPath);
const privateNeedle = letterBuf.toString('utf8').split(/\r?\n/).map((l) => l.trim()).find((l) => l.length >= 40)?.slice(0, 40) || 'PRIVATE_CONTENT';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-first-run-empty-'));
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-empty-root-'));
process.env.CIPHER_HOME = home;
process.env.CIPHER_HOST = '127.0.0.1';
process.env.CIPHER_PORT = '8794';
process.env.CIPHER_EDITION = 'barry';
process.env.CIPHER_COLLABORATOR_ID = 'barry';
process.env.CIPHER_BARRY_LETTER_PATH = letterPath;
process.env.CIPHER_BARRY_LETTER_MANIFEST = manifestPath;
process.env.CIPHER_BARRY_LETTER_SHA256 = 'b4570345c98626b3cef592c5567aa0d7a849a851e190487fec51d5484f233f9a';
process.env.CIPHER_LLAMA_SERVER_EXE = path.join(home, 'missing-llama-server.exe');
process.env.CIPHER_LLAMA_MODEL_PATH = path.join(home, 'missing.gguf');
process.env.CIPHER_LLAMA_TEMPLATE_PATH = path.join(home, 'missing.jinja');
process.env.COVERT_ENGINE_EXE = path.join(home, 'missing-engine.exe');
process.env.COVERT_ENGINE_MODEL = path.join(home, 'missing-qwen.gguf');
process.env.COVERT_ENGINE_TOKENIZER = path.join(home, 'missing-tokenizer.json');
process.env.CIPHER_CYBER_SOP_HOME = path.join(home, 'missing-harness');

const evidenceDir = path.resolve('artifacts', 'barry-capabilities-20261028');
fs.mkdirSync(evidenceDir, { recursive: true });
const checks = [];
function check(name, ok, detail = '') {
  checks.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
}
const delay = (ms) => new Promise((r) => setTimeout(r, ms));

const { startServer } = await import('../src/server.mjs');
const { server, url } = await startServer();
const base = url.replace(/\/$/, '');
let browser = null;
try {
  const initial = await fetch(`${base}/api/commission`).then((x) => x.json());
  check('first run starts not commissioned', initial.status === 'not_commissioned', initial.status);
  const identity = await fetch(`${base}/api/status`).then((x) => x.json());
  check('a separate identity/home is used', String(identity.home).toLowerCase() === home.toLowerCase() && !!identity.name, String(identity.home));

  const started = await fetch(`${base}/api/commission/start`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ consent: true, roots: [root], reason: 'first-run-empty-acceptance' }) }).then((x) => x.json());
  check('explicit consent starts discovery', started.ok === true && started.status === 'scanning', started.status || started.error);

  let s = null;
  for (let i = 0; i < 120; i += 1) {
    await delay(1000);
    s = await fetch(`${base}/api/commission`).then((x) => x.json());
    if (s.status !== 'scanning') break;
  }
  check('discovery completes without pretending projects exist', s?.status === 'complete' && s.registry?.projects === 0, s?.status);

  const a = await fetch(`${base}/api/assessment`).then((x) => x.json());
  check('assessment is incomplete without evidence', a.status === 'INSUFFICIENT_EVIDENCE' || a.status === 'NOT_READY', a.status);
  check('assessment endpoint says not complete', a.status !== 'COMPLETE', a.status);
  const letter = await fetch(`${base}/api/edition/letter`).then((x) => x.json());
  check('letter remains gated before assessment', letter.eligible === false && letter.available === true, letter.reason);
  check('gated letter carries no content', !JSON.stringify(letter).includes(privateNeedle));
  const model = await fetch(`${base}/api/model/profile`).then((x) => x.json());
  check('no model route is invented', model.status === 'AVAILABLE' && model.recommendation?.route_id === null, model.recommendation?.route_id || model.status);
  check('no model route is selected automatically', !model.selected_route);
  const cyber = await fetch(`${base}/api/cyber-sop`).then((x) => x.json());
  check('absent Cyber SOP source is reported honestly', cyber.available === false && cyber.status === 'NOT_PRESENT', cyber.status);

  const briefing = await fetch(`${base}/api/commission/briefing`).then((x) => x.json());
  check('briefing carries assessment/model/cyber truth', briefing.briefing?.assessment?.available === false && briefing.briefing?.model?.recommendation?.route_id === null && briefing.briefing?.cyber_sop?.available === false);

  browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--no-first-run', '--disable-gpu'] });
  const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#commission-briefing', { state: 'visible', timeout: 15000 });
  const briefText = await page.locator('#commission-briefing').innerText();
  check('first-run briefing says no projects were found', briefText.includes('did not find any projects') || briefText.includes('No projects were found'));
  check('first-run briefing has explicit missing capabilities', /What is still missing/i.test(briefText));
  check('first-run briefing does not claim the assessment completed', /Work assessment is not complete/i.test(briefText));
  check('letter surface stays hidden', !(await page.isVisible('#letter-surface')));
  check('briefing never contains private letter text', !briefText.includes(privateNeedle));
  await page.screenshot({ path: path.join(evidenceDir, 'first-run-empty.png') });

  await page.click('#commission-briefing [data-commission="model"]');
  await page.waitForFunction(() => document.querySelector('#panel-body')?.textContent.includes('Model / route profile'), null, { timeout: 15000 });
  check('model panel states no runnable route', /No runnable local (brain|model) route|No local routes detected/i.test(await page.locator('#panel-body').innerText()));
  await page.click('#panel-close');

  await page.click('button[data-surface="assessment"]');
  await page.waitForFunction(() => document.querySelector('#panel-body')?.textContent.includes('No completed work-evidence assessment'), null, { timeout: 15000 });
  check('assessment panel refuses to infer from nothing', (await page.locator('#panel-body').innerText()).includes('No completed work-evidence assessment'));
  check('no browser console/page errors', errors.length === 0, errors.slice(0, 3).join(' | '));

  fs.writeFileSync(path.join(evidenceDir, 'first-run-empty-acceptance.json'), JSON.stringify({
    generated_at: new Date().toISOString(),
    checks,
    commission: { status: s.status, projects: s.registry?.projects, repositories: s.registry?.repositories, assessment: s.assessment },
    assessment: { status: a.status, reason: a.reason },
    letter: { available: letter.available, eligible: letter.eligible, reason: letter.reason, content_logged: false },
    model: { status: model.status, recommendation: model.recommendation, selected_route: model.selected_route },
    cyber_sop: { available: cyber.available, status: cyber.status },
    identity: { home: identity.home, name: identity.name },
  }, null, 2));
} finally {
  try { if (browser) await browser.close(); } catch { /* closed */ }
  await new Promise((resolve) => server.close(resolve));
  fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  fs.rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}

const failed = checks.filter((c) => !c.ok);
console.log(`\n${failed.length ? 'FIRST_RUN_EMPTY_PARTIAL' : 'FIRST_RUN_EMPTY_ACCEPTED'} — ${checks.length - failed.length}/${checks.length}`);
if (failed.length) process.exitCode = 1;
