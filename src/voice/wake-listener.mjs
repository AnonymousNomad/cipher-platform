// THE ALWAYS-ON WAKE LISTENER.
//
// LIVE is the operator's switch, and this is what actually listens when it is
// on. The listener captures SHORT WINDOWS, runs the local keyword spotter on
// each one, and hands a detection to the voice turn.
//
// IT LISTENS; IT DOES NOT THINK. Nothing here transcribes, calls a model or
// touches the network. The wake detector runs on the CPU, locally, and the
// expensive stages only run after a detection - which is the whole reason the
// hot word exists.
//
// THE GATES ARE NOT OPTIONAL:
//   - the loop only runs while the operator has LIVE on;
//   - it suspends while Cipher is SPEAKING, so the platform cannot wake
//     itself (the product's own law: wake_suspended_for_tts);
//   - a detection runs ONE turn, and the captured window is deleted after it.

import fs from 'node:fs';
import path from 'node:path';
import { detectKeyword } from './kws-runtime.mjs';

export const WAKE_LISTENER_SCHEMA = 'cipher-voice-wake-listener/1';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let state = {
  running: false,
  suspended: false,
  windows: 0,
  detections: 0,
  last_detection: null,
  last_turn: null,
  errors: [],
  started_at: null,
  stopped_at: null,
};

let control = null;

/** The listener's own state. It reports what happened, never what was hoped. */
export function listenerStatus() {
  return { schema: WAKE_LISTENER_SCHEMA, ...state };
}

/** The operator's stop. It takes effect at the next window boundary. */
export function stopWakeListener() {
  if (control) control.stop = true;
  return listenerStatus();
}

export function suspendListener() { state.suspended = true; }
export function resumeListener() { state.suspended = false; }

export async function defaultCapture({ duration_s, device }) {
  // A NAMED FILE IS A MEASUREMENT SEAM. The capture boundary can be pointed at
  // a WAV file instead of the microphone, which is how the wake path is proven
  // without a microphone. It is inert unless the environment names a file, and
  // the file is COPIED because the listener deletes every window it captures.
  const source = process.env.CIPHER_WAKE_SOURCE_FILE;
  if (source) {
    const { captureFromFile } = await import('../capabilities/audio.mjs');
    return captureFromFile(source, { duration_s });
  }
  const { captureWindow } = await import('../capabilities/audio.mjs');
  return captureWindow({ duration_s, device });
}

function defaultUnlink(file) {
  // THE WINDOW DIRECTORY GOES WITH THE WINDOW. Each capture makes its own
  // temporary directory, so deleting only the file would leave one directory
  // behind every window - invisible in a short run, real over an hour.
  try { fs.rmSync(file, { force: true }); } catch { /* best effort */ }
  try { fs.rmdirSync(path.dirname(file)); } catch { /* the directory holds something else, or is already gone */ }
}

/**
 * Start the listener. Everything that touches the machine is a seam, so the
 * loop can be tested without a microphone, without a model and without a
 * network. It runs until stopWakeListener() is called, so the caller does
 * NOT await it in production.
 */
export async function startWakeListener({
  window_s = 2,
  device = null,
  capture = defaultCapture,
  detect = detectKeyword,
  onWake = null,
  shouldSuspend = () => false,
  pace_ms = 0,
  wait = sleep,
  unlink = defaultUnlink,
} = {}) {
  if (state.running) return listenerStatus();
  const ctl = { stop: false };
  control = ctl;
  state = {
    ...state,
    running: true,
    suspended: false,
    windows: 0,
    detections: 0,
    last_detection: null,
    last_turn: null,
    errors: [],
    started_at: new Date().toISOString(),
    stopped_at: null,
  };
  try {
    while (!ctl.stop) {
      if (shouldSuspend()) {
        state.suspended = true;
        await wait(120);
        continue;
      }
      state.suspended = false;
      let cap = null;
      try {
        cap = await capture({ duration_s: window_s, device });
      } catch (error) {
        cap = { ok: false, error: 'CAPTURE_FAILED', detail: String(error && error.message ? error.message : error) };
      }
      if (!cap || cap.ok !== true) {
        state.errors = [...state.errors.slice(-9), { at: new Date().toISOString(), error: cap?.error ?? 'CAPTURE_FAILED', detail: cap?.detail ?? null }];
        await wait(400);
        continue;
      }
      state.windows += 1;
      let det = null;
      try {
        det = await detect(cap.file);
      } catch (error) {
        det = { ok: false, detections: [], error: String(error && error.message ? error.message : error) };
      }
      const hits = Array.isArray(det?.detections) ? det.detections : [];
      if (!hits.length) {
        unlink(cap.file);
        // THE LOOP YIELDS TO THE EVENT LOOP. The daemon serves HTTP while the
        // listener runs, and a loop that only awaits resolved promises would
        // starve every timer in the process.
        await wait(pace_ms);
        continue;
      }
      state.detections += 1;
      state.last_detection = {
        at: new Date().toISOString(),
        keyword: hits[0].keyword ?? null,
        start_s: hits[0].start_s ?? null,
        end_s: hits[0].end_s ?? null,
      };
      let receipt = null;
      try {
        receipt = onWake ? await onWake(cap.file, { ms: cap.ms ?? null, duration_s: window_s, device: cap.device ?? device, source: cap.source ?? 'microphone' }) : null;
      } catch (error) {
        receipt = { ok: false, error: 'WAKE_TURN_FAILED', detail: String(error && error.message ? error.message : error) };
      }
      state.last_turn = receipt;
      unlink(cap.file);
      await wait(pace_ms);
    }
  } finally {
    state.running = false;
    state.stopped_at = new Date().toISOString();
    control = null;
  }
  return listenerStatus();
}
