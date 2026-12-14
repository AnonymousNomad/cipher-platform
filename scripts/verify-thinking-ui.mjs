// Isolated browser regression of the actual trace renderer. Synthetic events
// qualify rendering only; they do not qualify live model or tool execution.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const source = fs.readFileSync(path.join(root, 'src/ui/app.js'), 'utf8');
const start = source.indexOf("const THINK_KEY = 'cipher.showThinking';");
const end = source.indexOf('/* ------------------------------------------------------------------ pulse */', start);
if (start < 0 || end < 0) throw new Error('TRACE_RENDERER_NOT_FOUND');
const edge = process.env.CIPHER_TEST_BROWSER || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
if (!fs.existsSync(edge)) throw new Error('BROWSER_UNAVAILABLE');
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-thinking-browser-'));
const result = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-thinking-result-'));
const evidencePath = process.argv[2];
const recorded = evidencePath ? JSON.parse(fs.readFileSync(path.resolve(root,evidencePath),'utf8')) : null;
if (recorded && recorded.kind !== 'REAL_READ_ONLY_TOOL_NO_MODEL_INFERENCE') throw new Error('UNSUPPORTED_EVIDENCE_KIND');
const recordedLiteral = JSON.stringify(recorded).replaceAll('<', '\\u003c');
const html = `<!doctype html><meta charset="utf-8"><title>Cipher trace rendering fixture</title>
<link rel="stylesheet" href="/style.css"><main id="log"></main><pre id="result">PENDING</pre>
<script>
const $ = selector => document.querySelector(selector);
${source.slice(start, end)}
const checks = [];
function check(condition, name) { if (!condition) throw new Error(name); checks.push(name); }
try {
  const panel = ensureLiveTracePanel('browser-fixture');
  check(panel.open, 'live panel expands');
  check(!panel.querySelector('.trace-activity').open, 'execution details start collapsed');
  appendTraceEvent(panel, {kind:'progress.update', data:{message:'Checking the observed result.',status:'running'}});
  check(panel.querySelector('.trace-summary-copy').textContent === 'Checking the observed result.', 'live narrative updates');
  const text = '<img src=x onerror=alert(1)> observed evidence';
  const snapshot = {id:'browser-fixture', status:'completed', decisionSummary:'Evidence-based explanation: inspection returned; diagnosis remains unknown.', reasoning:{userFacingSummary:true}, events:[
    {kind:'model.reasoning_summary.completed',data:{text}},
    {kind:'tool.execution.completed',data:{tool:'cli_inspect',ok:true,result:{version:'fixture-version'}}},
    {kind:'turn.completed',data:{status:'completed'}}
  ]};
  renderTraceSnapshot(panel, snapshot);
  check(panel.querySelector('.trace-model-summary').textContent === text && !panel.querySelector('img'), 'summary renders as inert text');
  check(panel.querySelector('.trace-summary-copy').textContent === snapshot.decisionSummary, 'stored explanation reopens');
  const detail = panel.querySelector('.trace-activity');
  detail.querySelector('summary').click();
  check(detail.open, 'execution details expand');
  const tool = [...detail.querySelectorAll('.trace-event')].find(el => el.textContent.includes('cli_inspect'));
  tool.querySelector('summary').click();
  check(tool.open && tool.querySelector('pre').textContent.includes('fixture-version'), 'actual supplied tool details expand');
  const button = buildThinkingToggle();
  document.body.append(button);
  button.click();
  check(panel.hidden, 'visibility toggle hides trace');
  button.click();
  check(!panel.hidden && button.textContent.includes('thinking'), 'visibility toggle restores trace');
  if (${recordedLiteral}) {
    const recorded = ${recordedLiteral};
    panel.remove(); button.remove();
    const label = document.createElement('p');
    label.textContent = 'Cipher renderer qualification — recorded real read-only tool, no model inference';
    document.querySelector('#log').append(label);
    const observed = buildExecutionTracePanel(recorded.trace);
    observed.open = true;
    document.querySelector('#log').append(observed);
  }
  document.querySelector('#result').textContent = JSON.stringify({status:'PASS',passed:checks.length,checks});
} catch(error) {
  document.querySelector('#result').textContent = JSON.stringify({status:'FAIL',passed:checks.length,error:error.message});
}
</script>`;
const server = http.createServer((req, res) => {
  res.setHeader('Content-Type', req.url === '/style.css' ? 'text/css' : 'text/html; charset=utf-8');
  res.end(req.url === '/style.css' ? fs.readFileSync(path.join(root,'src/ui/style.css')) : html);
});
let browser;
try {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const args = ['--headless', '--disable-gpu', '--no-first-run', '--disable-extensions', `--user-data-dir=${profile}`, '--dump-dom', '--window-size=1280,900', `--screenshot=${path.join(result,'renderer.png')}`, '--virtual-time-budget=2000', `http://127.0.0.1:${server.address().port}/`];
  const stdout = fs.openSync(path.join(result,'dom.html'), 'w');
  const stderr = fs.openSync(path.join(result,'browser.log'), 'w');
  browser = spawn(edge, args, {windowsHide:true, stdio:['ignore', stdout, stderr]});
  const code = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => { browser.kill(); reject(new Error('BROWSER_DEADLINE_EXCEEDED')); }, 20000);
    browser.once('error', err => {clearTimeout(timer);reject(err);});
    browser.once('exit', value => {clearTimeout(timer);resolve(value);});
  }).finally(() => {fs.closeSync(stdout);fs.closeSync(stderr);});
  const dom = fs.readFileSync(path.join(result,'dom.html'),'utf8');
  const value = dom.match(/<pre id="result">([^<]*)<\/pre>/)?.[1];
  console.log(JSON.stringify({browserExit:code,evidence:result,result:value || 'NO_RESULT'}));
  if(code !== 0 || !value?.includes('"status":"PASS"')) process.exitCode=1;
} finally {
  server.close();
  // Preserve browser diagnostics. Only the temporary, owned profile is removed.
  if(browser?.exitCode !== null) fs.rmSync(profile,{recursive:true,force:true,maxRetries:3,retryDelay:100});
}
