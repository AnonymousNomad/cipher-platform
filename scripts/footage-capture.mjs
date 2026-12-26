// Footage capture for the INSTALLED Cipher app.
// Drives the machine's own Edge against the real daemon with a silent
// same-device session (no cookie or token is read or injected), records a
// real-time video from the DevTools screencast, and writes the observed face
// readings as data. The encoder is the one already on this machine.

import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const require = createRequire(import.meta.url);
const { chromium } = require('E:/nodejs/node-v26.4.0-win-x64/node_modules/@playwright/cli/node_modules/playwright-core');
const FFMPEG = 'C:/Users/Grey_/AppData/Local/ms-playwright/ffmpeg-1013/ffmpeg-win64.exe';

const base = process.argv[2] || 'http://127.0.0.1:8741';
const outDir = process.argv[3] || 'E:/cipher-platform/footage/20261218';
const message = process.argv[4] || 'Name the model you are running and one thing you can do on this machine.';
const videoFile = path.join(outDir, 'cipher-installed-live.webm');
fs.mkdirSync(outDir, { recursive: true });

const errors = [];
const observations = { at: new Date().toISOString(), base, message, steps: [] };

const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--no-first-run', '--no-default-browser-check', '--disable-gpu'],
});
const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
const page = await context.newPage();
page.on('console', (m) => { if (m.type() === 'error') errors.push('[console] ' + m.text()); });
page.on('pageerror', (e) => errors.push('[pageerror] ' + e.message));
page.on('requestfailed', (r) => errors.push('[requestfailed] ' + r.url() + ' ' + (r.failure()?.errorText || '')));

const cdp = await context.newCDPSession(page);
const ff = spawn(FFMPEG, [
  '-y', '-loglevel', 'error',
  '-f', 'image2pipe', '-framerate', '10', '-c:v', 'mjpeg', '-i', '-',
  '-an', '-c:v', 'libvpx-vp9', '-b:v', '3M', '-crf', '32', '-r', '10',
  '-f', 'webm', videoFile,
], { stdio: ['pipe', 'ignore', 'pipe'] });
let ffErr = '';
ff.stderr.on('data', (d) => { ffErr += d.toString(); });

let current = null;
let framesWritten = 0;
cdp.on('Page.screencastFrame', (p) => {
  current = Buffer.from(p.data, 'base64');
  cdp.send('Page.screencastFrameAck', { sessionId: p.sessionId }).catch(() => {});
});

async function snap(label) {
  const data = await page.evaluate(() => ({
    title: document.title,
    engine_chip: document.getElementById('eng-text')?.textContent ?? null,
    pulse: document.getElementById('cc-pulse-big')?.textContent ?? null,
    model: document.getElementById('ec-model')?.textContent ?? null,
    model_detail: document.getElementById('ec-detail')?.textContent ?? null,
    memory: document.getElementById('cc-memory-count')?.textContent ?? null,
    goals_note: document.getElementById('cc-goals-note')?.textContent ?? null,
    approval: document.getElementById('cc-approval-title')?.textContent ?? null,
    transcript_tail: (document.getElementById('chat-log')?.innerText || '').slice(-600),
  }));
  observations.steps.push({ label, ...data });
  return data;
}

let ticker = null;
try {
  await page.goto(base + '/desktop/index.html', { waitUntil: 'domcontentloaded', timeout: 30000 });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 88, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
  ticker = setInterval(() => {
    if (current && !ff.stdin.destroyed) { ff.stdin.write(current); framesWritten += 1; }
  }, 100);

  await page.waitForTimeout(9000);
  await snap('face-idle');

  await page.fill('#chat-input', message);
  await page.click('#chat-send');
  for (const wait of [1500, 2500, 4000, 8000, 12000]) {
    await page.waitForTimeout(wait);
    const s = await snap('turn+' + wait);
    if (wait === 4000) await page.screenshot({ path: path.join(outDir, 'video-turn-inflight.png') });
    if (s.approval && s.approval !== 'No decision is waiting.') { observations.approval_seen = s.approval; break; }
  }
  await page.evaluate(() => {
    const log = document.getElementById('chat-log');
    if (log) log.scrollTop = log.scrollHeight;
    window.scrollTo(0, document.body.scrollHeight);
  });
  await page.waitForTimeout(1500);
  await snap('after-turn');
  await page.screenshot({ path: path.join(outDir, 'video-after-turn.png') });

  await page.click('a.tab[href="/desktop/cloud.html"]');
  await page.waitForTimeout(16000);
  await snap('cloud');
  await page.screenshot({ path: path.join(outDir, 'video-cloud.png') });
} catch (err) {
  observations.capture_error = String(err?.message || err);
} finally {
  if (ticker) clearInterval(ticker);
  await cdp.send('Page.stopScreencast').catch(() => {});
  await new Promise((resolve) => { ff.on('close', resolve); ff.stdin.end(); });
  await context.close();
  await browser.close();
}

observations.video = videoFile;
observations.video_bytes = fs.existsSync(videoFile) ? fs.statSync(videoFile).size : 0;
observations.frames_written = framesWritten;
observations.encoder_stderr = ffErr.trim().slice(0, 400);
observations.console_errors = errors;
fs.writeFileSync(path.join(outDir, 'capture-observations-video.json'), JSON.stringify(observations, null, 2));
console.log(JSON.stringify({
  video: videoFile,
  video_bytes: observations.video_bytes,
  frames_written: framesWritten,
  encoder_stderr: observations.encoder_stderr,
  capture_error: observations.capture_error ?? null,
  console_errors: errors.length,
  engine_chip: observations.steps[0]?.engine_chip ?? null,
  model: observations.steps[0]?.model ?? null,
  memory: observations.steps[0]?.memory ?? null,
  after_turn_tail: observations.steps.find((s) => s.label === 'after-turn')?.transcript_tail ?? null,
}, null, 2));
