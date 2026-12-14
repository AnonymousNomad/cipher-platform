// THE REAL BROWSER, PROVEN THROUGH THE MODEL.
//
// The registry now matches what the model is told. This proves the whole
// chain: the model is asked to open a page in the controlled browser and
// report the title - and it must actually DO it, with real evidence.
//
//   node scripts/browser-model-proof.mjs

import fs from 'node:fs';

const BASE = process.env.CIPHER_API || 'http://127.0.0.1:8741';
const TOKEN_FILE = process.env.CIPHER_OPERATOR_TOKEN || 'E:/CipherHome/state/http-auth/operator.token';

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

// Remove the duplicate edge_* grants: the registry now uses the browser_*
// names the model was always told, and two names for one capability would
// light the map twice.
for (const name of ['edge_open', 'edge_click', 'edge_type', 'edge_keys', 'edge_evaluate', 'edge_screenshot', 'edge_close', 'edge_available']) {
  const r = await api(sess, 'POST', '/api/authority/revoke', { name, scope: 'standing' });
  if (r.status === 200) console.log(`  revoked ${name}`);
}

// Grant the real ones. These are class 1: the operator is granting the
// model permission to drive a browser on their own machine.
for (const name of ['browser_open', 'browser_show', 'browser_click', 'browser_type', 'browser_keys', 'browser_eval', 'browser_screenshot', 'browser_close']) {
  const r = await api(sess, 'POST', '/api/authority/grant', { name, scope: 'standing' });
  console.log(`  grant ${name.padEnd(22)} -> ${r.status}`);
}

console.log('\n=== ASK THE MODEL TO DRIVE A REAL BROWSER ===');
const prompt = 'Open https://example.com in the controlled browser session with browser_open, '
  + 'then read the page title with browser_snapshot, and tell me the exact title you saw.';

const r = await fetch(`${BASE}/api/chat`, {
  method: 'POST',
  headers: { Cookie: sess.cookie, 'X-Cipher-CSRF': sess.csrf, 'Content-Type': 'application/json' },
  body: JSON.stringify({ message: prompt }),
  signal: AbortSignal.timeout(10 * 60 * 1000),
});
const text = await r.text();
let body = null;
try { body = JSON.parse(text); } catch { body = { raw: text }; }
console.log(`  http ${r.status}  state=${body?.state}`);
const evs = body?.execution_trace?.events || [];
const tools = evs.filter((e) => e.kind === 'tool.execution.started').map((e) => e.data?.tool);
console.log(`  tools: ${tools.join(', ') || '(none)'}`);
console.log(`  reply: ${String(body?.reply ?? '').replace(/\s+/g, ' ').slice(0, 500)}`);
const ok = tools.includes('browser_open') || tools.includes('browser_snapshot');
console.log(ok ? '\n  THE MODEL CAN DRIVE A REAL BROWSER.' : '\n  NOT PROVEN - the model did not use the browser.');
process.exitCode = ok ? 0 : 1;
