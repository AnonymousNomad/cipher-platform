// Cache probe: measures real prompt-prefix reuse on the live certified engine.
// Read-only toward the engine (ordinary /v1/chat requests); writes only scratch.
// The install token is read from disk and NEVER printed or logged.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const TOKEN_FILE = process.env.COVERT_ENGINE_TOKEN_FILE
  || path.join(process.env.LOCALAPPDATA || '', 'covert-engine', 'token');
const BASE = process.env.COVERT_BASE || 'http://127.0.0.1:8788';
const SCRATCH = fs.mkdtempSync(path.join(os.tmpdir(), 'cache-probe-'));

function token() {
  try {
    const t = fs.readFileSync(TOKEN_FILE, 'utf8').trim();
    return t.length > 0 ? t : null;
  } catch {
    return null;
  }
}

async function get(pathname) {
  const started = Date.now();
  const r = await fetch(BASE + pathname, { headers: { authorization: 'Bearer ' + token() } });
  const text = await r.text();
  let json = null;
  try { json = JSON.parse(text); } catch { json = null; }
  return { status: r.status, wall_ms: Date.now() - started, json, text };
}

async function chat(messages) {
  const started = Date.now();
  const r = await fetch(BASE + '/v1/chat', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: 'Bearer ' + token(),
      'x-cipher-probe': 'cache',
    },
    body: JSON.stringify({ messages }),
  });
  const text = await r.text();
  let json = null;
  try { json = JSON.parse(text); } catch { json = null; }
  return { status: r.status, wall_ms: Date.now() - started, json, text };
}

export { get, chat, SCRATCH, BASE };


// ---------- measurement ----------
const pad = Array.from({ length: 1200 }, (_, i) => 'token' + i).join(' ');
const PREFIX = 'You are a cache measurement probe. Answer with one word.\n\nContext:\n' + pad + '\n\nQuestion: what is 2 + 2? Answer with the number only.';

function stateOf(j) {
  return (j && j.state && typeof j.state === 'object') ? j.state : null;
}

async function main() {
  const tok = token();
  if (!tok) {
    console.log(JSON.stringify({ ok: false, error: 'NO_INSTALL_TOKEN' }));
    process.exit(2);
  }
  const sys = await get('/v1/system');
  const mem = (sys.json && sys.json.memory) || {};
  const caps = (sys.json && sys.json.capabilities) || {};
  console.log(JSON.stringify({
    stage: 'capabilities',
    thinking_streaming: caps.thinking_streaming,
    reasoning_summary: caps.reasoning_summary,
    state_bytes_measured: mem.state_bytes_measured,
  }));

  const turns = [];
  for (const label of ['turn1', 'turn2']) {
    const body = {
      messages: [
        { role: 'system', content: PREFIX },
        { role: 'user', content: 'what is 2 + 2?' },
      ],
      max_tokens: 8,
      temperature: 0,
    };
    const r = await chat(body);
    const st = stateOf(r.json) || {};
    const usage = (r.json && r.json.usage) || {};
    turns.push({
      label,
      http: r.status,
      wall_ms: r.wall_ms,
      prompt_tokens: usage.prompt_tokens,
      reused_tokens: st.reused_tokens,
      path: st.path,
      lookup: st.lookup,
      cache_mode: st.cache_mode,
      state_digest: st.state_digest,
      state_bytes: st.state_bytes,
      reply: String((r.json && (r.json.reply || r.json.text)) || '').slice(0, 40),
    });
  }
  console.log(JSON.stringify({ stage: 'turns', turns }, null, 2));
}

main().catch((e) => {
  console.log(JSON.stringify({ ok: false, error: String(e && e.message || e) }));
  process.exit(1);
});
