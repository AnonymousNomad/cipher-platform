// MODEL SWAP - the proof.
//
// Swapping is the headline claim of a three-model roster: change the brain
// without taking the platform down. This script proves it against the LIVE
// engine, and it proves the DAEMON SURVIVED - because the daemon is what
// holds the authority, the memory and the operator's session.
//
//   node scripts/roster-swap.mjs <tier-id>

import fs from 'node:fs';

const BASE = process.env.CIPHER_API || 'http://127.0.0.1:8741';
const ENGINE = process.env.CIPHER_ENGINE || 'http://127.0.0.1:8788';
const TOKEN_FILE = process.env.CIPHER_ENGINE_TOKEN
  || 'C:/Users/Grey_/AppData/Local/covert-engine/token';
const OPERATOR_TOKEN = process.env.CIPHER_OPERATOR_TOKEN
  || 'E:/CipherHome/state/http-auth/operator.token';

const tierId = process.argv[2] || 'cipher-forge';

async function session() {
  const token = fs.readFileSync(OPERATOR_TOKEN, 'utf8').trim();
  const r = await fetch(`${BASE}/api/session/start`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: '{}',
  });
  if (!r.ok) throw new Error(`session/start failed: ${r.status}`);
  const cookie = (r.headers.getSetCookie?.() || []).map((c) => c.split(';')[0]).join('; ');
  return { cookie, csrf: (await r.json()).csrf };
}

async function api(sess, method, p, payload) {
  const r = await fetch(`${BASE}${p}`, {
    method,
    headers: { Cookie: sess.cookie, 'X-Cipher-CSRF': sess.csrf, 'Content-Type': 'application/json' },
    body: payload === undefined ? undefined : JSON.stringify(payload),
  });
  const text = await r.text();
  let body = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = { raw: text }; }
  return { status: r.status, body };
}

async function engineIdentity() {
  try {
    const token = fs.readFileSync(TOKEN_FILE, 'utf8').trim();
    const r = await fetch(`${ENGINE}/v1/system`, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) return { ok: false, reason: `http ${r.status}` };
    const j = await r.json();
    return { ok: true, model: j.model, arch: j.arch_family, phase: j.phase ?? j.session_phase ?? null };
  } catch (e) {
    return { ok: false, reason: String(e?.message || e).slice(0, 80) };
  }
}

const sess = await session();

console.log('\n=== THE ROSTER ===');
const roster = await api(sess, 'GET', '/api/models');
if (roster.status !== 200) {
  console.log('  FAILED to read the roster:', JSON.stringify(roster.body).slice(0, 300));
  process.exit(1);
}
for (const t of roster.body.tiers) {
  console.log(`  ${t.active ? '*' : ' '} ${t.label.padEnd(13)} ${String(t.arch).padEnd(7)} ${t.quant.padEnd(9)} `
    + `${(t.bytes_on_disk / 1e9).toFixed(2)} GB  ${t.verification.padEnd(9)} ${t.present ? 'on disk' : 'MISSING'}`);
}
console.log(`  live model: ${roster.body.live_model}`);
console.log(`  considered but not offered:`);
for (const c of roster.body.considered) console.log(`    - ${c.label}: ${c.excluded_because}`);

const before = await engineIdentity();
console.log(`\n=== BEFORE THE SWAP ===`);
console.log(`  engine: ${JSON.stringify(before)}`);
console.log(`  daemon: alive (the roster route answered)`);

console.log(`\n=== SWAP TO "${tierId}" ===`);
const swap = await api(sess, 'POST', '/api/models/swap', { tier_id: tierId });
console.log(`  http ${swap.status}: ${JSON.stringify(swap.body).slice(0, 400)}`);
if (swap.status !== 202) {
  console.log('  THE SWAP WAS REFUSED - and that refusal is the honest answer.');
  process.exit(1);
}

// The engine reloads. Watch for the new model.
const started = Date.now();
let identity = null;
while (Date.now() - started < 12 * 60 * 1000) {
  await new Promise((r) => setTimeout(r, 5000));
  identity = await engineIdentity();
  const secs = Math.round((Date.now() - started) / 1000);
  if (identity.ok && identity.model && String(identity.model).includes(tierId === 'cipher-forge' ? 'Qwen' : 'gemma')) {
    console.log(`  the engine is serving the new model after ~${secs}s: ${identity.model}`);
    break;
  }
  if (secs % 30 < 5) console.log(`  ...${secs}s  ${JSON.stringify(identity)}`);
}

// THE CRITICAL CHECK: the daemon must still be alive and the roster must
// still answer. A swap that took the platform down is not a swap.
console.log(`\n=== AFTER THE SWAP ===`);
const stillUp = await api(sess, 'GET', '/api/models');
console.log(`  daemon alive: ${stillUp.status === 200}`);
console.log(`  engine: ${JSON.stringify(identity)}`);
const rosterAfter = stillUp.body;
console.log(`  active tier now: ${rosterAfter?.active_tier}`);
console.log(`  live model now : ${rosterAfter?.live_model}`);
console.log(`  live ctx now   : ${rosterAfter?.live_ctx}`);
console.log(`  swap history   : ${(rosterAfter?.history || []).length} entries`);

const ok = stillUp.status === 200
  && rosterAfter?.active_tier === tierId
  && String(rosterAfter?.live_model || '').includes('Qwen');
console.log(ok ? '\n  SWAP PROVEN: the brain changed and the platform stayed up.'
  : '\n  SWAP NOT PROVEN - see the numbers above.');
process.exit(ok ? 0 : 1);
