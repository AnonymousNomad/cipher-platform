import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { buildChatBody, summarizeTurn, analyzeBuild } from '../scripts/verify-prefix-cache-live.mjs';
import * as cacheProbe from '../scripts/verify-prefix-cache-live.mjs';

test('the cross-build request contains only fields accepted by both engines', () => {
  const body = buildChatBody([{ role: 'user', content: 'hello' }]);
  assert.deepEqual(Object.keys(body).sort(), ['max_tokens', 'messages']);
  assert.equal(body.max_tokens, 8);
  assert.equal('temperature' in body, false);
  assert.equal('stream' in body, false);
  assert.equal('thinking' in body, false);
});

test('turn summary preserves actual usage and state, not an inferred hit rate', () => {
  const summary = summarizeTurn({
    status: 200,
    wall_ms: 1234,
    json: {
      usage: { prompt_tokens: 100, completion_tokens: 2 },
      state: { enabled: true, lookup: 'STATE_HIT', path: 'RESTORED', reused_tokens: 75, cache_mode: 'replay', state_bytes: 42 },
      timings: { ttft_ms: 99, prompt_ms: 88, decode_ms: 77 },
      choices: [{ message: { content: '4' } }],
    },
  });
  assert.equal(summary.http, 200);
  assert.equal(summary.prompt_tokens, 100);
  assert.equal(summary.reused_tokens, 75);
  assert.equal(summary.lookup, 'STATE_HIT');
  assert.equal(summary.path, 'RESTORED');
  assert.equal(summary.cache_mode, 'replay');
  assert.equal(summary.state_bytes, 42);
  assert.equal(summary.ttft_ms, 99);
  assert.equal(summary.reply, '4');
});

test('turn summary reads the engine.state envelope emitted by the live engines', () => {
  const summary = summarizeTurn({
    label: 'turn2',
    status: 200,
    wall_ms: 12903,
    json: {
      usage: { prompt_tokens: 2653, completion_tokens: 1 },
      engine: {
        state: {
          enabled: true,
          lookup: 'STATE_HIT',
          path: 'RESTORED',
          cache_mode: 'recurrent_snapshot_replay',
          save: 'SKIPPED_EXISTING',
          reused_tokens: 2560,
          state_digest: '17dc94f63de442b4b967e50e0b231707fdb7cf4b58f8d581ee81566b258092bc',
        },
      },
      choices: [{ message: { content: '4' } }],
    },
  });
  assert.equal(summary.enabled, true);
  assert.equal(summary.lookup, 'STATE_HIT');
  assert.equal(summary.path, 'RESTORED');
  assert.equal(summary.reused_tokens, 2560);
  assert.equal(summary.cache_mode, 'recurrent_snapshot_replay');
});

test('missing cache state stays unknown instead of becoming a fabricated zero', () => {
  const summary = summarizeTurn({
    label: 'turn2', status: 200, wall_ms: 20,
    json: { usage: { prompt_tokens: 100 }, choices: [{ message: { content: '4' } }] },
  });
  assert.equal(summary.reused_tokens, null);
  const analysis = analyzeBuild([
    { label: 'turn1', prompt_tokens: 100, reused_tokens: null, wall_ms: 100 },
    { label: 'turn2', prompt_tokens: 100, reused_tokens: null, wall_ms: 20 },
    { label: 'turn3-appended', prompt_tokens: 110, reused_tokens: null, wall_ms: 90 },
  ]);
  assert.equal(analysis.identical_reused_tokens, null);
  assert.equal(analysis.growing_reused_tokens, null);
  assert.equal(analysis.identical_hit_rate_pct, null);
  assert.equal(analysis.conclusion, 'REUSE_NOT_REPORTED');
});

test('saved raw measurements can be rescored without another model run or mutating the original', () => {
  assert.equal(typeof cacheProbe.rescoreMeasurementReport, 'function');
  const request = { messages: [{ role: 'user', content: 'hello' }], max_tokens: 8 };
  const response = {
    usage: { prompt_tokens: 100, completion_tokens: 1 },
    engine: { state: { enabled: true, reused_tokens: 80, lookup: 'STATE_HIT', path: 'RESTORED' } },
    choices: [{ message: { content: '4' } }],
  };
  const original = {
    schema: 'cipher-prefix-cache-measurement/1',
    runs: [{
      label: 'thinking-state-store',
      cleanup: { port_closed: true, forced: true },
      turns: [
        { label: 'turn1', http: 200, wall_ms: 100, reused_tokens: 0, request, response },
        { label: 'turn2', http: 200, wall_ms: 20, reused_tokens: 0, request, response },
        { label: 'turn3-appended', http: 200, wall_ms: 90, reused_tokens: 0, request, response: { ...response, engine: { state: { enabled: true, reused_tokens: 60 } } } },
      ],
    }],
  };
  const corrected = cacheProbe.rescoreMeasurementReport(original);
  assert.equal(corrected.runs[0].turns[1].reused_tokens, 80);
  assert.equal(corrected.runs[0].analysis.identical_reused_tokens, 80);
  assert.equal(corrected.runs[0].analysis.growing_reused_tokens, 60);
  assert.equal(corrected.runs[0].analysis.conclusion, 'PREFIX_REUSE_CONFIRMED');
  assert.deepEqual(corrected.runs[0].cleanup, { port_closed: true, forced: true });
  assert.equal(original.runs[0].turns[1].reused_tokens, 0);
});

test('analysis distinguishes whole-prompt identity from growing-prefix reuse and disabled caching', () => {
  const base = { prompt_tokens: 100, reused_tokens: 0, lookup: 'COLD_PATH', path: 'COLD_PATH', wall_ms: 100, http: 200 };
  const whole = analyzeBuild([
    { ...base, label: 'turn1' },
    { ...base, label: 'turn2', reused_tokens: 80, lookup: 'STATE_HIT', path: 'RESTORED', wall_ms: 20 },
    { ...base, label: 'turn3-appended', reused_tokens: 0 },
  ]);
  assert.equal(whole.identical_reused_tokens, 80);
  assert.equal(whole.growing_reused_tokens, 0);
  assert.equal(whole.conclusion, 'WHOLE_PROMPT_IDENTITY_CONFIRMED');
  const prefix = analyzeBuild([
    { ...base, label: 'turn1' },
    { ...base, label: 'turn2', reused_tokens: 80, lookup: 'STATE_HIT', path: 'RESTORED', wall_ms: 20 },
    { ...base, label: 'turn3-appended', reused_tokens: 60, lookup: 'STATE_HIT', path: 'RESTORED', wall_ms: 25 },
  ]);
  assert.equal(prefix.conclusion, 'PREFIX_REUSE_CONFIRMED');
  const disabled = analyzeBuild([
    { ...base, label: 'turn1' },
    { ...base, label: 'turn2' },
    { ...base, label: 'turn3-appended' },
  ]);
  assert.equal(disabled.conclusion, 'NO_REUSE_OBSERVED');
});

test('the live harness accepts only an active cache-specific MODEL lease', () => {
  assert.equal(typeof cacheProbe.assertCacheLease, 'function');
  const lease = {
    granted: true,
    lease_id: 'lease-cache-1',
    project: 'pc-manager',
    resource_class: 'MODEL',
    mission_id: 'prefix-cache-measurement-20261128',
    raw: {
      granted: true,
      lease: {
        lease_id: 'lease-cache-1',
        worker_id: 'minimax',
        project: 'pc-manager',
        resource_class: 'MODEL',
        mission_id: 'prefix-cache-measurement-20261128',
        status: 'ACTIVE',
        created_at: '2026-11-28T22:00:00.000Z',
        expires_at: '2026-11-28T23:00:00.000Z',
        released_at: null,
      },
    },
  };
  const accepted = cacheProbe.assertCacheLease(lease, { now: new Date('2026-11-28T22:30:00.000Z') });
  assert.equal(accepted.lease_id, 'lease-cache-1');
  assert.throws(
    () => cacheProbe.assertCacheLease({ ...lease, mission_id: 'another-mission' }, { now: new Date('2026-11-28T22:30:00.000Z') }),
    /CACHE_LEASE_MISSION/,
  );
  assert.throws(
    () => cacheProbe.assertCacheLease(lease, { now: new Date('2026-11-28T23:00:00.000Z') }),
    /CACHE_LEASE_EXPIRED/,
  );
  assert.throws(
    () => cacheProbe.assertCacheLease({ ...lease, raw: { ...lease.raw, lease: { ...lease.raw.lease, released_at: '2026-11-28T22:15:00.000Z' } } }, { now: new Date('2026-11-28T22:30:00.000Z') }),
    /CACHE_LEASE_NOT_ACTIVE/,
  );
});

test('turn evidence retains the exact request and complete raw response', () => {
  const requestBody = { messages: [{ role: 'user', content: 'retain me' }], max_tokens: 8 };
  const response = {
    usage: { prompt_tokens: 12, completion_tokens: 1 },
    state: { enabled: true, reused_tokens: 9 },
    timings: { ttft_ms: 10 },
    choices: [{ message: { content: '4' } }],
    unrecognised_future_field: { preserved: true },
  };
  const summary = summarizeTurn({ label: 'turn1', status: 200, wall_ms: 20, json: response, requestBody });
  assert.deepEqual(summary.request, requestBody);
  assert.deepEqual(summary.response, response);
});

test('runBuild returns the actual shutdown result, not a pre-cleanup placeholder', async () => {
  assert.equal(typeof cacheProbe.runBuild, 'function');
  let requestNumber = 0;
  const result = await cacheProbe.runBuild(
    { label: 'fixture', kind: 'r7', exe: 'not-used', port: 1 },
    'not-used',
    {
      start: async (_spec, _root, owner) => {
        owner.child = { pid: 12345 };
        owner.token = 'fixture-only-token';
      },
      converse: async (_port, _token, body) => {
        requestNumber += 1;
        assert.deepEqual(Object.keys(body).sort(), ['max_tokens', 'messages']);
        return {
          status: 200,
          wall_ms: 100 + requestNumber,
          json: {
            usage: { prompt_tokens: 100, completion_tokens: 1 },
            state: { enabled: false, reused_tokens: 0 },
            timings: { ttft_ms: 20 },
            choices: [{ message: { content: '4' } }],
          },
        };
      },
      stop: async () => ({ port_closed: false, forced: true }),
    },
  );
  assert.equal(result.turns.length, 3);
  assert.equal(result.turns[0].request.messages.length, 2);
  assert.equal(result.turns[2].request.messages.length, 4);
  assert.equal(result.turns[0].response.choices[0].message.content, '4');
  assert.deepEqual(result.cleanup, { port_closed: false, forced: true });
});

test('runBuild cleans up an owned child when startup fails', async () => {
  assert.equal(typeof cacheProbe.runBuild, 'function');
  let stoppedPid = null;
  const result = await cacheProbe.runBuild(
    { label: 'startup-failure', kind: 'thinking', exe: 'not-used', port: 1 },
    'not-used',
    {
      start: async (_spec, _root, owner) => {
        owner.child = { pid: 23456 };
        owner.token = 'fixture-only-token';
        throw new Error('fixture READY failed');
      },
      converse: async () => { throw new Error('chat must not run after startup failure'); },
      stop: async (_spec, child) => {
        stoppedPid = child.pid;
        return { port_closed: true, forced: false };
      },
    },
  );
  assert.equal(stoppedPid, 23456);
  assert.match(result.error, /fixture READY failed/);
  assert.deepEqual(result.cleanup, { port_closed: true, forced: false });
});

test('small-artifact identity binds the report to the exact measured bytes', () => {
  assert.equal(typeof cacheProbe.smallArtifactIdentity, 'function');
  const file = fileURLToPath(import.meta.url);
  const bytes = fs.readFileSync(file);
  assert.deepEqual(cacheProbe.smallArtifactIdentity(file), {
    path: file,
    bytes: bytes.length,
    sha256: crypto.createHash('sha256').update(bytes).digest('hex'),
  });
});
