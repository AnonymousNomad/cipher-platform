// End-to-end EARS round trip on a machine with a "Stereo Mix" loopback device:
// play a known clip, let Cipher capture it through a real DirectShow capture
// device, transcribe locally, and inject the transcript into the Resident.
// Skips truthfully when no loopback device exists.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const PW = 'E:/nodejs/node-v26.4.0-win-x64/node_modules/@playwright/cli/node_modules/playwright-core';
const { chromium } = require(PW);

const FFMPEG = 'C:\\CipherModels\\ffmpeg\\ffmpeg-9.0.2-essentials_build\\bin\\ffmpeg.exe';
const FFPLAY = 'C:\\CipherModels\\ffmpeg\\ffmpeg-9.0.2-essentials_build\\bin\\ffplay.exe';
const SOURCE = 'C:\\CipherModels\\whisper\\test.wav';
const CLIP = path.join(os.tmpdir(), 'cipher-ears-roundtrip-10s.wav');

if (!fs.existsSync(CLIP)) {
  const mk = spawn(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-stream_loop', '-1', '-i', SOURCE, '-t', '10', '-ar', '16000', '-ac', '1', '-y', CLIP], { windowsHide: true });
  await new Promise((resolve) => mk.on('close', resolve));
}

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-ears-roundtrip-'));
fs.mkdirSync(path.join(home, 'state'), { recursive: true });
fs.writeFileSync(path.join(home, 'state', 'projects.json'), JSON.stringify({
  schema: 'cipher-project-registry/1',
  generated_at: new Date().toISOString(),
  roots: ['C:\\Public'],
  projects: [{
    project_id: 'roundtrip', name: 'roundtrip', path: 'C:\\Public\\roundtrip', type: 'Node/JavaScript',
    git: { repo: true, availability: 'AVAILABLE', branch: 'main', dirty: false },
  }],
  relationships: [],
}), 'utf8');
fs.writeFileSync(path.join(home, 'state', 'senses.json'), JSON.stringify({
  audio: { mode: 'PUSH_TO_TALK', hot: false, capture_device: 'Stereo Mix (Realtek High Definition Audio)' },
}), 'utf8');

process.env.CIPHER_HOME = home;
process.env.CIPHER_HOST = '127.0.0.1';
process.env.CIPHER_PORT = '8797';

const { startServer } = await import('../src/server.mjs');
const { server, url } = await startServer();
const base = url.replace(/\/$/, '');
const status = await fetch(`${base}/api/audio/status`).then((r) => r.json());
const sr = status.result || {};
if (sr.capture_device !== 'Stereo Mix (Realtek High Definition Audio)') {
  console.log('SKIPPED — Stereo Mix loopback not configured');
  server.close();
  fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  process.exit(0);
}

const evidenceDir = path.resolve('artifacts', 'barry-capabilities-20261028');
fs.mkdirSync(evidenceDir, { recursive: true });
let player = null;
let browser = null;
try {
  browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--no-first-run', '--disable-gpu'] });
  const page = await browser.newPage({ viewport: { width: 1400, height: 950 } });
  let listenResponse = null;
  const consoleErrors = [];
  page.on('response', async (r) => {
    if (r.url().endsWith('/api/audio/listen')) {
      try { listenResponse = await r.json(); } catch { /* body gone */ }
    }
  });
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => consoleErrors.push(`pageerror: ${e.message}`));

  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#mic');
  await page.waitForTimeout(800);

  player = spawn(FFPLAY, ['-nodisp', '-autoexit', '-loglevel', 'error', '-volume', '100', CLIP], { windowsHide: true, stdio: 'ignore' });
  await page.waitForTimeout(600);
  await page.click('#mic');
  await page.waitForFunction(() => document.querySelector('#log')?.textContent.includes('I heard:'), null, { timeout: 45000 });
  const logText = await page.locator('#log').innerText();
  const transcript = listenResponse?.result?.transcript || null;
  await page.screenshot({ path: path.join(evidenceDir, 'ears-roundtrip.png') });

  const ok = !!(listenResponse?.ok === true && transcript && logText.includes('I heard:') && !consoleErrors.length);
  fs.writeFileSync(path.join(evidenceDir, 'ears-roundtrip.json'), JSON.stringify({
    generated_at: new Date().toISOString(),
    capture_device: sr.capture_device,
    backend: listenResponse?.result?.backend || sr.stt_backend,
    listen_ok: listenResponse?.ok === true,
    transcript_present: !!transcript,
    transcript_chars: transcript ? transcript.length : 0,
    transcript_content: transcript || null,
    resident_received: logText.includes('I heard:'),
    console_errors: consoleErrors,
    note: 'Known non-speech test clip, captured through Stereo Mix and transcribed locally; no cloud egress.',
  }, null, 2));
  console.log(ok ? 'EARS_ROUNDTRIP_ACCEPTED' : 'EARS_ROUNDTRIP_PARTIAL');
  console.log(JSON.stringify({ listen_ok: listenResponse?.ok, transcript_present: !!transcript, chars: transcript?.length || 0, resident_received: logText.includes('I heard:'), console_errors: consoleErrors }, null, 2));
  if (!ok) process.exitCode = 1;
} finally {
  try { if (player && !player.killed) player.kill(); } catch { /* stopped */ }
  try { if (browser) await browser.close(); } catch { /* closed */ }
  try { server.closeAllConnections?.(); } catch { /* none */ }
  await new Promise((r) => server.close(r));
  try { fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* temp cleanup */ }
}
