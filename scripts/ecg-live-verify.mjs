// Live verification of the ENGINE PULSE against the real daemon.
// Drives the real face with Playwright (headless Edge), sends one real local
// message, samples the ECG polyline + activity attribute while the turn runs,
// and records before/during/after states with screenshots.
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('E:/nodejs/node-v26.4.0-win-x64/node_modules/@playwright/cli/node_modules/playwright-core');
const out = 'E:/cipher-platform/evidence/ecg-pulse-20261218';
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--no-first-run', '--no-default-browser-check', '--disable-gpu'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
await page.goto('http://127.0.0.1:8741/desktop/index.html', { waitUntil: 'domcontentloaded', timeout: 30000 });
await page.waitForTimeout(4500);
const read = () => page.evaluate(() => {
  const svg = document.getElementById('cc-ecg-svg');
  const line = document.getElementById('cc-ecg');
  const pts = line ? (line.getAttribute('points') || '') : '';
  const ys = pts.split(' ').map((p) => Number(p.split(',')[1])).filter(Number.isFinite);
  return {
    activity: svg ? svg.getAttribute('data-activity') : null,
    stroke: line ? getComputedStyle(line).stroke : null,
    flat: pts === '0,34 300,34',
    peak: ys.length ? Number(Math.max(...ys.map((y) => Math.abs(y - 34))).toFixed(1)) : 0,
    pointsHead: pts.slice(0, 56),
    tps: document.getElementById('cc-tps')?.textContent ?? null,
    ttft: document.getElementById('cc-ttft')?.textContent ?? null,
  };
});
const before = await read();
await page.screenshot({ path: out + '/01-idle-flat.png' });
await page.fill('#chat-input', 'List the numbers from 1 to 30 in one line, comma separated, nothing else.');
await page.click('#chat-send');
const timeline = [];
const seenPoints = new Set();
const seenStrokes = new Map();
let sawReply = false;
let shotReply = false;
let shotWorking = false;
const t0 = Date.now();
let lastSig = '';
for (let i = 0; i < 1600 && Date.now() - t0 < 150000; i += 1) {
  await page.waitForTimeout(70);
  const s = await read();
  if (s.activity === 'replying') {
    sawReply = true;
    seenPoints.add(s.pointsHead + s.peak);
    seenStrokes.set(s.activity, s.stroke);
    if (!shotReply) { shotReply = true; await page.screenshot({ path: out + '/03-replying-beat.png' }); }
  }
  if (s.activity === 'working' && !shotWorking) { shotWorking = true; await page.screenshot({ path: out + '/02-working-prefill.png' }); }
  const sig = s.activity + '|' + s.flat + '|' + s.peak;
  if (sig !== lastSig) {
    timeline.push({ ms: Date.now() - t0, activity: s.activity, flat: s.flat, peak: s.peak, stroke: s.stroke });
    lastSig = sig;
  }
  if (sawReply && s.activity === 'idle') break;
}
const after = await read();
await page.screenshot({ path: out + '/04-after-idle.png' });
const result = {
  at: new Date().toISOString(),
  prompt: 'List the numbers from 1 to 30 in one line, comma separated, nothing else.',
  before, sawReply, transitions: timeline.length,
  distinctReplyingWaveforms: seenPoints.size, replyingStroke: seenStrokes.get('replying') || null,
  timeline: timeline.slice(0, 40), after, consoleErrors: errors,
};
fs.writeFileSync(out + '/verify.json', JSON.stringify(result, null, 2));
console.log(JSON.stringify(result, null, 2));
await browser.close();
