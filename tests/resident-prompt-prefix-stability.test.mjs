// D005 R3 — PROMPT PREFIX STABILITY, measured against the REAL assembly.
//
// The law: between consecutive turns with the same configuration (same
// history, same mode, same message class), the system message's LEADING RUN
// must be byte-identical, and the only volatile block (the live projection)
// must sit LAST in the system message. Then a provider prefix cache can serve
// the whole stable run, and any cache-parity claim in the receipts is about a
// prompt that actually qualifies.
//
// This test does not re-assert or weaken any existing contract: it captures
// the system message through residentTurn exactly as developer-way-runtime
// does, builds two projections whose volatile values genuinely moved (RAM,
// uptime, build time), and measures the longest common prefix. Nothing here
// depends on a mirror of the assembly — the LCP is compared against the real
// string the runtime sent to the model.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Isolate the turn from this machine's real Cipher home (identity chain,
// lessons, digest): the test must measure ASSEMBLY STABILITY, not machine
// state, and must not read or write the live home.
const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-prefix-stability-'));
process.env.CIPHER_HOME = tmpHome;
process.on('exit', () => { try { fs.rmSync(tmpHome, { recursive: true, force: true }); } catch { /* best effort */ } });

const { residentTurn } = await import('../src/resident.mjs');
const { buildResidentProjection } = await import('../src/resident-projection.mjs');

function scriptedChat(reply) {
  const calls = [];
  const chat = async (request) => {
    calls.push(request);
    return { available: true, reply, run_id: `prefix-stability-${calls.length}` };
  };
  chat.calls = calls;
  return chat;
}

function systemOf(chat) {
  return chat.calls[0]?.messages?.find((m) => m.role === 'system')?.content || '';
}

function lcp(a, b) {
  let i = 0;
  const n = Math.min(a.length, b.length);
  while (i < n && a[i] === b[i]) i++;
  return a.slice(0, i);
}

// Two live projections for the same configured machine: RAM, uptime and the
// build time all move between the calls. Content the model reads stays
// consistent; only volatile values change.
function projection(ramFree, uptime) {
  return buildResidentProjection({
    compact: true,
    runtimeIdentity: { name: 'Cipher', actor: 'resident', model: 'test-model', engine_build: 'TEST_BUILD' },
    identityState: { state: 'RECORDED', version: 1, sha256: 'a'.repeat(64), by: 'operator', at: 'at', reason: 'test identity', payload: { source: 'test', profile: { name: 'Cipher' } } },
    machineState: {
      hostname: 'WORKSTATION', os: 'test 1.0', cpu: 'test-cpu',
      ram_total_gb: 32,
      ram_free_gb: ramFree,
      disks: [{ mount: 'C:', free_gb: 5.27 }],
      uptime_s: uptime,
      freshness: 'CURRENT (measured at projection build time)',
    },
    projectState: { projects: [{ path: 'E:/pc-manager', branch: 'work', head: '169274f0', dirty: false }] },
    missionState: { open_tasks: [] },
    capabilityState: { count: 1, tools: [{ name: 'device_state', class: 0, desc: 'probe' }] },
    authorityState: { policy: 'runtime-deterministic; model judgment never grants permission', grants: [] },
    memorySnippets: ['stable remembered note'],
  });
}

test('no per-turn timestamp is rendered inside the projection text', () => {
  const p1 = projection(12.5, 40037);
  assert.doesNotMatch(p1.text, /generated_at/);
  assert.doesNotMatch(p1.text, /measured_at"/);
  // The build time still exists on the OBJECT for the turn receipt.
  assert.match(p1.generated_at, /^\d{4}-\d{2}-\d{2}T/);
  // Freshness is a NAMED state, not a per-turn timestamp.
  assert.match(p1.text, /CURRENT \(measured at projection build time\)/);
});

test('the real system message: stable leading run is byte-identical across turns; the volatile projection sits last', async () => {
  const raw = 'status check, buddy';
  const opts = (chat, p) => ({
    chat,
    invoke: async () => ({ ok: true }),
    projection: p,
    legalTools: [],
    turns: [],
    history: [],
    noRemember: true,
    record: () => ({ id: 'test-evidence' }),
    maxTokens: 128,
    timeoutMs: 5000,
  });

  const chat1 = scriptedChat('All good, buddy.');
  const r1 = await residentTurn(raw, opts(chat1, projection(12.5, 40037)));
  const chat2 = scriptedChat('Still good, buddy.');
  const r2 = await residentTurn(raw, opts(chat2, projection(9.75, 40074)));
  assert.ifError(r1.failure);
  assert.ifError(r2.failure);

  // The volatile projection genuinely moved between the two turns.
  assert.notEqual(projection(12.5, 40037).text, projection(9.75, 40074).text);

  const s1 = systemOf(chat1);
  const s2 = systemOf(chat2);
  assert.ok(s1.length > 0, 'the system message was captured');
  assert.notEqual(s1, s2, 'the system message is not byte-frozen: the projection inside it moved');

  // THE INVARIANT: everything before the projection is byte-identical, and
  // the first divergence happens INSIDE the projection's volatile region —
  // never before it. (The LCP may legitimately run PAST the projection's
  // boundary: the projection's own leading sections are stable too, so the
  // cached share can exceed the stable run. It must not fall short of it.)
  const boundary = s1.indexOf('### RUNTIME IDENTITY');
  assert.ok(boundary > 0, 'the live projection is present in the system message');
  const expectedPrefix = s1.slice(0, boundary);
  const common = lcp(s1, s2);
  const diverge = { at: common.length, around: JSON.stringify(s1.slice(Math.max(0, common.length - 120), common.length + 160)) };
  const where = 'boundary=' + boundary + ' lcp=' + common.length + ' s1.len=' + s1.length + ' s2.len=' + s2.length + ' divergence-at=' + diverge.at + ' around=' + diverge.around;
  assert.ok(common.startsWith(expectedPrefix), 'the stable run is fully byte-identical: nothing before the projection moved — ' + where);
  assert.ok(common.length > boundary, 'the projection itself contributes shared bytes (volatile content sits deep inside it) — ' + where);
  assert.ok(common.length < Math.min(s1.length, s2.length), 'the system message is not byte-frozen: volatile values genuinely diverged');
  assert.notEqual(s1.slice(common.length, common.length + 60), s2.slice(common.length, common.length + 60), 'the divergence is real and begins at the same offset');

  // The stable run carries the standing instructions, and none of the
  // projection's volatile content leaks before the boundary.
  assert.match(expectedPrefix, /### THE DEVELOPER'S WAY — PRIMARY OPERATING DOCTRINE/);
  assert.match(expectedPrefix, /### TOOL PROTOCOL \(binding\)/);
  assert.match(expectedPrefix, /### ESCALATION \(binding\)/);
  assert.doesNotMatch(expectedPrefix, /### MACHINE STATE/);
  assert.doesNotMatch(expectedPrefix, /### TRUTH PRECEDENCE/);
  assert.match(s1, /### TRUTH PRECEDENCE/, 'the projection (with its precedence rule) is still delivered');

  // Report the measured stable share of the system prompt.
  const share = common.length / s1.length;
  console.log('D005 stable-prefix share: ' + (share * 100).toFixed(1) + '% of ' + s1.length + ' chars (' + common.length + ' shared, ' + expectedPrefix.length + ' in the stable run)');
  assert.ok(share > 0.5, 'the shared prefix is the majority of the system prompt (measured ' + (share * 100).toFixed(1) + '%)');
});
