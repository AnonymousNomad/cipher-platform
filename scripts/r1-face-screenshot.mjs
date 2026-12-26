import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('E:/nodejs/node-v26.4.0-win-x64/node_modules/@playwright/cli/node_modules/playwright-core');
const OUT = 'E:/cipher-platform/evidence';
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--no-first-run', '--no-default-browser-check', '--disable-gpu'] });
const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto('http://127.0.0.1:8741/desktop/index.html', { waitUntil: 'domcontentloaded' });
try {
  await page.waitForFunction(() => { const l = document.getElementById('cc-subagents'); return l && l.querySelectorAll('li').length > 0 && !l.querySelector('li.empty'); }, { timeout: 20000 });
} catch { /* record what is there */ }
await page.waitForTimeout(2500);
const cardText = await page.evaluate(() => { const c = document.getElementById('cc-subagents-card'); return c ? c.innerText : null; });
await page.screenshot({ path: OUT + '/r1-live-subagents-20261218-face-full.png' });
const el = await page.$('#cc-subagents-card');
if (el) await el.screenshot({ path: OUT + '/r1-live-subagents-20261218-face-card.png' });
fs.writeFileSync(OUT + '/r1-live-subagents-20261218-face.json', JSON.stringify({ cardText, consoleErrors: errors, at: new Date().toISOString() }, null, 2));
console.log(JSON.stringify({ cardText: cardText && cardText.slice(0, 600), errors: errors.slice(0, 3) }));
await browser.close();
