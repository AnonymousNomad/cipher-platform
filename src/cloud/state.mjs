// THE OPERATOR'S CLOUD PROVIDER STATE - the only place a provider may be
// enabled or a ceiling changed.
//
// THREE LAWS:
//   1. every provider reads OFF until the operator enables it;
//   2. a provider cannot be enabled without a spend ceiling;
//   3. only the operator may change either. A model cannot, and the harness
//      has no tool that could do it on a model's behalf - the
//      provider-change capability class is DENY and no tool carries it.
//
// Every write is atomic (temporary file then rename) and READ BACK before it
// is reported as written, because this state lives on a volume with recorded
// media errors and a write that silently did not land would read as OFF.

import fs from 'node:fs';
import path from 'node:path';
import { cloudProviderSlots, slotById } from './providers.mjs';

export const PROVIDER_STATE_SCHEMA = 'cipher-cloud-provider-state/1';

// A NUMBER, AND ONLY A NUMBER. Number(null) is 0, so a coercing helper would
// read an unbounded ceiling as a zero ceiling and refuse every call for a
// reason the operator never wrote.
function boundedNumber(value) {
  if (typeof value !== 'number') return null;
  return Number.isFinite(value) && value >= 0 ? value : null;
}

function hasBound(ceiling) {
  return Boolean(ceiling) && (ceiling.tokens !== null || ceiling.cost !== null);
}

function defaultState() {
  const slots = {};
  for (const slot of cloudProviderSlots()) {
    slots[slot.id] = {
      enabled: false,
      enabled_by: null,
      enabled_at: null,
      ceiling: { tokens: null, cost: null, unit: slot.billing_unit },
      ceiling_set_at: null,
    };
  }
  return { schema: PROVIDER_STATE_SCHEMA, slots };
}

// THE TABLE IS THE SOURCE OF TRUTH FOR WHAT EXISTS. A slot that is no longer
// declared cannot stay enabled in a stale file, and a slot that is declared
// but absent from the file reads OFF.
export function readProviderState(file) {
  const state = defaultState();
  let raw = null;
  try {
    raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    if (fs.existsSync(file)) state.read_error = 'STATE_FILE_UNREADABLE';
    return state;
  }
  const stored = raw && typeof raw === 'object' && raw.slots && typeof raw.slots === 'object' ? raw.slots : {};
  for (const slot of cloudProviderSlots()) {
    const entry = stored[slot.id];
    if (!entry || typeof entry !== 'object') continue;
    state.slots[slot.id] = {
      enabled: entry.enabled === true,
      enabled_by: entry.enabled_by === 'operator' ? 'operator' : null,
      enabled_at: typeof entry.enabled_at === 'string' ? entry.enabled_at : null,
      ceiling: {
        tokens: boundedNumber(entry.ceiling && entry.ceiling.tokens),
        cost: boundedNumber(entry.ceiling && entry.ceiling.cost),
        unit: slot.billing_unit,
      },
      ceiling_set_at: typeof entry.ceiling_set_at === 'string' ? entry.ceiling_set_at : null,
    };
  }
  return state;
}

function writeState(file, state) {
  const dir = path.dirname(file);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = file + '.tmp-' + process.pid + '-' + Date.now();
  // A read-side marker such as read_error is a reading, not operator state,
  // so it is never persisted.
  fs.writeFileSync(tmp, JSON.stringify({ schema: PROVIDER_STATE_SCHEMA, slots: state.slots }, null, 2) + '\n', 'utf8');
  fs.renameSync(tmp, file);
  // THE WRITE IS NOT TRUSTED UNTIL IT IS READ BACK. On a volume with
  // recorded media errors a rename can report success over nothing.
  const back = readProviderState(file);
  if (JSON.stringify(back.slots) !== JSON.stringify(state.slots)) {
    return { ok: false, error: 'STATE_WRITE_NOT_VERIFIED' };
  }
  return { ok: true, state: back };
}

function requireOperator(actor) {
  return actor === 'operator' ? null : { ok: false, error: 'OPERATOR_ONLY' };
}

// THE RATE TABLE IS THE OPERATOR'S, AND AN ABSENT TABLE IS NOT A ZERO RATE.
// With no verified rate the meter reports the cost as NOT_REPORTED; it never
// invents a price.
export function readRateTable(file) {
  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  } catch {
    return {};
  }
}

export function setCeiling({ file, slot, ceiling, actor, now = () => new Date().toISOString() } = {}) {
  const refused = requireOperator(actor);
  if (refused) return refused;
  if (!slotById(slot)) return { ok: false, error: 'UNKNOWN_PROVIDER_SLOT', detail: String(slot || '') };
  const next = {
    tokens: boundedNumber(ceiling && ceiling.tokens),
    cost: boundedNumber(ceiling && ceiling.cost),
  };
  if (!hasBound(next)) return { ok: false, error: 'CEILING_REQUIRED' };
  const state = readProviderState(file);
  state.slots[slot].ceiling = { ...next, unit: state.slots[slot].ceiling.unit };
  state.slots[slot].ceiling_set_at = now();
  return writeState(file, state);
}

export function setProviderEnabled({ file, slot, enabled, actor, now = () => new Date().toISOString() } = {}) {
  const refused = requireOperator(actor);
  if (refused) return refused;
  if (!slotById(slot)) return { ok: false, error: 'UNKNOWN_PROVIDER_SLOT', detail: String(slot || '') };
  const state = readProviderState(file);
  if (enabled === true && !hasBound(state.slots[slot].ceiling)) {
    return { ok: false, error: 'CEILING_REQUIRED', detail: slot };
  }
  state.slots[slot].enabled = enabled === true;
  state.slots[slot].enabled_by = enabled === true ? 'operator' : null;
  state.slots[slot].enabled_at = enabled === true ? now() : null;
  return writeState(file, state);
}
