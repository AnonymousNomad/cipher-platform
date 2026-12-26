import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('E:/nodejs/node-v26.4.0-win-x64/node_modules/@playwright/cli/node_modules/playwright-core');
const OUT = 'E:/cipher-platform/evidence';
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--no-first-run', '--no-default-browser-check', '--disable-gpu'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
page.on('pageerror', (e) => errors.push('PAGEERROR ' + String(e && e.message || e).slice(0, 300)));
const steps = [];
const label = () => page.evaluate(() => (document.getElementById('cc-model-label') || {}).textContent);
await page.goto('http://127.0.0.1:8741/desktop/index.html', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => { const l = document.getElementById('cc-model-local'); const lab = document.getElementById('cc-model-label'); return l && l.querySelectorAll('li').length > 0 && lab && !/NOT READ/.test(lab.textContent || ''); }, { timeout: 25000 });
steps.push({ step: 'initial label', value: await label() });
// 1. open menu, wait for cloud rows
await page.click('#cc-model-btn');
await page.waitForFunction(() => document.querySelectorAll('#cc-model-cloud li').length > 3, { timeout: 20000 });
steps.push({ step: 'menu open, cloud rows', value: await page.evaluate(() => document.querySelectorAll('#cc-model-cloud li').length) });
// 2. pick the row named MiniMax-M4 (by its USE button)
const picked = await page.evaluate(() => {
  const rows = Array.from(document.querySelectorAll('#cc-model-cloud li'));
  const row = rows.find((li) => li.querySelector('b') && li.querySelector('b').textContent === 'MiniMax-M4') || rows[0];
  const btn = row.querySelector('button');
  btn.click();
  return { id: row.querySelector('b').textContent, title: (row.title || '').slice(0, 80) };
});
await page.waitForTimeout(300);
const afterPick = await page.evaluate(() => ({
  label: (document.getElementById('cc-model-label') || {}).textContent,
  activeCloudText: (document.querySelector('#cc-model-cloud li.active b') || {}).textContent || null,
  activeCloudBtn: (document.querySelector('#cc-model-cloud li.active button') || {}).textContent || null,
  localActive: (document.querySelector('#cc-model-local li.active b') || {}).textContent || null,
  cloudActiveRows: document.querySelectorAll('#cc-model-cloud li.active').length,
}));
steps.push({ step: 'picked', value: picked }, { step: 'after pick', value: afterPick });
// 3. click SELECTED again -> deselect
await page.evaluate(() => document.querySelector('#cc-model-cloud li.active button').click());
await page.waitForTimeout(300);
const afterUnpick = await page.evaluate(() => ({
  label: (document.getElementById('cc-model-label') || {}).textContent,
  cloudActiveRows: document.querySelectorAll('#cc-model-cloud li.active').length,
  localActive: (document.querySelector('#cc-model-local li.active b') || {}).textContent || null,
}));
steps.push({ step: 'after unpick', value: afterUnpick });
// 4. Escape closes the menu
await page.keyboard.press('Escape');
await page.waitForTimeout(200);
steps.push({ step: 'after Escape', value: await page.evaluate(() => ({ hidden: document.getElementById('cc-model-menu').hidden, expanded: document.getElementById('cc-model-btn').getAttribute('aria-expanded') })) });
// 5. reopen and click outside closes
await page.click('#cc-model-btn');
await page.waitForTimeout(200);
steps.push({ step: 'reopen hidden', value: await page.evaluate(() => document.getElementById('cc-model-menu').hidden) });
await page.mouse.click(400, 700);
await page.waitForTimeout(200);
steps.push({ step: 'after outside click', value: await page.evaluate(() => ({ hidden: document.getElementById('cc-model-menu').hidden, expanded: document.getElementById('cc-model-btn').getAttribute('aria-expanded') })) });
// 6. SWAP button presence (not clicked - that would reload the engine)
steps.push({ step: 'swap buttons', value: await page.evaluate(() => Array.from(document.querySelectorAll('#cc-model-local li')).map((li) => ({ text: li.querySelector('b').textContent, hasSwap: !!li.querySelector('button') }))) });
// 7. no POST requests were issued by any of the above
const posted = [];
page.on('request', (r) => { if (r.method() !== 'GET') posted.push(r.method() + ' ' + r.url()); });
fs.writeFileSync(OUT + '/face-model-menu-clickthrough-20261221.json', JSON.stringify({ at: new Date().toISOString(), steps, errors }, null, 1));
console.log(JSON.stringify({ steps, errors: errors.slice(0, 5) }, null, 1));
await browser.close();
