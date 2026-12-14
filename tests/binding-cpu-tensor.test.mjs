// A swap must be able to say "no tensor on the host". Without this the second
// model inherits the first model's pin and runs a placement the roster never stated.

import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-binding-'));
process.env.CIPHER_HOME = home;

const { applyBinding, currentBinding, supervisorState } = await import('../src/engine/supervisor.mjs');
const { ROSTER } = await import('../src/models/roster.mjs');

const saved = currentBinding();
after(() => {
  applyBinding(saved);
  try { fs.rmSync(home, { recursive: true, force: true }); } catch { /* best effort */ }
});

test('an explicit empty cpu_tensor clears the pin', () => {
  applyBinding({ cpu_tensor: 'per_layer_token_embd.weight' });
  assert.equal(currentBinding().cpu_tensor, 'per_layer_token_embd.weight');
  applyBinding({ cpu_tensor: '' });
  assert.equal(currentBinding().cpu_tensor, '');
});

test('an absent or null cpu_tensor keeps what is there', () => {
  applyBinding({ cpu_tensor: 'token_embd.weight' });
  applyBinding({});
  assert.equal(currentBinding().cpu_tensor, 'token_embd.weight');
  applyBinding({ cpu_tensor: null });
  assert.equal(currentBinding().cpu_tensor, 'token_embd.weight');
});

test('the reported state follows the binding: a swap never leaves it naming the replaced model', () => {
  // MEASURED 2026-12-08: the live engine served the omni while /api/engine
  // still reported the E4B and the E4B's placement.
  applyBinding({ model: 'E:/models/gemma4-e4b/gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf', tier_id: 'cipher', cpu_tensor: 'per_layer_token_embd.weight' });
  applyBinding({ model: 'E:/models/lfm3-omni-2b/LFM3-Omni-2B-Q4_K_M.gguf', tier_id: 'cipher-omni', cpu_tensor: '' });
  const state = supervisorState();
  assert.equal(state.model, 'E:/models/lfm3-omni-2b/LFM3-Omni-2B-Q4_K_M.gguf');
  assert.equal(state.tier_id, 'cipher-omni');
  assert.equal(state.cpu_tensor, '');
  // A rollback reports the binding it rolls back to, for the same reason.
  applyBinding({ model: 'E:/models/gemma4-e4b/gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf', tier_id: 'cipher', cpu_tensor: 'per_layer_token_embd.weight' });
  assert.equal(supervisorState().model, 'E:/models/gemma4-e4b/gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf');
  assert.equal(supervisorState().cpu_tensor, 'per_layer_token_embd.weight');
});

test('every roster tier that pins no tensor really clears it after a swap-shaped patch', () => {
  const unpinned = ROSTER.filter((t) => !t.placement.cpu_tensor);
  assert.ok(unpinned.length > 0, 'the roster has at least one tier with no CPU pin');
  for (const tier of unpinned) {
    applyBinding({ cpu_tensor: 'per_layer_token_embd.weight' });
    // exactly what swap.mjs sends: tier.placement.cpu_tensor || ''
    applyBinding({ cpu_tensor: tier.placement.cpu_tensor || '', tier_id: tier.id });
    assert.equal(currentBinding().cpu_tensor, '', tier.id + ' must not inherit a pin');
    assert.equal(currentBinding().tier_id, tier.id);
  }
});
