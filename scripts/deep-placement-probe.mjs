// THE DEEP TIER'S PLACEMENT - MEASURED, NOT ASSUMED.
//
// The 12B at Q3_K_M is 5.67 GiB of weights and the card has 6 GiB. It
// CANNOT be resident on the GPU: the weights alone nearly fill it, and the
// KV cache for a useful context needs gigabytes more. The honest answer is
// a CPU-hybrid deep reasoner, and the honest way to find the placement is
// to TRY the candidates and watch what the engine actually does.
//
// Each candidate is a real load against the real engine. The verdict is the
// engine's own log, not an inference:
//
//   LOADED    - the engine reported READY
//   OOM       - the engine could not place the model on the card
//   FAILED    - anything else, with the engine's own words
//
// The first candidate that LOADS wins, and the rest are not tried.
//
//   node scripts/deep-placement-probe.mjs

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync, spawn } from 'node:child_process';

const ENGINE = 'E:/covert-engine-gemma4-runtime/covert-engine-lfm3.exe';
const DLL = 'E:/covert-engine-gemma4-runtime/llama.dll';
const TOKEN = 'C:/Users/Grey_/AppData/Local/covert-engine/token';
const MODEL = 'E:/models/gemma4-12b/gemma4-v2-Q3_K_M.gguf';
const PORT = 8791;

const CANDIDATES = [
  { name: 'full GPU, embedding on the host, half context', n_gpu_layers: 99, cpu_tensor: 'per_layer_token_embd.weight', ctx: 2048 },
  { name: 'half the layers on the card, 4k context', n_gpu_layers: 24, cpu_tensor: 'per_layer_token_embd.weight', ctx: 4096 },
  { name: 'a third of the layers on the card, 4k context', n_gpu_layers: 16, cpu_tensor: 'per_layer_token_embd.weight', ctx: 4096 },
  { name: 'a quarter of the layers on the card, 4k context', n_gpu_layers: 12, cpu_tensor: 'per_layer_token_embd.weight', ctx: 4096 },
  { name: 'a quarter of the layers, 2k context', n_gpu_layers: 12, cpu_tensor: 'per_layer_token_embd.weight', ctx: 2048 },
  { name: 'a fifth of the layers, 2k context', n_gpu_layers: 10, cpu_tensor: 'per_layer_token_embd.weight', ctx: 2048 },
];

function portOpen() {
  const r = spawnSync('netstat.exe', ['-ano', '-p', 'TCP'], { encoding: 'utf8', timeout: 8000, windowsHide: true });
  return String(r.stdout || '').split(/\r?\n/).some((l) => l.includes(`:${PORT} `) && l.includes('LISTENING'));
}

function killPortHolder() {
  const r = spawnSync('netstat.exe', ['-ano', '-p', 'TCP'], { encoding: 'utf8', timeout: 8000, windowsHide: true });
  const line = String(r.stdout || '').split(/\r?\n/).find((l) => l.includes(`:${PORT} `) && l.includes('LISTENING'));
  if (!line) return false;
  const pid = Number(line.trim().split(/\s+/).pop());
  if (!Number.isFinite(pid) || pid <= 0) return false;
  execFileSync('taskkill.exe', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore', timeout: 15000 });
  return true;
}

async function probe() {
  const token = fs.readFileSync(TOKEN, 'utf8').trim();
  const r = await fetch(`http://127.0.0.1:${PORT}/v1/system`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(6000),
  });
  if (!r.ok) return { ok: false, reason: `http ${r.status}` };
  const j = await r.json();
  return { ok: true, model: j?.engine?.model?.file_name ?? null, arch: j?.engine?.model?.arch_family ?? null };
}

async function tryCandidate(c) {
  killPortHolder();
  await new Promise((r) => setTimeout(r, 2500));

  const args = [
    'serve', '--bind', '127.0.0.1', '--port', String(PORT),
    '--model', MODEL,
    '--ctx', String(c.ctx),
    '--threads', '8',
    '--chunk', '256',
    '--device', 'vulkan',
    '--n-gpu-layers', String(c.n_gpu_layers),
    '--token-file', TOKEN,
  ];
  if (c.cpu_tensor) args.push('--cpu-tensor', c.cpu_tensor);
  args.push('--llama-dll', DLL);

  console.log(`\n=== ${c.name} ===`);
  console.log(`  n_gpu_layers=${c.n_gpu_layers}  ctx=${c.ctx}  cpu_tensor=${c.cpu_tensor || '(none)'}`);

  const started = Date.now();
  const child = spawn(ENGINE, args, {
    cwd: path.dirname(ENGINE),
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let out = '';
  child.stdout.on('data', (d) => { out += d; });
  child.stderr.on('data', (d) => { out += d; });

  let verdict = null;
  let loadMs = null;
  while (Date.now() - started < 12 * 60 * 1000) {
    await new Promise((r) => setTimeout(r, 4000));
    if (child.exitCode !== null) break;
    const m = /\[covert-engine-lfm3\] READY arch=(\S+).*load_ms=(\d+)/.exec(out);
    if (m) { verdict = 'LOADED'; loadMs = Number(m[2]); break; }
    if (/OOM|out of memory|failed to allocate|buffer allocation failed/i.test(out)) { verdict = 'OOM'; break; }
    if (/STARTUP_FAILED|BIND_FAILED/i.test(out)) { verdict = 'FAILED'; break; }
  }
  if (!verdict) verdict = child.exitCode !== null ? 'FAILED' : 'TIMEOUT';

  const tail = out.split(/\r?\n/).filter((l) => /ERROR|error|OutOfMemory|failed|FAILED|OOM/i.test(l)).slice(-6);
  console.log(`  verdict : ${verdict}${loadMs ? `  (load_ms=${loadMs})` : ''}`);
  for (const l of tail) console.log(`    ${l.slice(0, 190)}`);

  if (verdict === 'LOADED') {
    const p = await probe();
    console.log(`  serving : ${JSON.stringify(p)}`);
  }
  killPortHolder();
  await new Promise((r) => setTimeout(r, 2000));
  return { ...c, verdict, load_ms: loadMs };
}

console.log('=== THE DEEP TIER\'S PLACEMENT ===');
console.log(`  model : ${MODEL}`);
console.log(`  size  : ${(fs.statSync(MODEL).size / 1e9).toFixed(2)} GB`);
console.log(`  card  : 6144 MiB - the model cannot be resident on it`);

const results = [];
for (const c of CANDIDATES) {
  const r = await tryCandidate(c);
  results.push(r);
  if (r.verdict === 'LOADED') {
    console.log(`\n=== PLACEMENT FOUND ===`);
    console.log(`  n_gpu_layers : ${r.n_gpu_layers}`);
    console.log(`  cpu_tensor   : ${r.cpu_tensor || '(none)'}`);
    console.log(`  ctx          : ${r.ctx}`);
    console.log(`  load_ms      : ${r.load_ms}`);
    break;
  }
}
fs.writeFileSync('E:/CipherHome/state/deep-placement.json', JSON.stringify({ results, found_at: new Date().toISOString() }, null, 2));
console.log('\n  written to E:/CipherHome/state/deep-placement.json');
