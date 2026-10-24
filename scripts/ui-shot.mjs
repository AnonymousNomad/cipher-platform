// Screenshot + console capture for Cipher's UI, using the globally installed
// playwright-core driving the machine's own Edge (no browser download).
//
//   node scripts/ui-shot.mjs <url> <out.png> [width] [height] [waitMs]
//
// Exits non-zero if the page produced console errors or a page error, so a
// broken UI can never be "verified" by a screenshot alone.

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';

const require = createRequire(import.meta.url);
const PW = 'E:/nodejs/node-v26.4.0-win-x64/node_modules/@playwright/cli/node_modules/playwright-core';
const { chromium } = require(PW);

const [url, out, w = '1600', h = '1000', waitMs = '3500'] = process.argv.slice(2);
if (!url || !out) {
  console.error('usage: node scripts/ui-shot.mjs <url> <out.png> [w] [h] [waitMs]');
  process.exit(2);
}

const errors = [];
const logs = [];

const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--no-first-run', '--no-default-browser-check', '--disable-gpu'],
});

try {
  const page = await browser.newPage({
    viewport: { width: Number(w), height: Number(h) },
    deviceScaleFactor: 1,
  });
  page.on('console', (m) => {
    const line = `[${m.type()}] ${m.text()}`;
    logs.push(line);
    if (m.type() === 'error') errors.push(line);
  });
  page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
  page.on('requestfailed', (r) => {
    const f = r.failure();
    errors.push(`[requestfailed] ${r.url()} ${f ? f.errorText : ''}`);
  });

  const resp = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForTimeout(Number(waitMs));

  fs.mkdirSync(path.dirname(out), { recursive: true });
  await page.screenshot({ path: out });

  const summary = {
    url,
    out,
    status: resp ? resp.status() : null,
    title: await page.title(),
    console_errors: errors,
    console_log_count: logs.length,
  };
  console.log(JSON.stringify(summary, null, 2));
  if (errors.length) {
    console.log('\n--- console tail ---');
    console.log(logs.slice(-40).join('\n'));
  }
  process.exitCode = errors.length ? 1 : 0;
} catch (err) {
  console.error('ui-shot failed:', err?.message || err);
  process.exitCode = 2;
} finally {
  await browser.close();
}
