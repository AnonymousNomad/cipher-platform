import { spawn } from 'node:child_process';
import fs from 'node:fs';
import crypto from 'node:crypto';
const EXE = 'E:/covert-engine-r7/covert-engine.exe';
const PORT = 8796;
const TOKEN_FILE = 'E:/CipherHome/state/gate-test-token.txt';
const token = crypto.randomBytes(24).toString('hex');
fs.writeFileSync(TOKEN_FILE, token, 'utf8');
const [, , modelFile, ctxStr] = process.argv;
const args = ['serve', '--bind', '127.0.0.1', '--port', String(PORT), '--model', modelFile, '--ctx', ctxStr || '1024', '--threads', '4', '--device', 'vulkan', '--n-gpu-layers', '99', '--token-file', TOKEN_FILE];
const child = spawn(EXE, args, { cwd: 'E:/covert-engine-r7', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
let log = '';
const tap = (d) => { log += d.toString(); if (log.length > 5000) log = log.slice(-5000); };
child.stdout.on('data', tap); child.stderr.on('data', tap);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let verdict = { model: modelFile, started: new Date().toISOString() };
const deadline = Date.now() + 150000;
while (Date.now() < deadline) {
  await sleep(2000);
  if (child.exitCode !== null) { verdict.exitCode = child.exitCode; break; }
  try {
    const r = await fetch(`http://127.0.0.1:${PORT}/v1/system`, { headers: { Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(4000) });
    if (r.ok) { const s = await r.json(); const e = s.engine || {}; verdict.lifecycle = e.lifecycle; verdict.arch = e.arch_family; verdict.load_ms = e.load_ms; verdict.load_error = e.load_error || null; if (e.lifecycle === 'READY' || e.load_error || e.lifecycle === 'ERROR') break; }
  } catch {}
}
verdict.elapsed_ms = Date.now() - (Date.parse(verdict.started));
verdict.tail = log.slice(-600);
try { child.kill(); } catch {}
await sleep(1200);
try { if (child.exitCode === null) child.kill('SIGKILL'); } catch {}
fs.writeFileSync('E:/cipher-platform/evidence/r7-gate-vulkan-probe.json', JSON.stringify(verdict, null, 1));
console.log(JSON.stringify({ lifecycle: verdict.lifecycle, arch: verdict.arch, load_ms: verdict.load_ms, exitCode: verdict.exitCode, err: verdict.load_error }).slice(0, 500));
console.log(verdict.tail.split(/\r?\n/).filter(Boolean).slice(-4).join(' | ').slice(0, 700));
process.exit(0);