// CERTIFY THE DEEP TIER AS SOON AS IT IS LOADED.
//
// The 12B takes many minutes to load on this card, and it must be certified
// against the LIVE engine - that is the whole point of a tier being
// certified. So: wait for the engine to report the 12B, then run the same
// battery every other tier was measured with.
//
//   node scripts/certify-when-loaded.mjs

import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const BASE = 'http://127.0.0.1:8741';
const ENGINE = 'http://127.0.0.1:8788';
const TOKEN_FILE = 'E:/CipherHome/state/http-auth/operator.token';
const DEEP = 'gemma4-v2-Q3_K_M.gguf';

async function engineModel() {
  try {
    const token = fs.readFileSync('C:/Users/Grey_/AppData/Local/covert-engine/token', 'utf8').trim();
    const r = await fetch(`${ENGINE}/v1/models`, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) return null;
    const j = await r.json();
    return j?.loaded?.file_name ?? null;
  } catch { return null; }
}

console.log(`=== waiting for the deep tier to be loaded ===`);
const started = Date.now();
let loaded = null;
while (Date.now() - started < 40 * 60 * 1000) {
  await new Promise((r) => setTimeout(r, 15000));
  loaded = await engineModel();
  if (loaded && loaded.includes('gemma4-v2')) { console.log(`  loaded after ~${Math.round((Date.now() - started) / 1000)}s: ${loaded}`); break; }
  const s = Math.round((Date.now() - started) / 1000);
  if (s % 120 < 15) console.log(`  ...${s}s  ${loaded || 'still loading'}`);
}
if (!loaded || !loaded.includes('gemma4-v2')) {
  console.log('  the deep tier never reported as loaded - the certification is not run against a model that is not there.');
  process.exit(1);
}

console.log('\n=== RUNNING THE BATTERY AGAINST THE LIVE 12B ===');
const out = execFileSync('E:/nodejs/node-v26.4.0-win-x64/node.exe', ['scripts/certify-tier.mjs', 'cipher-deep'], {
  cwd: 'E:/pc-manager',
  encoding: 'utf8',
  timeout: 30 * 60 * 1000,
  maxBuffer: 8 * 1024 * 1024,
});
console.log(out);
