import { R7Client } from '../src/r7-client.mjs';
const base = process.argv[2] || 'http://127.0.0.1:8790';
const client = new R7Client({ base, timeoutMs: 180000 });
const out = { base };
try {
  const sys = await client.system();
  out.system = { status: sys.status, ok: sys.ok, body: sys.body };
} catch (e) { out.systemError = String((e && e.message) || e); }
try {
  const r = await client.chat([{ role: 'user', content: 'Reply with the single word OK.' }], { maxTokens: 8, stream: false });
  out.chat = { status: r.status, ok: r.ok, body: r.body, wallMs: Math.round(r.wallMs) };
} catch (e) { out.chatError = String((e && e.message) || e); }
console.log(JSON.stringify(out, null, 2));