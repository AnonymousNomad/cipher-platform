// Full first-run orchestration acceptance with a real Git fixture:
// consent -> discovery -> completed assessment/recommendation -> exact gated
// synthetic letter fixture. The real personal letter is PENDING_OPERATOR_APPROVAL
// and is not displayed by this test.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const PW = 'E:/nodejs/node-v26.4.0-win-x64/node_modules/@playwright/cli/node_modules/playwright-core';
const { chromium } = require(PW);

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-first-run-letter-'));
const letterPath = path.join(home, 'synthetic-letter.md');
const manifestPath = path.join(home, 'synthetic-letter-manifest.json');
const letterBuf = Buffer.from(
  '# Synthetic First-Run Letter Fixture\n\nThis fixture verifies the gated first-run path and is not the personal letter.\n',
  'utf8',
);
const expectedSha = crypto.createHash('sha256').update(letterBuf).digest('hex');
fs.writeFileSync(letterPath, letterBuf);
fs.writeFileSync(manifestPath, JSON.stringify({
  source: letterPath,
  sha256: expectedSha,
  bytes: letterBuf.length,
  approved: true,
  release_status: 'OPERATOR_APPROVED',
  private: true,
  test_fixture: true,
  approval_note: 'Synthetic implementation-test fixture; not the personal letter.',
}, null, 2), 'utf8');
const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-first-run-repo-'));
const repo = path.join(root, 'fixture-project');
fs.mkdirSync(repo, { recursive: true });
fs.writeFileSync(path.join(repo, 'package.json'), JSON.stringify({ name: 'fixture-project', version: '1.0.0', scripts: { test: 'node test.mjs' } }, null, 2));
fs.writeFileSync(path.join(repo, 'README.md'), '# Fixture Project\n\nA temporary repository used to prove first-run orchestration.\n');
fs.writeFileSync(path.join(repo, 'test.mjs'), "console.log('ok');\n");
const git = (...args) => execFileSync('git.exe', ['-C', repo, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
git('init', '-b', 'main');
git('config', 'user.email', 'fixture@example.invalid');
git('config', 'user.name', 'Cipher Fixture');
git('add', '.');
git('commit', '-m', 'fixture baseline');
fs.appendFileSync(path.join(repo, 'README.md'), '\nUncommitted fixture change for evidence.\n');

process.env.CIPHER_HOME = home;
process.env.CIPHER_HOST = '127.0.0.1';
process.env.CIPHER_PORT = '8793';
process.env.CIPHER_EDITION = 'barry';
process.env.CIPHER_COLLABORATOR_ID = 'barry';
process.env.CIPHER_BARRY_LETTER_PATH = letterPath;
process.env.CIPHER_BARRY_LETTER_MANIFEST = manifestPath;
process.env.CIPHER_BARRY_LETTER_SHA256 = expectedSha;
process.env.CIPHER_LLAMA_SERVER_EXE = path.join(home, 'missing-llama-server.exe');
process.env.CIPHER_LLAMA_MODEL_PATH = path.join(home, 'missing.gguf');
process.env.CIPHER_LLAMA_TEMPLATE_PATH = path.join(home, 'missing.jinja');
process.env.COVERT_ENGINE_EXE = path.join(home, 'missing-engine.exe');
process.env.COVERT_ENGINE_MODEL = path.join(home, 'missing-qwen.gguf');
process.env.COVERT_ENGINE_TOKENIZER = path.join(home, 'missing-tokenizer.json');
process.env.CIPHER_CYBER_SOP_HOME = path.join(home, 'missing-harness');

const evidenceDir = path.resolve('artifacts', 'barry-capabilities-20261028');
fs.mkdirSync(evidenceDir, { recursive: true });
const checks = [];
function check(name, ok, detail = '') {
  checks.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
}
const delay = (ms) => new Promise((r) => setTimeout(r, ms));

const { startServer } = await import('../src/server.mjs');
const { server, url } = await startServer();
const base = url.replace(/\/$/, '');
let browser = null;
try {
  const started = await fetch(`${base}/api/commission/start`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ consent: true, roots: [root], reason: 'first-run-letter-acceptance' }) }).then((x) => x.json());
  check('first-run consent starts discovery', started.ok === true, started.error || started.status);
  let s = null;
  for (let i = 0; i < 180; i += 1) {
    await delay(1000);
    s = await fetch(`${base}/api/commission`).then((x) => x.json());
    if (s.status !== 'scanning') break;
  }
  check('discovery completes with the fixture project', s?.status === 'complete' && s.registry?.projects >= 1 && s.registry?.repositories >= 1, `${s?.registry?.projects} projects`);
  check('assessment completes from real work evidence', s.assessment?.status === 'COMPLETE', s.assessment?.status);
  check('assessment produces recommendations', (s.assessment?.summary?.recommendations || 0) >= 1, String(s.assessment?.summary?.recommendations));

  const letter = await fetch(`${base}/api/edition/letter`).then((x) => x.json());
  check('letter becomes eligible after the real assessment', letter.eligible === true && letter.assessment?.complete === true, letter.reason);
  check('eligibility status still omits content', !JSON.stringify(letter).includes('content'));

  browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--no-first-run', '--disable-gpu'] });
  const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#commission-briefing', { state: 'visible', timeout: 15000 });
  await page.waitForSelector('#commission-briefing button', { timeout: 15000 });
  check('first-run briefing shows the completed assessment', /How I work with you/i.test(await page.locator('#commission-briefing').innerText()));
  await page.screenshot({ path: path.join(evidenceDir, 'first-run-project.png') });

  await page.waitForFunction(() => Array.from(document.querySelectorAll('#commission-briefing button')).some((b) => /Read Nomad's letter/.test(b.textContent || '')), null, { timeout: 15000 });
  check('first-run briefing offers the gated letter only after assessment', true);

  await page.click('#commission-briefing button:has-text("Read Nomad\'s letter")');
  await page.waitForFunction(() => document.querySelector('#panel-body')?.textContent.includes('Private approved letter'), null, { timeout: 15000 });
  check('letter gate opens from first-run entry', !(await page.locator('#panel-body').innerText()).includes('content'));
  await page.click('#panel-body button[data-act="letter-read"]');
  await page.waitForSelector('#panel-body pre.scratch-note', { timeout: 15000 });
  const shown = (await page.locator('#panel-body pre.scratch-note').innerText()).replace(/\r\n/g, '\n');
  const file = letterBuf.toString('utf8').replace(/\r\n/g, '\n');
  check('letter wording is preserved exactly', shown === file && sha256(Buffer.from(shown, 'utf8')) === sha256(Buffer.from(file, 'utf8')));
  check('letter content stays out of the chat log', !(await page.locator('#log').innerText()).includes(shown.slice(0, 40)));
  check('footer letter surface remains available to reread', await page.isVisible('#letter-surface'));
  check('no browser console/page errors', errors.length === 0, errors.slice(0, 3).join(' | '));

  fs.writeFileSync(path.join(evidenceDir, 'first-run-letter-acceptance.json'), JSON.stringify({
    generated_at: new Date().toISOString(),
    checks,
    commission: { status: s.status, projects: s.registry?.projects, repositories: s.registry?.repositories, assessment: s.assessment },
    letter: { eligible: letter.eligible, sha256: expectedSha, bytes: letterBuf.length, screenshot_before_open_only: true, private_content_logged: false },
    model: s.model || null,
    cyber_sop: s.cyber_sop || null,
  }, null, 2));
} finally {
  try { if (browser) await browser.close(); } catch { /* closed */ }
  await new Promise((resolve) => server.close(resolve));
  fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  fs.rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}

const failed = checks.filter((c) => !c.ok);
console.log(`\n${failed.length ? 'FIRST_RUN_LETTER_PARTIAL' : 'FIRST_RUN_LETTER_ACCEPTED'} — ${checks.length - failed.length}/${checks.length}`);
if (failed.length) process.exitCode = 1;
