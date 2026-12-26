import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('E:/nodejs/node-v26.4.0-win-x64/node_modules/@playwright/cli/node_modules/playwright-core');
const OUT = 'E:/cipher-platform/evidence';
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--no-first-run', '--no-default-browser-check', '--disable-gpu'] });
// The CipherDesktop window client area is 1440x900 (desktop-app/MainForm.cs).
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
page.on('pageerror', (e) => errors.push('PAGEERROR ' + String(e && e.message || e).slice(0, 300)));
const reqs = [];
page.on('response', (r) => { const u = r.url(); if (u.includes('/api/')) reqs.push(r.status() + ' ' + u.replace('http://127.0.0.1:8741', '')); });
await page.goto('http://127.0.0.1:8741/desktop/index.html', { waitUntil: 'domcontentloaded' });
// Wait until the lineup has painted (non-empty LOCAL list, label != NOT READ)
try {
  await page.waitForFunction(() => {
    const l = document.getElementById('cc-model-local');
    const lab = document.getElementById('cc-model-label');
    return l && l.querySelectorAll('li').length > 0 && lab && !/NOT READ/.test(lab.textContent || '');
  }, { timeout: 25000 });
} catch (e) { errors.push('WAIT lineup: ' + String(e.message).slice(0, 120)); }
await page.waitForTimeout(1500);
const closedState = await page.evaluate(() => ({
  label: (document.getElementById('cc-model-label') || {}).textContent,
  menuHidden: (document.getElementById('cc-model-menu') || {}).hidden,
  localCount: document.querySelectorAll('#cc-model-local li').length,
  onDiskCount: document.querySelectorAll('#cc-model-ondisk li').length,
  cloudCount: document.querySelectorAll('#cc-model-cloud li').length,
  localTexts: Array.from(document.querySelectorAll('#cc-model-local li')).map((li) => li.innerText.replace(/\s+/g, ' ').trim()),
  onDiskTexts: Array.from(document.querySelectorAll('#cc-model-ondisk li')).map((li) => li.innerText.replace(/\s+/g, ' ').trim()),
  localTitles: Array.from(document.querySelectorAll('#cc-model-local li')).map((li) => (li.title || '').slice(0, 80)),
  onDiskTitles: Array.from(document.querySelectorAll('#cc-model-ondisk li')).map((li) => (li.title || '').slice(0, 80)),
}));
await page.screenshot({ path: OUT + '/face-model-menu-20261221-closed-1440x900.png' });
// Open the MODEL menu
await page.click('#cc-model-btn');
await page.waitForTimeout(6000); // cloud catalogue is fetched lazily on first open (cold /api/cloud/state ~3 s)
const openState = await page.evaluate(() => {
  const menu = document.getElementById('cc-model-menu');
  const r = menu.getBoundingClientRect();
  const cs = getComputedStyle(menu);
  // collect per-row boxes and flag any clipped/overlapping rows inside the menu viewport
  const rows = Array.from(menu.querySelectorAll('li'));
  const boxes = rows.map((li) => { const b = li.getBoundingClientRect(); return { text: li.innerText.replace(/\s+/g, ' ').trim().slice(0, 60), top: Math.round(b.top), bottom: Math.round(b.bottom), left: Math.round(b.left), right: Math.round(b.right), h: Math.round(b.height) }; });
  let overlaps = [];
  for (let i = 1; i < boxes.length; i++) { if (boxes[i].top < boxes[i-1].bottom - 1 && Math.abs(boxes[i].left - boxes[i-1].left) < 400) overlaps.push([boxes[i-1].text, boxes[i].text]); }
  return {
    menuHidden: menu.hidden,
    rect: { left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) },
    viewport: { w: innerWidth, h: innerHeight },
    scrollHeight: menu.scrollHeight, clientHeight: menu.clientHeight, overflowY: cs.overflowY, maxHeight: cs.maxHeight,
    cloudCount: document.querySelectorAll('#cc-model-cloud li').length,
    cloudNote: (document.getElementById('cc-model-cloud-note') || {}).textContent,
    onDiskNote: (document.getElementById('cc-model-ondisk-note') || {}).textContent,
    localNote: (document.getElementById('cc-model-note') || {}).textContent,
    cloudTexts: Array.from(document.querySelectorAll('#cc-model-cloud li')).slice(0, 8).map((li) => li.innerText.replace(/\s+/g, ' ').trim()),
    boxes, overlaps,
  };
});
await page.screenshot({ path: OUT + '/face-model-menu-20261221-open-1440x900.png' });
const menuEl = await page.$('#cc-model-menu');
if (menuEl) await menuEl.screenshot({ path: OUT + '/face-model-menu-20261221-menu-el.png' });
// also scroll the menu to the bottom and take one more
await page.evaluate(() => { const m = document.getElementById('cc-model-menu'); m.scrollTop = m.scrollHeight; });
await page.waitForTimeout(300);
await page.screenshot({ path: OUT + '/face-model-menu-20261221-open-bottom-1440x900.png' });
fs.writeFileSync(OUT + '/face-model-menu-20261221.json', JSON.stringify({ at: new Date().toISOString(), closedState, openState, reqs: reqs.slice(0, 30), errors: errors.slice(0, 10) }, null, 1));
console.log(JSON.stringify({ closed: { label: closedState.label, localCount: closedState.localCount, onDiskCount: closedState.onDiskCount, localTexts: closedState.localTexts, onDiskTexts: closedState.onDiskTexts }, open: { hidden: openState.menuHidden, rect: openState.rect, scrollHeight: openState.scrollHeight, clientHeight: openState.clientHeight, overflowY: openState.overflowY, maxHeight: openState.maxHeight, cloudCount: openState.cloudCount, cloudNote: openState.cloudNote, onDiskNote: openState.onDiskNote, localNote: openState.localNote, cloudTexts: openState.cloudTexts, overlaps: openState.overlaps }, errors: errors.slice(0, 6), reqs: reqs.slice(0, 25) }, null, 1));
await browser.close();
