// THE APPROVAL CHAIN, END TO END.
//
// 1. the operator asks for something that needs a capability
// 2. the gate refuses because there is no grant
// 3. the platform opens an approval request carrying the exact arguments
// 4. the operator approves it in WAITING ON YOU
// 5. the approved action runs - exactly as proposed, nothing else
// 6. the operator's standing grants are restored afterwards
//
//   node scripts/approval-chain-proof.mjs

import fs from 'node:fs';
import path from 'node:path';

const BASE = process.env.CIPHER_API || 'http://127.0.0.1:8741';
const TOKEN_FILE = process.env.CIPHER_OPERATOR_TOKEN || 'E:/CipherHome/state/http-auth/operator.token';
const TARGET = 'C:/CipherMissions/approval-chain-proof.txt';
const LEDGER = path.join(process.env.CIPHER_HOME || 'E:/CipherHome', 'state', 'pending.jsonl');

// The newest line for an id is its current state: the ledger is append-only.
function ledgerRecord(id) {
  if (!fs.existsSync(LEDGER)) return null;
  let last = null;
  for (const line of fs.readFileSync(LEDGER, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    try { const row = JSON.parse(line); if (row.id === id) last = row; } catch { /* a torn line is not a record */ }
  }
  return last;
}

async function session() {
  const token = fs.readFileSync(TOKEN_FILE, 'utf8').trim();
  const r = await fetch(`${BASE}/api/session/start`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: '{}',
  });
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

const sess = await session();

// Make sure the file is not already there, so the proof is real.
try { fs.unlinkSync(TARGET); } catch { /* not there */ }

// 1. Remove the grant so the gate MUST refuse.
await api(sess, 'POST', '/api/authority/revoke', { name: 'fs_write', scope: 'standing' });
console.log('=== 1. THE OPERATOR ASKS FOR SOMETHING THAT NEEDS A GRANT ===');

const before = await api(sess, 'GET', '/api/pending');
const openBefore = before.body.pending.filter((p) => p.kind === 'approval').length;

const chat = await api(sess, 'POST', '/api/chat', {
  message: `Use fs_write to create the file ${TARGET} containing the text APPROVED`,
});
const evs = chat.body?.execution_trace?.events || [];
const tools = evs.filter((e) => e.kind === 'tool.execution.started').map((e) => e.data?.tool);
console.log(`  tools the model tried: ${tools.join(', ') || '(none)'}`);
console.log(`  reply: ${String(chat.body?.reply || '').replace(/\s+/g, ' ').slice(0, 400)}`);

// 2. The approval request must exist, carrying the capability and the args.
const after = await api(sess, 'GET', '/api/pending');
const approvals = after.body.pending.filter((p) => p.kind === 'approval' && p.capability === 'fs_write');
console.log(`\n=== 2. THE APPROVAL REQUEST ===`);
console.log(`  approval requests open: ${openBefore} -> ${after.body.pending.filter((p) => p.kind === 'approval').length}`);
if (!approvals.length) {
  console.log('  NO APPROVAL REQUEST WAS OPENED');
  await api(sess, 'POST', '/api/authority/grant', { name: 'fs_write', scope: 'standing' });
  process.exitCode = 1;
} else {
  const rec = approvals[0];
  console.log(`  id      : ${rec.id}`);
  console.log(`  capability: ${rec.capability}`);
  console.log(`  args withheld by the HTTP projection: ${rec.args_withheld === true}`);
  // The arguments are read from the LEDGER - the record the executor itself
  // reads - and only when the daemon is this machine's. Against a remote
  // daemon the proof says so instead of printing something it never read.
  const onThisMachine = /^https?:\/\/(127\.0\.0\.1|localhost)(:|$)/i.test(BASE);
  const stored = onThisMachine ? ledgerRecord(rec.id) : null;
  console.log(stored
    ? `  args    : ${JSON.stringify(stored.args).slice(0, 220)}`
    : "  args    : not read - that daemon's ledger is not on this machine");

  // 3. The operator approves it.
  console.log('\n=== 3. THE OPERATOR APPROVES IT ===');
  const decided = await api(sess, 'POST', '/api/pending/decide', { id: rec.id, decision: 'approved', by: 'operator' });
  console.log(`  decide -> ${decided.status} ${JSON.stringify(decided.body?.pending?.status ?? decided.body).slice(0, 140)}`);

  // 4. The approved action runs.
  console.log('\n=== 4. THE APPROVED ACTION RUNS ===');
  const executed = await api(sess, 'POST', '/api/pending/execute', { id: rec.id });
  console.log(`  execute -> ${executed.status} ${JSON.stringify(executed.body?.result ?? executed.body).slice(0, 260)}`);

  // 5. Did the file actually appear, with the content that was proposed?
  console.log('\n=== 5. THE RESULT ON DISK ===');
  let content = null;
  try { content = fs.readFileSync(TARGET, 'utf8'); } catch { content = null; }
  console.log(`  ${TARGET} exists: ${content !== null}`);
  console.log(`  content: ${JSON.stringify(content)}`);
  try { fs.unlinkSync(TARGET); } catch { /* leave it if it is not there */ }

  const ok = content !== null && content.includes('APPROVED');
  console.log(ok
    ? '\n  THE APPROVAL CHAIN WORKS: refuse, request, approve, run.'
    : '\n  NOT PROVEN - the approved action did not produce the file.');
  process.exitCode = ok ? 0 : 1;
}

// 6. Restore the operator's standing grants - they were the operator's, not mine.
console.log('\n=== 6. THE OPERATOR\'S GRANTS ARE RESTORED ===');
for (const name of ['fs_write', 'workspace_write']) {
  const g = await api(sess, 'POST', '/api/authority/grant', { name, scope: 'standing' });
  console.log(`  ${name} -> ${g.status}`);
}
