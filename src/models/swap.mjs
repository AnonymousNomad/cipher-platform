// MODEL SWAP - choosing which brain is live.
//
// THE LAW
// =======
// A model swap never takes the platform down. The daemon, the authority, the
// memory, the tool surface and the operator's UI all keep running; only the
// engine is recycled and restarted with the new binding. The operator's
// screen never goes dark and no conversation is lost.
//
// THE ORDER
// =========
// 1. The roster entry must be admitted: known tier, admitted architecture,
//    file present, size exactly right. All of that is provable in
//    milliseconds - it is proven BEFORE the 254-second load, not after.
// 2. The selection is written to disk FIRST, so a crash mid-load leaves the
//    platform able to come back on the tier the operator chose.
// 3. The engine is recycled and restarted with the new binding.
// 4. The load is asynchronous. The operator is told "reloading", not "done".
//
// HONESTY
// =======
// The swap endpoint reports what it did. If the old engine could not be
// terminated because this supervisor does not own it, the swap is REFUSED and
// the binding is rolled back - the platform keeps running the model it was
// actually running, and says so.

import fs from 'node:fs';
import path from 'node:path';
import { homePath } from '../home.mjs';
import { ROSTER, rosterEntry, admitTier, rosterView, CONSIDERED } from './roster.mjs';
import { currentBinding, applyBinding, reloadEngine, ENGINE_BATCH, ENGINE_UBATCH } from '../engine/supervisor.mjs';

const STATE_FILE = () => homePath('state', 'model-roster.json');

function readState() {
  try {
    return JSON.parse(fs.readFileSync(STATE_FILE(), 'utf8'));
  } catch {
    return { schema: 'cipher-model-roster-state/1', selected_tier: 'cipher', history: [] };
  }
}

function writeState(state) {
  fs.mkdirSync(path.dirname(STATE_FILE()), { recursive: true });
  fs.writeFileSync(STATE_FILE(), JSON.stringify(state, null, 2));
  return state;
}

export function activeTierId() {
  const state = readState();
  return state.selected_tier || 'cipher';
}

/**
 * What the operator sees: every tier, what is on disk, what is measured, and
 * what is live right now.
 */
export function modelRosterStatus() {
  const state = readState();
  const binding = currentBinding();
  const active = activeTierId();
  return {
    schema: 'cipher-model-roster/1',
    active_tier: active,
    active_label: rosterEntry(active)?.label || active,
    live_model: binding.model,
    live_tier: binding.tier_id,
    live_ctx: String(binding.ctx),
    tiers: rosterView(active),
    considered: CONSIDERED,
    history: (state.history || []).slice(-12).reverse(),
  };
}

/**
 * Switch the brain. Returns immediately; the engine reloads in the
 * background.
 */
export async function swapToTier(tierId, { actor = 'operator', identityOptions = {} } = {}) {
  const admission = await admitTier(tierId, identityOptions);
  if (!admission.ok) {
    return { ok: false, error: admission.error, detail: admission.detail };
  }
  const tier = admission.tier;

  // The selection is persisted BEFORE the engine is touched, so the platform
  // comes back on this tier even if the load fails.
  const state = readState();
  const previous = state.selected_tier || 'cipher';
  state.selected_tier = tier.id;
  state.history = [...(state.history || []), {
    at: new Date().toISOString(),
    from: previous,
    to: tier.id,
    actor,
    model: tier.file,
  }].slice(-50);
  writeState(state);

  const result = await reloadEngine({
    model: tier.file,
    ctx: String(tier.placement.ctx),
    n_gpu_layers: tier.placement.n_gpu_layers,
    cpu_tensor: tier.placement.cpu_tensor || '',
    threads: tier.placement.threads,
    // A tier that names its batch / ubatch gets them (a big model on a 6 GB
    // card needs the smaller compute buffers); a tier that does not gets the
    // supervisor default, never the previous tier's leftover.
    batch: tier.placement.batch != null ? String(tier.placement.batch) : ENGINE_BATCH,
    ubatch: tier.placement.ubatch != null ? String(tier.placement.ubatch) : ENGINE_UBATCH,
    // A tier that names its KV sizing gets it; a tier that does not gets the
    // engine's own default rather than an invented one.
    swa_full: tier.placement.swa_full ?? null,
    tier_id: tier.id,
    tier_label: tier.label,
  });

  if (!result.ok) {
    // The swap was refused. The persisted selection is rolled back with it:
    // the platform must not come back on a tier it is not running.
    const rolled = readState();
    rolled.selected_tier = previous;
    writeState(rolled);
    return {
      ok: false,
      error: 'SWAP_REFUSED',
      detail: result.detail || result.reason || 'the running engine could not be replaced',
      binding: result.binding,
      rolled_back: true,
    };
  }

  return {
    ok: true,
    tier: {
      id: tier.id,
      label: tier.label,
      job: tier.job,
      arch: tier.arch,
      quant: tier.quant,
      params_label: tier.params_label,
      verification: tier.measured ? 'MEASURED' : (tier.certified ? 'CERTIFIED' : 'UNVERIFIED'),
    },
    previous_tier: previous,
    binding: result.binding,
    terminated_pid: result.terminated_pid ?? null,
    note: 'the engine is reloading. The daemon, the authority, the memory and this screen all stay up.',
  };
}

/**
 * Re-apply the persisted selection at boot. This runs BEFORE the supervisor
 * starts the engine, so the engine's FIRST load already uses the tier the
 * operator chose - rather than loading the resident and then replacing it.
 */
export async function applyPersistedSelection() {
  const state = readState();
  const id = state.selected_tier || 'cipher';
  // Boot must never block the port owner on an unbounded degraded-volume hash.
  // Only a successful identity verification already cached in this process is
  // applied automatically; a fresh verification remains an explicit action.
  const admission = await admitTier(id, { cachedOnly: true });
  if (!admission.ok) {
    // The chosen model is not there (or not admissible). Fall back to the
    // certified resident rather than starting nothing.
    return { applied: false, requested: id, reason: admission.error, detail: admission.detail };
  }
  const tier = admission.tier;
  applyBinding({
    model: tier.file,
    ctx: String(tier.placement.ctx),
    n_gpu_layers: tier.placement.n_gpu_layers,
    cpu_tensor: tier.placement.cpu_tensor || '',
    threads: tier.placement.threads,
    // A tier that names its batch / ubatch gets them (a big model on a 6 GB
    // card needs the smaller compute buffers); a tier that does not gets the
    // supervisor default, never the previous tier's leftover.
    batch: tier.placement.batch != null ? String(tier.placement.batch) : ENGINE_BATCH,
    ubatch: tier.placement.ubatch != null ? String(tier.placement.ubatch) : ENGINE_UBATCH,
    // A tier that names its KV sizing gets it; a tier that does not gets the
    // engine's own default rather than an invented one.
    swa_full: tier.placement.swa_full ?? null,
    tier_id: tier.id,
    tier_label: tier.label,
  });
  return { applied: true, requested: id, tier: tier.id, label: tier.label, model: tier.file };
}
