// THE TERMINAL CLIENT'S CLOUD MODEL SELECTION - contracts.
//
// /model now has two kinds of target: a local roster tier (swap, as before)
// and a cloud model (cloud:<provider>:<model>) which routes plain messages to
// POST /api/cloud/mission. These tests pin:
//   - target parsing;
//   - selection persistence scoped to CIPHER_HOME;
//   - /model cloud:... refuses unknown provider / disabled slot / undiscovered model;
//   - /model cloud:<provider> lists the discovered catalogue;
//   - a local tier id still calls /api/models/swap with tier_id only and clears the cloud choice;
//   - cloudMissionToTurn maps a real answer to a reply with the provider/model mark,
//     and a NOT_A_MODEL_RESULT / refused mission to an honest failure (never an empty success).

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseModelTarget, readSelection, writeSelection, clearSelection, cloudLabel } from '../src/tui/selection.mjs';
import { runCommand } from '../src/tui/commands.mjs';
import { cloudMissionToTurn, refreshContext, awaitSwapReady } from '../src/tui/main.mjs';
import { promptLines } from '../src/tui/render.mjs';

function withHome(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-tui-sel-'));
  const prev = process.env.CIPHER_HOME;
  process.env.CIPHER_HOME = dir;
  t.after(() => { if (prev === undefined) delete process.env.CIPHER_HOME; else process.env.CIPHER_HOME = prev; fs.rmSync(dir, { recursive: true, force: true }); });
  return dir;
}

function fakeClient(handler) {
  const calls = [];
  const call = (method) => async (pathName, body, opts = {}) => { calls.push({ method, pathName, body, opts }); return handler({ method, pathName, body, opts }); };
  return { calls, get: call('GET'), post: call('POST') };
}

const cloudState = {
  providers: [
    { id: 'nvidia', enabled: true, credential: { present: true } },
    { id: 'minimax', enabled: true, credential: { present: true } },
    { id: 'amd-token-plan', enabled: false, credential: { present: false } },
  ],
  discovery: [
    { provider: 'nvidia', count: 3, models: ['qwen/qwen4-35b-a3b', 'nvidia/nemotron-3.5-bolt-e4b', 'moonshotai/kimi-k3.1-pro'] },
    { provider: 'minimax', count: 1, models: ['MiniMax-M4'] },
  ],
};

test('parseModelTarget reads tier ids, cloud:<provider>:<model>, and cloud:<provider>', () => {
  assert.deepEqual(parseModelTarget('cipher-omni'), { kind: 'tier', id: 'cipher-omni' });
  assert.deepEqual(parseModelTarget('cloud:nvidia:qwen/qwen4-35b-a3b'), { kind: 'cloud', provider: 'nvidia', model: 'qwen/qwen4-35b-a3b' });
  assert.deepEqual(parseModelTarget('cloud:nvidia'), { kind: 'cloud', provider: 'nvidia', model: null });
  assert.deepEqual(parseModelTarget('cloud'), { kind: 'cloud-list' });
  assert.deepEqual(parseModelTarget(''), { kind: 'none' });
  assert.equal(cloudLabel({ provider: 'nvidia', model: 'qwen/qwen4-35b-a3b' }), 'cloud:nvidia:qwen/qwen4-35b-a3b');
});

test('the selection persists in CIPHER_HOME and clears cleanly', (t) => {
  withHome(t);
  assert.equal(readSelection().cloud, null);
  writeSelection({ cloud: { provider: 'nvidia', model: 'qwen/qwen4-35b-a3b' } });
  assert.deepEqual(readSelection().cloud, { provider: 'nvidia', model: 'qwen/qwen4-35b-a3b' });
  clearSelection();
  assert.equal(readSelection().cloud, null);
});

test('/model cloud:<provider>:<model> accepts a discovered model on an enabled slot and persists the choice', async (t) => {
  withHome(t);
  const c = fakeClient(({ pathName }) => pathName === '/api/cloud/state' ? { ok: true, status: 200, data: cloudState } : { ok: false });
  const out = await runCommand({ type: 'command', name: 'model', args: 'cloud:nvidia:qwen/qwen4-35b-a3b' }, { client: c, mode: 'none', ctx: {} });
  assert.match(out.lines.join('\n'), /using cloud model cloud:nvidia:qwen\/qwen4-35b-a3b/);
  assert.deepEqual(readSelection().cloud, { provider: 'nvidia', model: 'qwen/qwen4-35b-a3b' });
  assert.equal(c.calls.some((x) => x.pathName === '/api/models/swap'), false, 'a cloud choice never swaps the local engine');
});

test('/model cloud:... refuses an unknown provider, a disabled slot and an undiscovered model', async (t) => {
  withHome(t);
  const c = fakeClient(({ pathName }) => pathName === '/api/cloud/state' ? { ok: true, status: 200, data: cloudState } : { ok: false });
  const a = await runCommand({ type: 'command', name: 'model', args: 'cloud:bogus:model-x' }, { client: c, mode: 'none', ctx: {} });
  assert.match(a.lines.join('\n'), /unknown cloud provider bogus/);
  const b = await runCommand({ type: 'command', name: 'model', args: 'cloud:amd-token-plan:Clef' }, { client: c, mode: 'none', ctx: {} });
  assert.match(b.lines.join('\n'), /is off/);
  const d = await runCommand({ type: 'command', name: 'model', args: 'cloud:nvidia:not-a-model' }, { client: c, mode: 'none', ctx: {} });
  assert.match(d.lines.join('\n'), /not in the discovered catalogue/);
  assert.equal(readSelection().cloud, null, 'a refusal never changes the selection');
});

test('/model cloud:<provider> lists the discovered catalogue with ready-to-use targets', async (t) => {
  withHome(t);
  const c = fakeClient(({ pathName }) => pathName === '/api/cloud/state' ? { ok: true, status: 200, data: cloudState } : { ok: false });
  const out = await runCommand({ type: 'command', name: 'model', args: 'cloud:nvidia' }, { client: c, mode: 'none', ctx: {} });
  const text = out.lines.join('\n');
  assert.match(text, /nvidia models \(3\)/);
  assert.ok(text.includes('/model cloud:nvidia:qwen/qwen4-35b-a3b'));
  assert.ok(text.includes('/model cloud:nvidia:nvidia/nemotron-3.5-bolt-e4b'));
});

test('a local tier id still swaps with tier_id only and clears a prior cloud selection', async (t) => {
  withHome(t);
  writeSelection({ cloud: { provider: 'nvidia', model: 'qwen/qwen4-35b-a3b' } });
  const c = fakeClient(({ pathName }) => pathName === '/api/models/swap' ? { ok: true, status: 202, data: { tier: { id: 'cipher', label: 'Gemma' }, note: 'reloading' } } : { ok: false });
  const out = await runCommand({ type: 'command', name: 'model', args: 'cipher' }, { client: c, mode: 'none', ctx: {} });
  assert.match(out.lines.join('\n'), /swapping to cipher/);
  assert.deepEqual(c.calls[0].body, { tier_id: 'cipher' });
  assert.equal(readSelection().cloud, null, 'returning to a local tier clears the cloud selection');
});

test('cloudMissionToTurn maps a real cloud answer to a reply with the provider/model mark', () => {
  const res = { ok: true, status: 200, data: { ok: true, run: { text: 'pong', model_result: 'REAL_MODEL_RESULT', run_id: 'harness-run-x', started_at: '2026-12-23T00:00:00.000Z', finished_at: '2026-12-23T00:00:42.000Z' }, honesty: { usage: { total: 45 } }, mission: { state: 'DONE' } } };
  const turn = cloudMissionToTurn(res, { provider: 'nvidia', model: 'qwen/qwen4-35b-a3b' });
  assert.equal(turn.ok, true);
  assert.equal(turn.data.reply, 'pong');
  assert.ok(turn.data.mark.model.includes('cloud:nvidia/qwen/qwen4-35b-a3b'));
  assert.match(turn.data.mark.summary, /42s/);
  assert.match(turn.data.mark.summary, /45 tok/);
  assert.equal(turn.data.failure, undefined);
  assert.equal(turn.data.cloud.run_id, 'harness-run-x');
});

test('cloudMissionToTurn reports a refused / NOT_A_MODEL_RESULT mission as a failure, never an empty success', () => {
  // 2026-12-23 (WS-1 item 3): the cloud route wrapper now answers the mapped
  // refusal status (503 for PROVIDER_TRANSPORT_FAILED) instead of 200 with
  // ok:false. The terminal client carries the refusal body and reports failure.
  const res = { ok: false, status: 503, error: 'PROVIDER_TRANSPORT_FAILED', data: { ok: false, run: { text: '', model_result: 'NOT_A_MODEL_RESULT', run_id: 'harness-run-y' }, honesty: { provider_refusal: { error: 'PROVIDER_TRANSPORT_FAILED', detail: 'read ECONNRESET' }, usage: { total: 0 } }, mission: { state: 'FAILED', error: 'PROVIDER_TRANSPORT_FAILED' } } };
  const turn = cloudMissionToTurn(res, { provider: 'nvidia', model: 'qwen/qwen4-35b-a3b' });
  assert.equal(turn.ok, false, 'a refusal status is carried through, not read as success');
  assert.equal(turn.status, 503);
  assert.equal(turn.data.state, 'concerned');
  assert.match(turn.data.reply, /NO MODEL ANSWER/);
  assert.match(turn.data.reply, /PROVIDER_TRANSPORT_FAILED/);
  assert.equal(turn.data.failure.kind, 'PROVIDER_TRANSPORT_FAILED');
  assert.equal(turn.data.failure.headline, 'read ECONNRESET');
  assert.match(turn.data.mark.summary, /NOT A MODEL RESULT/);
});

test('the prompt shows the selected cloud model and not the local tier', () => {
  const [top] = promptLines('none', { cwd: 'E:\\pc-manager', tier: 'nvidia/qwen/qwen4-35b-a3b', engine: 'READY', width: 110, cloud: true });
  assert.ok(top.includes('● CLOUD · nvidia/qwen/qwen4-35b-a3b'), 'the prompt names the cloud model');
  assert.equal(top.includes('READY'), false, 'the local engine verdict is not shown as the active model');
  const [local] = promptLines('none', { cwd: 'E:\\pc-manager', tier: 'Gemma 4 E4B Heretic', engine: 'READY', width: 110 });
  assert.ok(local.includes('● READY · Gemma 4 E4B Heretic'));
});

test('refreshContext keeps the cloud selection separate from the local engine reading', async (t) => {
  withHome(t);
  writeSelection({ cloud: { provider: 'nvidia', model: 'qwen/qwen4-35b-a3b' } });
  const c = fakeClient(({ pathName }) => pathName === '/api/engine'
    ? { ok: true, status: 200, data: { ready: true, system: { engine: { model: 'Gemma.gguf', arch_family: 'gemma4', lifecycle: 'READY' }, config: { ctx_len: 8192, model_path: 'E:/m/Gemma.gguf' } } } }
    : { ok: true, status: 200, data: { active_tier: 'cipher', active_label: 'Gemma 4 E4B Heretic', live_tier: 'cipher', tiers: [{ id: 'cipher', label: 'Gemma 4 E4B Heretic', ready: true }] } });
  const ctx = { client: c };
  const e = await refreshContext(ctx);
  assert.equal(e.status, 'READY');
  assert.equal(e.tier, 'cipher');
  assert.equal(e.model, 'Gemma 4 E4B Heretic');
  assert.deepEqual(e.cloud, { provider: 'nvidia', model: 'qwen/qwen4-35b-a3b' });
});

test('awaitSwapReady polls until the new tier is READY (and times out honestly)', async () => {
  let probes = 0;
  const client = {
    get: async (p) => {
      if (p === '/api/engine') {
        probes += 1;
        return probes < 3
          ? { ok: true, data: { ready: false, system: { engine: { lifecycle: 'LOADING', model: 'Bolt.gguf' } } } }
          : { ok: true, data: { ready: true, system: { engine: { lifecycle: 'READY', model: 'Bolt.gguf' } } } };
      }
      return { ok: true, data: { active_tier: 'bolt', live_tier: 'bolt', tiers: [{ id: 'bolt', file: 'E:/m/Bolt.gguf' }] } };
    },
  };
  const ticks = [];
  const res = await awaitSwapReady(client, { tierId: 'bolt', label: 'Bolt' }, { intervalMs: 5, timeoutMs: 5000, onTick: (t) => ticks.push(t.phase) });
  assert.equal(res.ready, true);
  assert.equal(res.tierId, 'bolt');
  assert.ok(ticks.length >= 2, 'progress was reported while the engine reloaded');
  assert.equal(ticks[0], 'LOADING');
  const stuck = { get: async (p) => p === '/api/engine' ? { ok: true, data: { ready: false, system: { engine: { lifecycle: 'LOADING' } } } } : { ok: true, data: { active_tier: 'bolt', live_tier: 'bolt', tiers: [{ id: 'bolt', file: 'E:/m/Bolt.gguf' }] } } };
  const fail = await awaitSwapReady(stuck, { tierId: 'bolt', label: 'Bolt' }, { intervalMs: 5, timeoutMs: 30 });
  assert.equal(fail.ready, false);
  assert.equal(fail.reason, 'SWAP_TIMEOUT');
});
