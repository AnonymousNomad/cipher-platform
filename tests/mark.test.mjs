/**
 * The mark: a turn's measured cost, and a fingerprint of it.
 *
 * The properties that matter:
 *   - the facts come from the turn's own measurements, never from an estimate;
 *   - the fingerprint is stable for the same work;
 *   - the fingerprint changes when the work changes;
 *   - the run id is SHOWN but not hashed, because the mark is about the work
 *     and not about the occurrence;
 *   - a turn with no engine behind it says so instead of inventing a rate.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { buildMarkFacts, fnv1a } from '../src/mark.mjs';

function turn(over = {}) {
  return {
    engine: {
      run_id: 'run-1',
      build_id: 'build-1',
      model: 'Qwen_Qwen3.5-4B-Q4_K_M.gguf',
      usage: { prompt_tokens: 937, completion_tokens: 23, total_tokens: 960 },
      timings: { tokens_per_sec: 20.6, ttft_ms: 260, prompt_ms: 180, decode_ms: 1080 },
      ...(over.engine || {}),
    },
    data: {
      timings: { total_ms: 6300, model_calls: [{ step: 0, ms: 6300, prompt_tokens: 937, completion_tokens: 23 }] },
      tool_calls: [],
      ...(over.data || {}),
    },
  };
}

test('the mark carries the engine-measured numbers, not estimates', () => {
  const m = buildMarkFacts(turn());
  assert.equal(m.summary, '20.6 tok/s · 937→23 tok · ttft 0.26s · turn 6.3s');
  assert.equal(m.model, 'Qwen_Qwen3.5-4B-Q4_K_M.gguf');
  assert.equal(m.build, 'build-1');
  assert.equal(m.run, 'run-1');
  assert.equal(m.engine_timings.tokens_per_sec, 20.6);
  assert.equal(m.calls.length, 1);
  assert.equal(m.total_ms, 6300);
});

test('the fingerprint is stable for the same work', () => {
  const a = buildMarkFacts(turn());
  const b = buildMarkFacts(turn());
  assert.equal(a.fingerprint, b.fingerprint);
  assert.match(a.fingerprint, /^[0-9a-f]{8}$/);
});

test('the fingerprint changes when the work changes', () => {
  const base = buildMarkFacts(turn()).fingerprint;
  const slower = buildMarkFacts(turn({
    engine: { timings: { tokens_per_sec: 4.2, ttft_ms: 4540, prompt_ms: 180, decode_ms: 5800 } },
  })).fingerprint;
  const otherTokens = buildMarkFacts(turn({
    engine: { usage: { prompt_tokens: 1045, completion_tokens: 23, total_tokens: 1068 } },
  })).fingerprint;
  const otherTool = buildMarkFacts(turn({
    data: { tool_calls: [{ tool: 'fs_read', ok: true, authority: { class: 0 }, receipt_id: 'r1' }] },
  })).fingerprint;
  assert.notEqual(base, slower);
  assert.notEqual(base, otherTokens);
  assert.notEqual(base, otherTool);
});

test('the run id is shown but NOT hashed - the mark is about the work', () => {
  const a = buildMarkFacts(turn({ engine: { run_id: 'run-a' } }));
  const b = buildMarkFacts(turn({ engine: { run_id: 'run-b' } }));
  assert.equal(a.fingerprint, b.fingerprint);
  assert.equal(a.run, 'run-a');
  assert.equal(b.run, 'run-b');
});

test('a turn with no engine behind it says so instead of inventing a rate', () => {
  const m = buildMarkFacts({});
  assert.equal(m.summary, 'no measurements');
  assert.equal(m.engine_timings.tokens_per_sec, null);
  assert.equal(m.calls.length, 0);
  assert.match(m.fingerprint, /^[0-9a-f]{8}$/);
});

test('tool calls are carried with their class and receipt', () => {
  const m = buildMarkFacts(turn({
    data: {
      tool_calls: [
        { tool: 'fs_read', ok: true, authority: { class: 0 }, receipt_id: 'r-1' },
        { tool: 'fs_write', ok: false, error: 'denied', authority: { class: 2 } },
      ],
    },
  }));
  assert.equal(m.tools.length, 2);
  assert.equal(m.tools[0].receipt_id, 'r-1');
  assert.equal(m.tools[0].class, 0);
  assert.equal(m.tools[1].ok, false);
  assert.equal(m.tools[1].error, 'denied');
  assert.match(m.summary, /2 tools/);
});

test('fnv1a is the 32-bit FNV-1a digest', () => {
  assert.equal(fnv1a(''), 0x811c9dc5);
  assert.equal(fnv1a('a'), 0xe40c292c);
  assert.equal(fnv1a('foobar'), 0xbf9cf968);
});
