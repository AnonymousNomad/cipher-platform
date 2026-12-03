// Real headless-Edge capture for PLAN MODE WORK, using the project's existing
// playwright-core. No cookie injection and no browser download.
// Usage: node scripts/capture-plan-mode-ui.mjs <baseUrl> <outDir> <label> [--modify] [--unavailable] [--narrow]

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const PLAYWRIGHT = 'E:/nodejs/node-v26.4.0-win-x64/node_modules/@playwright/cli/node_modules/playwright-core';
const { chromium } = require(PLAYWRIGHT);
const [baseUrl, outDir, label = 'plan', ...flags] = process.argv.slice(2);
if (!baseUrl || !outDir) throw new Error('baseUrl and outDir are required');
fs.mkdirSync(outDir, { recursive: true });

const observations = {
  at: new Date().toISOString(), baseUrl, label,
  modify: flags.includes('--modify'), unavailable: flags.includes('--unavailable'),
  narrow: flags.includes('--narrow'), consoleErrors: [], pageErrors: [],
};
let browser = null;
try {
  browser = await chromium.launch({
    channel: 'msedge', headless: true,
    args: ['--no-first-run', '--no-default-browser-check', '--disable-gpu'],
  });
  const page = await browser.newPage({
    viewport: flags.includes('--narrow') ? { width: 1280, height: 800 } : { width: 1680, height: 1050 },
  });
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    const text = message.text();
    if (flags.includes('--unavailable') && text.includes('net::ERR_FAILED')) return;
    observations.consoleErrors.push(text.slice(0, 400));
  });
  page.on('pageerror', (error) => observations.pageErrors.push(String(error).slice(0, 400)));
  if (flags.includes('--unavailable')) await page.route('**/api/plan/current*', (route) => route.abort());
  await page.goto(`${baseUrl}/desktop/work.html`, { waitUntil: 'commit', timeout: 60000 });
  await page.waitForFunction(() => {
    const text = document.getElementById('plan-approval-host')?.innerText || '';
    return text.length > 0 && !text.includes('READING CURRENT PLAN');
  }, undefined, { timeout: 120000 });
  if (flags.includes('--modify')) {
    await page.locator('#plan-modify').click();
    await page.waitForTimeout(300);
  }
  observations.planText = await page.locator('#plan-approval-host').innerText();
  observations.timelineText = await page.locator('#plan-timeline-host').innerText();
  observations.viewport = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
  observations.formVisible = await page.locator('#plan-modify-form').count()
    ? await page.locator('#plan-modify-form').evaluate((element) => !element.hidden)
    : false;
  observations.metaFontSize = await page.locator('.plan-step-meta').count()
    ? await page.locator('.plan-step-meta').first().evaluate((element) => getComputedStyle(element).fontSize)
    : null;
  const screenshot = path.join(outDir, `${label}.png`);
  await page.screenshot({ path: screenshot, fullPage: true });
  observations.screenshot = screenshot;
  observations.verdict = observations.consoleErrors.length || observations.pageErrors.length ? 'CAPTURE_ERRORS' : 'PASS_NO_CONSOLE_ERRORS';
  fs.writeFileSync(path.join(outDir, `${label}.json`), JSON.stringify(observations, null, 2), 'utf8');
  console.log(`SHOT ${label} ${screenshot}`);
  console.log(observations.verdict);
  if (observations.verdict !== 'PASS_NO_CONSOLE_ERRORS') process.exitCode = 1;
} catch (error) {
  observations.error = String(error?.message || error);
  fs.writeFileSync(path.join(outDir, `${label}.json`), JSON.stringify(observations, null, 2), 'utf8');
  console.error(error);
  process.exitCode = 1;
} finally {
  if (browser) await browser.close().catch(() => {});
}
