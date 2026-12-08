/**
 * Runs the four confirmations the interim r7 contract is waiting on.
 *
 * Writes the full evidence to evidence/contract-confirmation.json and prints a
 * compact summary. The install token is never printed, logged or written.
 */

import { R7Client } from '../src/r7-client.mjs';
import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const client = new R7Client();
const prompt = [{ role: 'user', content: 'Reply with exactly one word: READY' }];

const report = { at: new Date().toISOString(), base: client.base, checks: {} };

async function check(name, fn) {
  const started = performance.now();
  try {
    const value = await fn();
    report.checks[name] = { ok: true, wallMs: Math.round(performance.now() - started), ...value };
  } catch (err) {
    report.checks[name] = {
      ok: false,
      wallMs: Math.round(performance.now() - started),
      error: String(err && err.message ? err.message : err)
    };
  }
}

function summarise(label, r) {
  const b = r.body || {};
  return {
    label,
    status: r.status,
    wallMs: Math.round(r.wallMs),
    content: b.choices && b.choices[0] && b.choices[0].message ? b.choices[0].message.content : null,
    timings: b.timings ?? null,
    usage: b.usage ?? null,
    reusedTokens: b.engine && b.engine.state ? b.engine.state.reused_tokens : null,
    stateLookup: b.engine && b.engine.state ? b.engine.state.lookup : null
  };
}

await check('system', async () => {
  const r = await client.system();
  return { status: r.status, httpOk: r.ok, body: r.body };
});

await check('buffered_turn', async () => {
  const r = await client.chat(prompt, { maxTokens: 16, stream: false });
  return { status: r.status, httpOk: r.ok, wallMs: Math.round(r.wallMs), body: r.body };
});

await check('streamed_turn', async () => {
  const r = await client.chat(prompt, { maxTokens: 16, stream: true });
  return {
    status: r.status,
    httpOk: r.ok,
    firstChunkMs: r.firstChunkMs === null ? null : Math.round(r.firstChunkMs),
    wallMs: Math.round(r.wallMs),
    eventCount: r.events ? r.events.length : 0,
    events: r.events ?? null,
    body: r.body ?? null
  };
});

await check('concurrent_second_request', async () => {
  const [a, b] = await Promise.all([
    client.chat(prompt, { maxTokens: 48, stream: false }),
    client.chat(prompt, { maxTokens: 48, stream: false })
  ]);
  return {
    a: { status: a.status, wallMs: Math.round(a.wallMs), error: a.body && a.body.error ? a.body.error : null },
    b: { status: b.status, wallMs: Math.round(b.wallMs), error: b.body && b.body.error ? b.body.error : null }
  };
});

await check('repeat_prompt_probe', async () => {
  const p1 = [{ role: 'user', content: 'Reply with exactly one word: READY' }];
  const p2 = [{ role: 'user', content: 'Reply with exactly one word: GREEN' }];
  const turns = [];
  turns.push(summarise('p1_a', await client.chat(p1, { maxTokens: 16, stream: false })));
  turns.push(summarise('p1_b', await client.chat(p1, { maxTokens: 16, stream: false })));
  turns.push(summarise('p2_a', await client.chat(p2, { maxTokens: 16, stream: false })));
  turns.push(summarise('p1_c', await client.chat(p1, { maxTokens: 16, stream: false })));
  return { turns };
});

await check('system_after_turns', async () => {
  const r = await client.system();
  return {
    status: r.status,
    stateBytesMeasured: r.body && r.body.memory ? r.body.memory.state_bytes_measured : null,
    stateBytesMeasuredAtTokens: r.body && r.body.memory ? r.body.memory.state_bytes_measured_at_tokens : null,
    sessionPhase: r.body && r.body.engine ? r.body.engine.session_phase : null,
    uptimeMs: r.body ? r.body.uptime_ms : null
  };
});

await check('long_turn_throughput', async () => {
  const p = [{ role: 'user', content: 'Count from 1 to 20, separated by spaces, and nothing else.' }];
  const r = await client.chat(p, { maxTokens: 128, stream: false });
  const b = r.body || {};
  return {
    status: r.status,
    wallMs: Math.round(r.wallMs),
    content: b.choices && b.choices[0] && b.choices[0].message ? b.choices[0].message.content : null,
    timings: b.timings ?? null,
    usage: b.usage ?? null
  };
});

await mkdir(path.join(root, 'evidence'), { recursive: true });
const outFile = path.join(root, 'evidence', 'contract-confirmation.json');
await writeFile(outFile, JSON.stringify(report, null, 2) + '\n', 'utf8');

const summary = {};
for (const [name, c] of Object.entries(report.checks)) {
  summary[name] = { ok: c.ok, wallMs: c.wallMs, status: c.status ?? null, error: c.error ?? null };
}
console.log(JSON.stringify({ wrote: outFile, summary }, null, 2));
