// LIVE proof of the cloud delegation QUESTION WINDOW:
// the model asks (invoke cloud_ask) -> a pending question opens -> the real face
// shows the question window listing every available cloud model -> the operator
// picks minimax · DeepSeek-Flash-1214 and clicks DELEGATE -> that cloud model
// answers -> the answer returns from invoke.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
const require = createRequire(import.meta.url);
const { chromium } = require('E:/nodejs/node-v26.4.0-win-x64/node_modules/@playwright/cli/node_modules/playwright-core');

const OUT = 'E:/cipher-platform/evidence/delegation-picker-20261218';
fs.mkdirSync(OUT, { recursive: true });
process.env.CIPHER_HOME = 'E:/CipherHome';
process.env.CIPHER_DELEGATION_MODE = 'ASK';
const QUESTION = 'In one sentence, what is Delegation Mode for? (picker live check)';

const { invoke } = await import(pathToFileURL('E:/pc-manager/src/workstation/index.mjs').href);
const pending = await import(pathToFileURL('E:/pc-manager/src/pending.mjs').href);

const started = Date.now();
const askPromise = invoke('cloud_ask', { question: QUESTION });

let rec = null;
{
  const deadline = Date.now() + 8000;
  while (Date.now() < deadline) {
    rec = pending.listPending({ status: 'open', limit: 50 }).find((r) => r.kind === 'question' && r.options && r.options.type === 'cloud_model_choice' && String(r.question || '').includes(QUESTION));
    if (rec) break;
    await new Promise((r) => setTimeout(r, 100));
  }
}
const recordSeen = rec ? { id: rec.id, models: rec.options.models.length, recommended: rec.options.recommended } : null;

const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--no-first-run', '--no-default-browser-check', '--disable-gpu'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
const consoleErrors = [];
page.on('console', (msg) => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });
await page.goto('http://127.0.0.1:8741/desktop/index.html', { waitUntil: 'domcontentloaded' });

let modalShown = false;
try {
  await page.waitForSelector('#cc-delegate-modal:not([hidden])', { state: 'visible', timeout: 30000 });
  modalShown = true;
} catch { modalShown = false; }
await page.screenshot({ path: OUT + '/01-picker-open.png' });

let optionsCount = 0;
let preselected = null;
let picked = null;
if (modalShown) {
  optionsCount = await page.locator('#cc-delegate-model option').count();
  preselected = await page.evaluate(() => { const s = document.getElementById('cc-delegate-model'); return s ? s.value : null; });
  await page.selectOption('#cc-delegate-model', 'minimax|DeepSeek-Flash');
  picked = await page.evaluate(() => { const s = document.getElementById('cc-delegate-model'); return s ? s.value : null; });
  await page.click('#cc-delegate-answer');
  try { await page.waitForSelector('#cc-delegate-modal[hidden]', { state: 'hidden', timeout: 15000 }); } catch { /* record what happened */ }
}
await page.screenshot({ path: OUT + '/02-after-choose.png' });

let answer = null;
let error = null;
try {
  const envelope = await Promise.race([askPromise, new Promise((_, reject) => setTimeout(() => reject(new Error('ASK_WAIT_TIMEOUT')), 240000))]);
  if (envelope && envelope.ok) answer = { ok: true, result: envelope.result };
  else answer = { ok: false, error: envelope && envelope.error ? envelope.error : null };
} catch (err) { error = String(err && err.message ? err.message : err); }

await browser.close();

const summary = {
  schema: 'cipher-delegation-picker-live/1',
  at: new Date().toISOString(),
  elapsed_ms: Date.now() - started,
  question: QUESTION,
  record: recordSeen,
  modal_shown: modalShown,
  options_count: optionsCount,
  preselected,
  picked,
  console_errors: consoleErrors.length,
  error,
  answer,
};
fs.writeFileSync(OUT + '/verify.json', JSON.stringify(summary, null, 2) + '\n', 'utf8');
console.log(JSON.stringify(summary, null, 1));
