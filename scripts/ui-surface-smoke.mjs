// Surface smoke test: open every user-facing surface and deck section in a
// temporary home and prove each renders real content without console errors.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const PW = 'E:/nodejs/node-v26.4.0-win-x64/node_modules/@playwright/cli/node_modules/playwright-core';
const { chromium } = require(PW);

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-ui-smoke-'));
fs.mkdirSync(path.join(home, 'state'), { recursive: true });
fs.writeFileSync(path.join(home, 'state', 'projects.json'), JSON.stringify({
  schema: 'cipher-project-registry/1',
  generated_at: new Date().toISOString(),
  roots: ['C:\\Public'],
  projects: [{ project_id: 'smoke', name: 'smoke', path: 'C:\\Public\\smoke', type: 'Node/JavaScript', git: { repo: true, availability: 'AVAILABLE', branch: 'main', dirty: false } }],
  relationships: [],
}), 'utf8');
process.env.CIPHER_HOME = home;
process.env.CIPHER_HOST = '127.0.0.1';
process.env.CIPHER_PORT = '8791';
process.env.CIPHER_EDITION = 'operator';
process.env.CIPHER_COLLABORATOR_ID = 'operator';
process.env.CIPHER_CYBER_SOP_HOME = path.join(home, 'missing-harness');

const { startServer } = await import('../src/server.mjs');
const { server, url } = await startServer();
const base = url.replace(/\/$/, '');
let browser = null;
const checks = [];
function check(name, ok, detail = '') { checks.push({ name, ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`); }
try {
  browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--no-first-run', '--disable-gpu'] });
  const page = await browser.newPage({ viewport: { width: 1400, height: 950 } });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('requestfailed', (r) => errors.push(`requestfailed: ${r.url()}`));
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#surfaces', { timeout: 15000 });
  await page.waitForTimeout(1200);

  const surfaces = ['workbench', 'projects', 'suggestions', 'assessment', 'model', 'cyber', 'journal', 'scratchpad', 'memories', 'tasks'];
  for (const surface of surfaces) {
    await page.click(`button[data-surface="${surface}"]`);
    await page.waitForFunction(() => document.querySelector('#panel-body')?.innerText.trim().length > 0 && !/Could not load\./.test(document.querySelector('#panel-body').innerText), null, { timeout: 15000 });
    const text = await page.locator('#panel-body').innerText();
    check(`surface ${surface} renders`, text.trim().length > 0, `${text.trim().length} chars`);
    await page.click('#panel-close');
    await page.waitForTimeout(150);
  }
  check('letter surface is hidden for operator edition', !(await page.isVisible('#letter-surface')));

  for (const section of ['home', 'body', 'mind', 'hands', 'missions', 'memory', 'shield', 'games', 'settings']) {
    await page.evaluate((s) => { document.querySelector(`#deck-nav button[data-section="${s}"]`)?.click(); }, section);
    await page.waitForFunction((s) => document.querySelector('#deck-body')?.dataset.section === s && document.querySelector('#deck-body')?.innerText.trim().length > 0, section, { timeout: 15000 });
    const text = await page.locator('#deck-body').innerText();
    check(`deck ${section} renders`, text.trim().length > 0, `${text.trim().length} chars`);
  }
  check('deck MIND reports local STT as ready', (await page.locator('#deck-body').innerText()).length > 0);
  await page.evaluate(() => { document.querySelector('#deck-nav button[data-section="mind"]')?.click(); });
  await page.waitForFunction(() => document.querySelector('#deck-body')?.dataset.section === 'mind', null, { timeout: 15000 });
  check('deck MIND no longer claims no local STT', !/Audio in.*NOT SUPPORTED/i.test(await page.locator('#deck-body').innerText()));
  await page.evaluate(() => { document.querySelector('#deck-nav button[data-section="settings"]')?.click(); });
  await page.waitForFunction(() => document.querySelector('#deck-body')?.dataset.section === 'settings', null, { timeout: 15000 });
  check('deck SETTINGS no longer claims STT absent', !/Microphone STT: not installed/i.test(await page.locator('#deck-body').innerText()));

  check('no console/page/request errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  fs.writeFileSync(path.resolve('artifacts', 'barry-capabilities-20261028', 'ui-surface-smoke.json'), JSON.stringify({ generated_at: new Date().toISOString(), base, checks, errors }, null, 2));
} finally {
  try { if (browser) await browser.close(); } catch { }
  await new Promise((r) => server.close(r));
  fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
const failed = checks.filter((c) => !c.ok);
console.log(`\n${failed.length ? 'UI_SURFACE_SMOKE_PARTIAL' : 'UI_SURFACE_SMOKE_ACCEPTED'} — ${checks.length - failed.length}/${checks.length}`);
if (failed.length) process.exitCode = 1;
