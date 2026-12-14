// Capture the control deck's sections, with console-error checking.
//
//   node scripts/ui-deck-shots.mjs <outDir>
//
// Opens the deck and screenshots each section, so a visual claim is backed by
// an image AND by a clean console.

import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';

const require = createRequire(import.meta.url);
const PW = 'E:/nodejs/node-v26.4.0-win-x64/node_modules/@playwright/cli/node_modules/playwright-core';
const { chromium } = require(PW);

const outDir = process.argv[2] || 'E:/pip_temp/opencode/deck';
const base = process.env.CIPHER_URL || 'http://127.0.0.1:8741';
const SECTIONS = ['home', 'body', 'mind', 'hands', 'missions', 'memory', 'shield', 'games', 'settings'];

fs.mkdirSync(outDir, { recursive: true });

const errors = [];
const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--no-first-run', '--no-default-browser-check', '--disable-gpu'],
});

try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`[console] ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
  page.on('requestfailed', (r) => errors.push(`[requestfailed] ${r.url()} ${r.failure()?.errorText || ''}`));

  await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForTimeout(3000);

  // Open the deck.
  await page.click('#deck-nav [data-section="home"]');
  await page.waitForTimeout(2500);

  for (const s of SECTIONS) {
    await page.click(`#deck-tabs [data-tab="${s}"]`);
    // Wait for THIS section to be on screen, rather than guessing a delay
    // and screenshotting the previous section.
    await page
      .waitForFunction(
        (want) => {
          const b = document.querySelector('#deck-body');
          return b && b.dataset.section === want && b.textContent && !b.textContent.includes('loading…');
        },
        s,
        { timeout: 40000 },
      )
      .catch(() => {});
    await page.waitForTimeout(500);
    const file = path.join(outDir, `${s}.png`);
    await page.screenshot({ path: file });
    const bodyText = await page.textContent('#deck-body');
    console.log(`${s.padEnd(9)} ${String(bodyText || '').replace(/\s+/g, ' ').trim().slice(0, 150)}`);
  }

  console.log(`\nconsole errors: ${errors.length}`);
  if (errors.length) console.log(errors.slice(0, 20).join('\n'));
  process.exitCode = errors.length ? 1 : 0;
} catch (err) {
  console.error('deck shots failed:', err?.message || err);
  process.exitCode = 2;
} finally {
  await browser.close();
}
