// Engine keeper — get the CERTIFIED engine's model loaded on this machine.
//
// The certified engine refuses to load its model when
//     weights + kv + reserve > available_ram_at_that_instant
// and the reserve is a fixed policy (max(1 GiB, total/16)). On a 16 GiB
// machine with the operator's own applications resident, the headroom is
// marginal and the check is a ONE-SHOT SNAPSHOT.
//
// So the engine is restarted until the snapshot lands in a moment when
// there is enough headroom. Nothing is weakened: the same certified binary,
// the same model, the same admission policy — only the timing changes.
//
//   node scripts/cipher-workshop/engine-keeper.mjs [--attempts 40] [--timeout 600000]

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');

const argv = process.argv.slice(2);
const argOf = (f) => { const i = argv.indexOf(f); return i >= 0 ? Number(argv[i + 1]) : null; };
const ATTEMPTS = argOf('--attempts') || 40;
const DEADLINE = argOf('--timeout') || 600000;

const { verifyCertifiedEngine } = await import('../../src/engine/certified-gate.mjs');
const { health } = await import('../../src/engine/covert-client.mjs');
const { startSupervisor, stopSupervisor, supervisorState } = await import('../../src/engine/supervisor.mjs');

const EXE = 'E:\\covert-engine-first-inference\\certified\\covert-engine-afc9898d86ce.exe';
const MODEL = 'E:/models/lfm2.5-1.2b-instruct/LFM2.5-1.2B-Instruct-Q8_0.gguf';
const TOKENIZER = 'E:/covert-engine/out/lfm2_1.2b/tokenizer.json';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function killEngine() {
  // Kill whatever holds the engine port, by PID.
  const probe = spawn('netstat.exe', ['-ano', '-p', 'TCP'], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
  let out = '';
  probe.stdout.on('data', (c) => { out += c.toString(); });
  probe.on('exit', () => {
    const m = out.split(/\r?\n/).find((l) => /:8788\s+\S+\s+LISTENING\s+(\d+)/.test(l));
    const pid = m && m.match(/LISTENING\s+(\d+)/)?.[1];
    if (pid) { try { spawn('taskkill.exe', ['/PID', pid, '/T', '/F'], { windowsHide: true, stdio: 'ignore' }); } catch { /* gone */ } }
  });
}

const attempts = [];
const deadline = Date.now() + DEADLINE;

// The supervisor owns the engine lifecycle: it starts the certified artifact
// when the port is free and recycles a wedged one.
startSupervisor();

for (let i = 1; i <= ATTEMPTS && Date.now() < deadline; i++) {
  const free = os.freemem();
  let gate = await verifyCertifiedEngine();
  let sys = null;
  if (gate.certified) {
    sys = (await health()).system;
    if (sys?.engine?.model_loaded === true) {
      console.log(`READY after ${i} attempt(s) — free ${(free / 1073741824).toFixed(2)} GB, load_ms ${sys.engine.load_ms}`);
      attempts.push({ attempt: i, outcome: 'ready', free_gb: +(free / 1073741824).toFixed(2) });
      fs.writeFileSync(path.join(ROOT, 'artifacts', 'cipher-workshop', 'engine-keeper.json'),
        JSON.stringify({ at: new Date().toISOString(), attempts, verdict: 'READY' }, null, 2), 'utf8');
      process.exit(0);
    }
  }
  const err = sys?.engine?.load_error || gate.reason || 'unknown';
  attempts.push({ attempt: i, outcome: 'not_ready', free_gb: +(free / 1073741824).toFixed(2), error: String(err).slice(0, 160) });
  console.log(`attempt ${i}: free ${(free / 1073741824).toFixed(2)} GB — ${String(err).slice(0, 110)}`);

  // Do NOT kill the engine here. The supervisor already recycles a wedged
  // engine after its grace period, and killing it every few seconds prevents
  // it from ever finishing its bind. This loop only OBSERVES and records.
  await sleep(6000);
}

fs.mkdirSync(path.join(ROOT, 'artifacts', 'cipher-workshop'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'artifacts', 'cipher-workshop', 'engine-keeper.json'),
  JSON.stringify({ at: new Date().toISOString(), attempts, verdict: 'NOT_READY' }, null, 2), 'utf8');
console.log(`\nnot ready after ${attempts.length} attempts — free RAM never covered the admission policy`);
process.exit(2);
