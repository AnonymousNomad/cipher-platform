import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const PW = 'E:/nodejs/node-v26.4.0-win-x64/node_modules/@playwright/cli/node_modules/playwright-core';
const { chromium } = require(PW);
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--no-first-run', '--disable-gpu'] });
try {
  const page = await browser.newPage({ viewport: { width: 1400, height: 950 } });
  await page.goto('http://127.0.0.1:8741/', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#ws-body', { timeout: 15000 });
  await page.waitForTimeout(2500);
  const text = await page.locator('#ws-body').innerText();
  console.log(JSON.stringify({ has_runtime_label: /LFM3 · llama\.cpp runtime/i.test(text), brain_line: (text.match(/Brain[^\n]*/) || [null])[0] }, null, 2));
} finally {
  await browser.close();
}
