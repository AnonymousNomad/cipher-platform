// CIPHER PERFORMANCE BASELINE (real hardware, live daemon, real engine)
//
// Measures what the product actually costs on this laptop: turn latency for
// the deterministic tool path and for the model path, tool-call latency,
// engine throughput as reported by the engine itself, and RAM/VRAM before and
// after a sustained session (memory growth).
//
// Usage: node scripts/perf-baseline.mjs <baseUrl> <tokenFile> <outJson>

import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const baseUrl = process.argv[2] || 'http://127.0.0.1:8742';
const tokenFile = process.argv[3];
const outJson = process.argv[4] || 'C:\\NomadicLabs\\StorageIncidents\\perf-baseline.json';
const token = fs.readFileSync(tokenFile, 'utf8').trim();
const AUTH = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

const pct = (arr, p) => {
  if (!arr.length) return null;
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))];
};
const mean = (arr) => (arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : null);

function hostState() {
  const os = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
    "$o=Get-CimInstance Win32_OperatingSystem;$p=Get-Process -Name 'covert-engine-lfm3' -ErrorAction SilentlyContinue;" +
    "$d=@(); foreach($x in $p){$d+=$x.WorkingSet64}; [pscustomobject]@{free=[math]::Round($o.FreePhysicalMemory/1MB,2);engine=[math]::Round((($d|Measure-Object -Sum).Sum)/1MB,2)} | ConvertTo-Json -Compress"],
    { encoding: 'utf8', windowsHide: true });
  let vram = null;
  try {
    vram = execFileSync('nvidia-smi', ['--query-gpu=memory.used,memory.free', '--format=csv,noheader,nounits'],
      { encoding: 'utf8', windowsHide: true }).trim();
  } catch { /* nvidia-smi may be unavailable */ }
  return { ramFreeGiB: JSON.parse(os).free, engineWsMiB: JSON.parse(os).engine, vram };
}

async function turn(message) {
  const t0 = Date.now();
  const res = await fetch(`${baseUrl}/api/chat`, { method: 'POST', headers: AUTH, body: JSON.stringify({ message }) });
  const body = await res.json();
  return { ms: Date.now() - t0, body, status: res.status };
}

const report = { at: new Date().toISOString(), host: 'NEURO-MIRROR', baseUrl };

report.before = hostState();

// ---- 1. deterministic tool path -------------------------------------------
const toolTurns = [];
for (let i = 0; i < 10; i++) toolTurns.push(await turn('what apps are open'));
report.deterministic_tool_path = {
  n: toolTurns.length,
  all_200: toolTurns.every((t) => t.status === 200),
  intent: toolTurns[0]?.body?.intent,
  tool: toolTurns[0]?.body?.tool,
  latency_ms: { p50: pct(toolTurns.map((t) => t.ms), 50), p95: pct(toolTurns.map((t) => t.ms), 95), max: Math.max(...toolTurns.map((t) => t.ms)), mean: mean(toolTurns.map((t) => t.ms)) },
  reported_timing_ms: toolTurns[0]?.body?.execution_trace?.events?.find((e) => e.kind === 'tool.completed')?.data?.timing_ms ?? null,
};

// ---- 2. discord tool path (network-backed) ---------------------------------
const discordTurns = [];
for (let i = 0; i < 3; i++) discordTurns.push(await turn('inspect Discord server status'));
report.discord_tool_path = {
  n: discordTurns.length,
  all_200: discordTurns.every((t) => t.status === 200),
  tool: discordTurns[0]?.body?.tool,
  latency_ms: { p50: pct(discordTurns.map((t) => t.ms), 50), max: Math.max(...discordTurns.map((t) => t.ms)), mean: mean(discordTurns.map((t) => t.ms)) },
};

// ---- 3. model path ---------------------------------------------------------
const modelTurns = [];
for (let i = 0; i < 3; i++) modelTurns.push(await turn('In one short sentence, what is a compiler?'));
const last = modelTurns[modelTurns.length - 1]?.body ?? {};
report.model_path = {
  n: modelTurns.length,
  all_200: modelTurns.every((t) => t.status === 200),
  intent: last?.intent,
  latency_ms: { p50: pct(modelTurns.map((t) => t.ms), 50), max: Math.max(...modelTurns.map((t) => t.ms)), mean: mean(modelTurns.map((t) => t.ms)) },
  mark: last?.mark ?? null,
  engine_timings: last?.engine?.timings ?? null,
  usage: last?.mark?.usage ?? null,
  tokens_per_sec: last?.mark?.engine_timings?.tokens_per_sec ?? null,
  ttft_ms: last?.mark?.engine_timings?.ttft_ms ?? null,
};

// ---- 4. sustained session: memory growth -----------------------------------
const sustained = [];
for (let i = 0; i < 25; i++) {
  sustained.push(await turn('what apps are open'));
  if (i % 5 === 4) sustained.push({ ms: 0, mem: hostState() });
}
report.sustained_session = {
  turns: sustained.length,
  all_200: sustained.filter((t) => t.status !== undefined).every((t) => t.status === 200),
  latency_ms: { p50: pct(sustained.filter((t) => t.ms).map((t) => t.ms), 50), max: Math.max(...sustained.filter((t) => t.ms).map((t) => t.ms)) },
  memory_samples: sustained.filter((t) => t.mem).map((t) => t.mem),
};

report.after = hostState();
report.memory_growth = {
  ram_free_before: report.before.ramFreeGiB,
  ram_free_after: report.after.ramFreeGiB,
  engine_ws_before_mib: report.before.engineWsMiB,
  engine_ws_after_mib: report.after.engineWsMiB,
};

// ---- 5. engine truth -------------------------------------------------------
try {
  const r = await fetch(`${baseUrl}/api/engine`, { headers: { Authorization: `Bearer ${token}` } });
  report.engine_route = await r.json();
} catch (e) { report.engine_route = { error: String(e?.message || e) }; }

fs.writeFileSync(outJson, JSON.stringify(report, null, 2));
console.log(JSON.stringify({
  deterministic_tool_path: report.deterministic_tool_path,
  discord_tool_path: report.discord_tool_path,
  model_path: { ...report.model_path, mark: undefined },
  memory_growth: report.memory_growth,
  before: report.before, after: report.after,
}, null, 2));
console.log('WROTE ' + outJson);
