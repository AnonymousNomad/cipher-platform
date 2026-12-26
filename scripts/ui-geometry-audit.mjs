// READ-ONLY geometry audit of the installed face at real window sizes.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('E:/nodejs/node-v26.4.0-win-x64/node_modules/@playwright/cli/node_modules/playwright-core');
const sizes = [[1920, 1080], [1536, 864], [1280, 720]];
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--no-first-run', '--no-default-browser-check', '--disable-gpu'] });
const out = [];
async function measure(page) {
  return page.evaluate(() => {
    const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom), h: Math.round(b.height) }; };
    const log = document.getElementById('chat-log');
    const left = document.querySelector('.col.left');
    const form = document.getElementById('chat-form');
    const b = form ? form.getBoundingClientRect() : null;
    return {
      docScrollHeight: document.documentElement.scrollHeight,
      innerHeight: window.innerHeight,
      docScrolls: document.documentElement.scrollHeight > window.innerHeight + 1,
      bodyDisplay: getComputedStyle(document.body).display,
      composer: r(form),
      composerFullyVisible: Boolean(b && b.top >= 0 && b.bottom <= window.innerHeight),
      log: r(log),
      logScrolls: Boolean(log && log.scrollHeight > log.clientHeight + 1),
      left: { scrollable: Boolean(left && left.scrollHeight > left.clientHeight), scrollHeight: left ? left.scrollHeight : null, clientHeight: left ? left.clientHeight : null },
      place: document.getElementById('res-place')?.textContent ?? null,
      cpu: document.getElementById('res-cpu')?.textContent ?? null,
      footnote: document.getElementById('res-note')?.textContent ?? null,
      scrollY: window.scrollY
    };
  });
}
for (const [w, h] of sizes) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.goto('http://127.0.0.1:8741/desktop/index.html', { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForTimeout(7000);
  const m = await measure(page);
  await page.waitForTimeout(9000);
  const m2 = await measure(page);
  out.push({ size: w + 'x' + h, face: m, after: { docScrolls: m2.docScrolls, composerFullyVisible: m2.composerFullyVisible, place: m2.place, cpu: m2.cpu, footnote: m2.footnote }, consoleErrors: errors });
  await page.close();
}
{
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('requestfailed', (r) => errors.push('requestfailed: ' + r.url()));
  await page.goto('http://127.0.0.1:8741/', { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForTimeout(5000);
  out.push({ size: 'root / 1920x1080', title: await page.title(), root: await measure(page), consoleErrors: errors });
  await page.close();
}
await browser.close();
console.log(JSON.stringify(out, null, 2));
