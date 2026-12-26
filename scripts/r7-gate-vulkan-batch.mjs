import { spawn } from 'node:child_process';
import fs from 'node:fs';
import crypto from 'node:crypto';
const EXE = 'E:/covert-engine-r7/covert-engine.exe';
const PORT = 8796;
const TOKEN_FILE = 'E:/CipherHome/state/gate-test-token.txt';
const token = crypto.randomBytes(24).toString('hex');
fs.writeFileSync(TOKEN_FILE, token, 'utf8');
const models = [
  { id: 'glm-4.7-flash-reap-23b-a3b', file: 'E:/models/glm-4.7-flash-reap/GLM-4.7-Flash-REAP-23B-A3B-UD-Q3_K_XL.gguf', budgetMs: 600000 },
  { id: 'gemma4-26b-a4b-uncensored-heretic', file: 'E:/models/gemma4-26b-a4b-uncensored-heretic/gemma-4-26B-A4B-it-ultra-uncensored-heretic-Q3_K_M.gguf', budgetMs: 600000 },
  { id: 'swift-qwen4-35b-a3b', file: 'E:/models/swift-qwen4-35b-a3b/Swift-Qwen4-35B-A3B-GSQ-RCO-IQ2_S.gguf', budgetMs: 480000 },
  { id: 'inkling-2-mini', file: 'E:/models/inkling-2-mini/Inkling-2-Mini-UD-IQ3_XXS.gguf', budgetMs: 480000 },
];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = [];
for (const m of models) {
  const args = ['serve', '--bind', '127.0.0.1', '--port', String(PORT), '--model', m.file, '--ctx', '1024', '--threads', '4', '--device', 'vulkan', '--n-gpu-layers', '99', '--token-file', TOKEN_FILE];
  const started = Date.now();
  const child = spawn(EXE, args, { cwd: 'E:/covert-engine-r7', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  const tap = (d) => { log += d.toString(); if (log.length > 6000) log = log.slice(-6000); };
  child.stdout.on('data', tap); child.stderr.on('data', tap);
  const verdict = { id: m.id, file: m.file };
  const deadline = started + m.budgetMs;
  while (Date.now() < deadline) {
    await sleep(2500);
    if (child.exitCode !== null) { verdict.exited = true; verdict.exitCode = child.exitCode; break; }
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/v1/system`, { headers: { Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(5000) });
      if (r.ok) { const s = await r.json(); const e = s.engine || {}; verdict.lifecycle = e.lifecycle; verdict.arch = e.arch_family; verdict.load_ms = e.load_ms; verdict.load_error = e.load_error || null; verdict.load_error_code = e.load_error_code || null; verdict.layers = e.layers ?? null; verdict.ngl = e.n_gpu_layers ?? null;
        if (e.lifecycle === 'READY' || e.lifecycle === 'ERROR' || e.load_error) break; }
    } catch {}
  }
  verdict.elapsed_ms = Date.now() - started;
  verdict.tail = log.slice(-700);
  try { child.kill(); } catch {}
  await sleep(1500);
  try { if (child.exitCode === null) child.kill('SIGKILL'); } catch {}
  out.push(verdict);
  fs.writeFileSync('E:/cipher-platform/evidence/r7-gate-vulkan-batch.json', JSON.stringify({ tested_at: new Date().toISOString(), results: out }, null, 1));
  console.log(JSON.stringify({ id: verdict.id, lifecycle: verdict.lifecycle, arch: verdict.arch, load_ms: verdict.load_ms, exit: verdict.exitCode, err: verdict.load_error, elapsed: verdict.elapsed_ms }).slice(0, 400));
}
console.log('DONE');
process.exit(0);