// CHAT PROBE - does the LIVE model actually work for a real turn?
//
// A swap that loads a model but cannot answer is not a working model. This
// sends a real governed turn through the resident and reports exactly what
// came back, including which model answered.

import fs from 'node:fs';

const BASE = process.env.CIPHER_API || 'http://127.0.0.1:8741';
const OPERATOR_TOKEN = process.env.CIPHER_OPERATOR_TOKEN
  || 'E:/CipherHome/state/http-auth/operator.token';

const message = process.argv.slice(2).join(' ') || 'Reply with exactly: FORGE OK';

const token = fs.readFileSync(OPERATOR_TOKEN, 'utf8').trim();
const s = await fetch(`${BASE}/api/session/start`, {
  method: 'POST',
  headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  body: '{}',
});
const cookie = (s.headers.getSetCookie?.() || []).map((c) => c.split(';')[0]).join('; ');
const { csrf } = await s.json();

const started = Date.now();
const r = await fetch(`${BASE}/api/chat`, {
  method: 'POST',
  headers: { Cookie: cookie, 'X-Cipher-CSRF': csrf, 'Content-Type': 'application/json' },
  body: JSON.stringify({ message }),
  signal: AbortSignal.timeout(10 * 60 * 1000),
});
const text = await r.text();
let body = null;
try { body = JSON.parse(text); } catch { body = { raw: text }; }

console.log(`  http ${r.status} in ${Math.round((Date.now() - started) / 1000)}s`);
console.log(`  state : ${body?.state}`);
console.log(`  model : ${body?.engine?.model ?? body?.model ?? '(not reported)'}`);
console.log(`  build : ${body?.engine?.build ?? body?.build ?? '(not reported)'}`);
console.log(`  reply : ${String(body?.reply ?? '').replace(/\s+/g, ' ').slice(0, 600)}`);
if (body?.failure) console.log(`  failure: ${JSON.stringify(body.failure).slice(0, 300)}`);
const evs = body?.execution_trace?.events || [];
const tools = evs.filter((e) => e.kind === 'tool.execution.started').map((e) => e.data?.tool);
if (tools.length) console.log(`  tools : ${tools.join(', ')}`);
process.exit(r.status === 200 ? 0 : 1);
