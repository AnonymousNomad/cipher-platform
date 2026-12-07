// Cipher Droid — overlay host.
//
// A small, always-on-top, TRANSPARENT, non-focus-stealing window that hosts
// the droid and reports its state from the Cipher daemon.
//
// Why a native overlay rather than a browser window:
//   - a browser window cannot be transparent or reliably always-on-top;
//   - a WPF layered window is per-pixel alpha, hardware-composited, and
//     does not steal focus (WS_EX_NOACTIVATE);
//   - it costs one small process and no downloads.
//
// The window is drawn by the companion EXE (see droid/overlay/), which polls
// this daemon for state. This module is the daemon side of that contract:
// it publishes the droid's state and receives the droid's interactions.

import { bus } from '../events.mjs';
import { droidState } from './state.mjs';
import { health } from '../engine/covert-client.mjs';
import { supervisorState } from '../engine/supervisor.mjs';
import { recentEvidence } from '../evidence.mjs';

let current = droidState();

// The daemon's own presence state (set by the router/server) maps onto the
// droid's vocabulary.
const MAP = {
  idle: 'resting',
  listening: 'listening',
  thinking: 'thinking',
  speaking: 'speaking',
  working: 'working',
  curious: 'resting',
  amused: 'resting',
  observant: 'resting',
  concerned: 'blocked',
  sleeping: 'sleeping',
};

export function setDroidPresence(name, detail = null) {
  const next = MAP[name] || 'resting';
  const changed = current.state !== next;
  // Returning to rest clears the previous moment's detail, so the droid never
  // shows "working on it" while it is actually resting.
  const resolved = detail ?? (next === 'resting' ? null : current.detail);
  current = { ...current, state: next, detail: resolved, at: new Date().toISOString() };
  if (changed) bus.publish({ type: 'droid', droid: current });
  return current;
}

export function setDroidVoice(level) {
  const v = Math.max(0, Math.min(1, Number(level) || 0));
  if (Math.abs(v - current.voice_level) < 0.02) return current;
  current = { ...current, voice_level: v, at: new Date().toISOString() };
  return current;
}

export function setDroidMic(mode) {
  current = { ...current, mic: mode, at: new Date().toISOString() };
  bus.publish({ type: 'droid', droid: current });
  return current;
}

export async function refreshDroidState() {
  const sup = supervisorState();
  let engine = 'offline';
  if (sup.ready) engine = 'ready';
  else if (sup.running || sup.reason === 'STARTING') engine = 'starting';

  // The most recent mission receipt is the mission, if there is one.
  let mission = null;
  try {
    const evs = recentEvidence(50);
    const last = [...evs].reverse().find((e) => e.kind === 'mission_receipt');
    if (last) mission = last.mission || null;
  } catch { /* no ledger yet */ }

  current = {
    ...current,
    engine,
    mission,
    at: new Date().toISOString(),
  };
  return current;
}

export function getDroidState() {
  return { ...current };
}

// ---------------------------------------------------------------------------
// The droid's interactions come back over HTTP.
//   single click  -> open the small chat bubble (the droid posts 'bubble')
//   double click  -> open the full Glacier Ocean control deck ('deck')
//   drag          -> the overlay moves itself and posts its new position
// The droid's action vocabulary. MEASURED 2026-12-05: the route accepted ANY
// action, defaulted a missing one to the literal string 'unknown', recorded
// it, published it and answered 200 { ok: true } - so an action the daemon
// does not understand was reported as one that had happened.
export const DROID_ACTIONS = Object.freeze(['move', 'deck', 'bubble', 'mic_on', 'mic_off', 'pause']);

export function recordDroidAction(action, detail = null) {
  if (typeof action !== 'string' || !action) {
    const error = new Error('DROID_ACTION_REQUIRED');
    error.code = 'DROID_ACTION_REQUIRED';
    throw error;
  }
  if (!DROID_ACTIONS.includes(action)) {
    const error = new Error('DROID_ACTION_UNKNOWN');
    error.code = 'DROID_ACTION_UNKNOWN';
    error.action = action;
    throw error;
  }
  const entry = {
    schema: 'cipher-droid-action/1',
    action,
    detail,
    at: new Date().toISOString(),
  };
  bus.publish({ type: 'droid_action', ...entry });
  return entry;
}
