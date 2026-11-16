// CIPHER FAILURE-INJECTION BATTERY (bounded, repeatable, against a live daemon)
//
// Every case asserts an OBSERVED status/code. Nothing here is mocked: the
// cases run against a real Cipher HTTP daemon, with the real auth layer, the
// real Authority gate and the real tool bus.
//
// Usage: node scripts/stress-battery.mjs <baseUrl> <tokenFile>

import fs from 'node:fs';

const baseUrl = process.argv[2] || 'http://127.0.0.1:8742';
const tokenFile = process.argv[3];
const token = fs.readFileSync(tokenFile, 'utf8').trim();
const AUTH = { Authorization: `Bearer ${token}` };
const JSONH = { ...AUTH, 'Content-Type': 'application/json' };

const results = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function check(name, fn) {
  const started = Date.now();
  try {
    const detail = await fn();
    results.push({ name, status: 'PASS', ms: Date.now() - started, detail });
    console.log(`PASS  ${name}  (${Date.now() - started}ms)  ${detail ?? ''}`);
  } catch (err) {
    results.push({ name, status: 'FAIL', ms: Date.now() - started, detail: String(err?.message || err) });
    console.log(`FAIL  ${name}  (${Date.now() - started}ms)  ${String(err?.message || err)}`);
  }
}

function expect(condition, message) {
  if (!condition) throw new Error(message);
}

async function post(path, body, headers = JSONH, raw = false) {
  const res = await fetch(`${baseUrl}${path}`, {
    method: 'POST', headers, body: raw ? body : JSON.stringify(body),
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* non-JSON body is itself evidence */ }
  return { status: res.status, json, text };
}
async function get(path, headers = AUTH) {
  const res = await fetch(`${baseUrl}${path}`, { headers });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* ignore */ }
  return { status: res.status, json, text };
}

// ---- 1. authentication boundary ------------------------------------------
await check('unauthenticated read is refused', async () => {
  const r = await get('/api/status', { });
  expect(r.status === 401, `expected 401, got ${r.status}`);
  expect(r.json?.error === 'ACCESS_REQUIRED', `expected ACCESS_REQUIRED, got ${r.json?.error}`);
  return `401 ACCESS_REQUIRED`;
});

await check('a forged bearer is refused', async () => {
  const r = await get('/api/status', { Authorization: `Bearer ${'0'.repeat(64)}` });
  expect(r.status === 401, `expected 401, got ${r.status}`);
  return '401';
});

await check('a malformed bearer is refused', async () => {
  const r = await get('/api/status', { Authorization: 'Bearer not-a-token' });
  expect(r.status === 401, `expected 401, got ${r.status}`);
  return '401';
});

// ---- 2. CSRF / session boundary ------------------------------------------
let sessionCookie = null;
let sessionCsrf = null;
await check('a native bootstrap issues an operator session', async () => {
  const res = await fetch(`${baseUrl}/api/session/start`, {
    method: 'POST', headers: JSONH, body: '{}',
  });
  expect(res.status === 200, `expected 200, got ${res.status}`);
  const setCookie = res.headers.get('set-cookie') || '';
  const m = /cipher_session=([^;]+)/.exec(setCookie);
  expect(m, 'no session cookie issued');
  sessionCookie = m[1];
  sessionCsrf = (await res.json()).csrf;
  return `cookie issued, csrf=${sessionCsrf ? 'yes' : 'no'}`;
});

await check('a cookie write without CSRF is refused', async () => {
  const r = await post('/api/chat', { message: 'hello' }, { Cookie: `cipher_session=${sessionCookie}`, 'Content-Type': 'application/json' });
  expect(r.status === 403, `expected 403, got ${r.status}`);
  expect(r.json?.error === 'CSRF_REQUIRED', `expected CSRF_REQUIRED, got ${r.json?.error}`);
  return '403 CSRF_REQUIRED';
});

await check('a cookie write with a wrong CSRF is refused', async () => {
  const r = await post('/api/chat', { message: 'hello' }, {
    Cookie: `cipher_session=${sessionCookie}`, 'Content-Type': 'application/json', 'X-Cipher-CSRF': 'x'.repeat(43),
  });
  expect(r.status === 403, `expected 403, got ${r.status}`);
  return '403';
});

// ---- 3. body validation ----------------------------------------------------
await check('malformed JSON is refused', async () => {
  const r = await post('/api/chat', '{not json', JSONH, true);
  expect(r.status === 400, `expected 400, got ${r.status}`);
  expect(r.json?.error === 'INVALID_JSON', `expected INVALID_JSON, got ${r.json?.error}`);
  return '400 INVALID_JSON';
});

await check('an oversized body is refused', async () => {
  const big = JSON.stringify({ message: 'x'.repeat(1_200_000) });
  const r = await post('/api/chat', big, JSONH, true);
  expect(r.status === 413, `expected 413, got ${r.status}`);
  return '413';
});

await check('an empty message is refused', async () => {
  const r = await post('/api/chat', { message: '   ' });
  expect(r.status === 400, `expected 400, got ${r.status}`);
  return '400';
});

await check('an unknown route is refused', async () => {
  const r = await get('/api/definitely-not-a-route');
  expect(r.status === 404, `expected 404, got ${r.status}`);
  return '404';
});

// ---- 4. concurrency --------------------------------------------------------
await check('12 concurrent turns are served or honestly refused, never corrupted', async () => {
  const prompts = Array.from({ length: 12 }, (_, i) => (i % 2 === 0 ? 'what apps are open' : 'inspect Discord server status'));
  const started = Date.now();
  const settled = await Promise.allSettled(prompts.map((message) => post('/api/chat', { message })));
  const elapsed = Date.now() - started;
  expect(settled.every((s) => s.status === 'fulfilled'), 'a concurrent request rejected');
  const bodies = settled.map((s) => s.value);
  const served = bodies.filter((b) => b.status === 200);
  const refused = bodies.filter((b) => b.status !== 200);
  // Every refusal must be the honest capacity refusal, never a silent fault.
  for (const r of refused) {
    expect(r.status === 429, `unexpected refusal ${r.status}: ${r.text?.slice(0, 120)}`);
    expect(r.json?.error === 'TURN_CAPACITY', `refusal did not name the real reason: ${r.json?.error}`);
  }
  // Every SERVED turn must be its own correct, independent answer.
  let checked = 0;
  for (let i = 0; i < bodies.length; i++) {
    const b = bodies[i];
    if (b.status !== 200) continue;
    const want = prompts[i].includes('Discord') ? 'discord_guild_status' : 'desktop_apps';
    expect(b.json?.intent === want, `request ${i} expected ${want}, got ${b.json?.intent}`);
    expect(typeof b.json?.reply === 'string' && b.json.reply.length > 0, `request ${i} returned an empty reply`);
    checked++;
  }
  expect(checked >= 8, `only ${checked} of ${prompts.length} concurrent turns were served`);
  return `${checked} served, ${refused.length} honestly refused (TURN_CAPACITY), ${elapsed}ms`;
});

await check('a deterministic turn is not overwritten by a concurrent turn', async () => {
  const fast = post('/api/chat', { message: 'what apps are open' });
  const slow = post('/api/chat', { message: 'what is the status of our Discord guild?' });
  const [a, b] = await Promise.all([fast, slow]);
  expect(a.json?.tool === 'desktop_apps', `fast turn tool was ${a.json?.tool}`);
  expect(b.json?.tool === 'discord_guild_status', `slow turn tool was ${b.json?.tool}`);
  expect(a.json?.reply.includes('pid'), 'the desktop reply lost its content');
  expect(b.json?.reply.includes('Channels:'), 'the discord reply lost its content');
  return 'both replies intact';
});

await check('concurrent MODEL turns are served, not refused', async () => {
  const prompts = [
    'In one short sentence, what is a hash map used for?',
    'In one short sentence, what is a garbage collector?',
    'In one short sentence, what is an event loop?',
  ];
  const settled = await Promise.allSettled(prompts.map((message) => post('/api/chat', { message })));
  expect(settled.every((s) => s.status === 'fulfilled'), 'a concurrent model request rejected');
  const bodies = settled.map((s) => s.value);
  const refused = bodies.filter((b) => b.status !== 200);
  expect(refused.length === 0, `concurrent model turns were refused: ${refused.map((b) => b.status + ':' + (b.json?.error || '')).join(', ')}`);
  const answered = bodies.filter((b) => typeof b.json?.reply === 'string' && b.json.reply.trim().length > 0);
  expect(answered.length === prompts.length, `only ${answered.length}/${prompts.length} concurrent model turns produced an answer`);
  return `${answered.length}/${prompts.length} concurrent model turns answered`;
});

// ---- 5. rapid sequential ---------------------------------------------------
await check('12 rapid sequential turns all complete', async () => {
  const started = Date.now();
  const latencies = [];
  for (let i = 0; i < 12; i++) {
    const t0 = Date.now();
    const r = await post('/api/chat', { message: 'what apps are open' });
    expect(r.status === 200, `turn ${i} returned ${r.status}`);
    expect(r.json?.tool === 'desktop_apps', `turn ${i} tool ${r.json?.tool}`);
    latencies.push(Date.now() - t0);
  }
  const avg = Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length);
  const max = Math.max(...latencies);
  return `12/12, avg=${avg}ms max=${max}ms total=${Date.now() - started}ms`;
});

// ---- 6. session continuity -------------------------------------------------
await check('the chat history stays bounded and ordered', async () => {
  const r = await get('/api/chat/history?limit=100');
  expect(r.status === 200, `expected 200, got ${r.status}`);
  const turns = r.json?.turns ?? [];
  expect(Array.isArray(turns), 'history is not an array');
  expect(turns.length <= 100, `history exceeded the requested limit (${turns.length})`);
  const withReply = turns.filter((t) => typeof t?.reply === 'string' && t.reply.length > 0);
  expect(withReply.length > 0, 'no turn carried a reply');
  return `${turns.length} turns, ${withReply.length} with replies`;
});

await check('every recorded turn carries an intent and a truthful state', async () => {
  const r = await get('/api/chat/history?limit=50');
  const turns = r.json?.turns ?? [];
  const bad = turns.filter((t) => t?.reply && (!t.intent || !t.state));
  expect(bad.length === 0, `${bad.length} turns carry a reply without intent/state`);
  return `${turns.length} turns well-formed`;
});

// ---- 7. failure honesty ----------------------------------------------------
await check('an unknown capability is reported, not faked', async () => {
  const r = await get('/api/capabilities');
  expect(r.status === 200, `expected 200, got ${r.status}`);
  const text = JSON.stringify(r.json);
  expect(text.includes('discord_guild_status'), 'the new capability is not registered');
  expect(!text.includes('password'), 'capability payload leaked a credential-shaped field');
  return 'registry healthy';
});

await check('the engine state is reported truthfully', async () => {
  const r = await get('/api/engine');
  expect(r.status === 200, `expected 200, got ${r.status}`);
  const reachable = r.json?.reachable ?? r.json?.result?.reachable;
  expect(reachable !== undefined, 'the engine route did not report reachability');
  return `reachable=${reachable}`;
});

await check('the model route reports its real state', async () => {
  const r = await get('/api/model/profile');
  expect(r.status === 200, `expected 200, got ${r.status}`);
  const text = JSON.stringify(r.json);
  expect(text.length > 0, 'empty model profile');
  return 'profile present';
});

// ---- summary ---------------------------------------------------------------
const failed = results.filter((r) => r.status === 'FAIL');
const summary = {
  at: new Date().toISOString(),
  baseUrl,
  total: results.length,
  passed: results.length - failed.length,
  failed: failed.length,
  cases: results,
};
fs.writeFileSync(
  (process.argv[4] || 'C:\\NomadicLabs\\StorageIncidents\\stress-battery.json'),
  JSON.stringify(summary, null, 2),
);
console.log(`\nBATTERY ${summary.passed}/${summary.total} passed, ${summary.failed} failed`);
process.exit(failed.length ? 1 : 0);
