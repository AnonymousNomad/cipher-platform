import { spawn } from 'node:child_process';
import fs from 'node:fs';
import crypto from 'node:crypto';
const EXE = 'E:/covert-engine-r7/covert-engine.exe';
const PORT = 8796;
const TOKEN_FILE = 'E:/CipherHome/state/gate-test-token.txt';
const token = crypto.randomBytes(24).toString('hex');
fs.writeFileSync(TOKEN_FILE, token, 'utf8');
const [, , modelFile, nglStr, ctxStr, outFile, batch, ubatch, askPrompt] = process.argv;
const args = ['serve', '--bind', '127.0.0.1', '--port', String(PORT), '--model', modelFile, '--ctx', ctxStr || '1024', '--threads', '4', '--device', 'vulkan', '--n-gpu-layers', nglStr, '--token-file', TOKEN_FILE];
if (batch) args.push('--batch', batch, '--ubatch', ubatch || '128');
const started = Date.now();
const child = spawn(EXE, args, { cwd: 'E:/covert-engine-r7', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
let log = ''; let keep = '';
const tap = (d) => { const s = d.toString(); log += s; if (log.length > 20000) log = log.slice(-20000); for (const l of s.split(/\r?\n/)) { if (/^\[covert-engine|admission|model_sha256|RESOURCE|warmup|READY|STARTUP_FAILED|ErrorOutOfDeviceMemory|allocateMemory|failed to allocate|compute buffer|CONTEXT_INIT|UNSUPPORTED/i.test(l) && keep.length < 7000) keep += l + '\n'; } };
child.stdout.on('data', tap); child.stderr.on('data', tap);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const verdict = { file: modelFile, ngl: nglStr, ctx: ctxStr, started: new Date().toISOString() };
let ready = false;
const deadline = started + 360000;
while (Date.now() < deadline) {
  await sleep(2500);
  if (child.exitCode !== null) { verdict.exitCode = child.exitCode; break; }
  try {
    const r = await fetch(`http://127.0.0.1:${PORT}/v1/system`, { headers: { Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(5000) });
    if (r.ok) { const s = await r.json(); const e = s.engine || {}; verdict.lifecycle = e.lifecycle; verdict.arch = e.arch_family; verdict.load_ms = e.load_ms; verdict.load_error = e.load_error || null; if (e.lifecycle === 'READY') { ready = true; break; } if (e.lifecycle === 'ERROR' || e.load_error) break; }
  } catch {}
}
if (ready && askPrompt) {
  const t0 = Date.now();
  try {
    const r = await fetch(`http://127.0.0.1:${PORT}/v1/chat`, { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: [{ role: 'user', content: askPrompt }], max_tokens: 24, stream: false }), signal: AbortSignal.timeout(240000) });
    const text = await r.text();
    verdict.ask_status = r.status;
    verdict.ask_ms = Date.now() - t0;
    verdict.ask_body = text.slice(0, 800);
  } catch (e) { verdict.ask_error = String(e.message || e).slice(0, 300); verdict.ask_ms = Date.now() - t0; }
}
verdict.elapsed_ms = Date.now() - started;
verdict.keep = keep.slice(0, 7000);
try { child.kill(); } catch {}
await sleep(1500);
try { if (child.exitCode === null) child.kill('SIGKILL'); } catch {}
if (outFile) fs.writeFileSync(outFile, JSON.stringify(verdict, null, 1));
console.log('VERDICT ' + JSON.stringify({ lifecycle: verdict.lifecycle, arch: verdict.arch, load_ms: verdict.load_ms, exitCode: verdict.exitCode, err: verdict.load_error, ask_status: verdict.ask_status, ask_ms: verdict.ask_ms, ask_body: verdict.ask_body, ask_error: verdict.ask_error, elapsed: verdict.elapsed_ms }).slice(0, 800));
console.log(keep.split('\n').filter(l => /admission|READY|warmup|UNSUPPORTED|STARTUP_FAILED|RESOURCE/.test(l)).slice(-6).join('\n').slice(0, 900));
process.exit(0);