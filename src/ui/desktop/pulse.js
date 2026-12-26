// THE ENGINE PULSE — the heartbeat IS the output itself.
//
// Contract (owner, 2026-12-18; amended 2026-12-23; amended again 2026-12-24
// after he reported it beating with nothing moving):
//   * FLAT at idle. No live turn -> nothing beats.
//   * A BEAT IS AN EVENT, NEVER A CLOCK. The heart beats only when something
//     is moving or the model is outputting: an output chunk, a reasoning
//     summary chunk, a tool starting or finishing. A live turn that is
//     prefilling or waiting produces no beat at all.
//   * While output chunks arrive, beats are paced by their measured arrival
//     rate (clamped for legibility); when output stops, the last beats scroll
//     out of the 4 s strip and the line is flat again. A closed turn adds no
//     new beat, and its beats are not wiped: a reply that finished in a tenth
//     of a second still leaves the beat it earned.
//   * The colour names what the model is doing: working, replying, tool
//     calling, searching, debugging, or a faulted turn.
//
// Every input is a real frame from the truth layer:
//   turn frames      (state open|closed, phase prefill|decode|null,
//                     activity task|conversation|null, outcome)
//   model.delta      (one output chunk arriving from the engine stream)
//   execution.trace  (tool.execution.started/completed with the real tool name,
//                     model.reasoning_summary.delta/.completed - the summary
//                     IS output)
//
// The pacing bounds exist for legibility and are named: BEAT_MIN_MS is the
// fastest visible beat, BEAT_MAX_MS the slowest. Nothing here runs on a
// decorative clock: a machine with nothing moving is always a flat line.

export const PULSE = Object.freeze({
  IDLE: 'idle',
  WORKING: 'working',
  REPLYING: 'replying',
  TOOL: 'tool',
  SEARCHING: 'searching',
  DEBUGGING: 'debugging',
  ERROR: 'error',
});

export const PULSE_WIDTH = 300;
export const PULSE_HEIGHT = 60;
export const PULSE_BASE_Y = 34;
export const PULSE_WINDOW_MS = 4000;   // the strip scrolls the last 4 s of output
export const BEAT_MIN_MS = 200;        // fastest visible beat: 5 per second
export const BEAT_MAX_MS = 1600;       // slowest: a very slow stream still beats
export const OUTPUT_QUIET_MS = 1400;   // no chunk for this long => output stopped
// THE BUILD ORB spin: period = SPIN_BASE_MS / measured chunks per second, clamped.
// Idle = no spin; a running tool with no output chunks spins at SPIN_MAX_MS.
export const SPIN_BASE_MS = 6000;
export const SPIN_MIN_MS = 500;
export const SPIN_MAX_MS = 4000;
export const ERROR_HOLD_MS = 2600;

// One beat complex, x-offset and y-offset from the baseline. Kept narrow
// enough that beats at the fastest rate (15 units apart on the strip) do not
// collide: P-QRS-T in 12 units.
const COMPLEX = [
  [-6, 0], [-3, -4], [-1, 0], [0, 6], [1, -24], [2, 10], [3, 0], [4.5, -5], [6, 0],
];

export function flatPoints() {
  return '0,' + PULSE_BASE_Y + ' ' + PULSE_WIDTH + ',' + PULSE_BASE_Y;
}

// Which activity does this tool name stand for? Real tool names only.
export function toolActivity(tool) {
  const name = String(tool || '').toLowerCase();
  if (!name) return PULSE.TOOL;
  if (/(^|_)(gdb|lldb|pytest|ctest|debug)(_|$)|test_execute|build_execute|eslint/.test(name)) return PULSE.DEBUGGING;
  if (/search|find|grep|glob|locate|web_search|doc_find/.test(name)) return PULSE.SEARCHING;
  return PULSE.TOOL;
}

// The interval between beats for a measured chunk-arrival rate (chunks/s).
export function beatIntervalMs(ratePerSecond) {
  const r = Number(ratePerSecond);
  if (!Number.isFinite(r) || r <= 0) return null;
  const ms = Math.round(1000 / r);
  return Math.max(BEAT_MIN_MS, Math.min(BEAT_MAX_MS, ms));
}

// The polyline for a set of beat timestamps, as of now. Beats outside the
// visible strip are not drawn; no beats means the flat baseline.
export function ecgPoints(beats, now, { windowMs = PULSE_WINDOW_MS, width = PULSE_WIDTH, baseY = PULSE_BASE_Y } = {}) {
  const list = (Array.isArray(beats) ? beats : [])
    .filter((t) => Number.isFinite(t) && t >= now - windowMs && t <= now)
    .sort((a, b) => a - b);
  if (!list.length) return flatPoints();
  const out = [['0', String(baseY)]];
  let lastX = -Infinity;
  for (const t of list) {
    const cx = ((t - (now - windowMs)) / windowMs) * width;
    if (cx < 4 || cx > width - 4) continue;
    if (cx - lastX < 12) continue; // would collide with the previous complex
    for (const [dx, dy] of COMPLEX) {
      const y = Math.max(2, Math.min(PULSE_HEIGHT - 2, baseY + dy));
      out.push([(cx + dx).toFixed(1), String(Math.round(y * 10) / 10)]);
    }
    lastX = cx + 6;
  }
  out.push([String(width), String(baseY)]);
  return out.map((p) => p.join(',')).join(' ');
}

// A single, centred complex — for the reduced-motion surface, which shows the
// activity and colour but does not scroll.
// The BUILD orb spin period for a measured chunk rate (chunks/s): null when
// there is no rate (the caller keeps the orb still).
export function orbSpinMs(ratePerSecond) {
  const r = Number(ratePerSecond);
  if (!Number.isFinite(r) || r <= 0) return null;
  return Math.max(SPIN_MIN_MS, Math.min(SPIN_MAX_MS, Math.round(SPIN_BASE_MS / r)));
}

export function staticBeatPoints() {
  return ecgPoints([PULSE_WINDOW_MS / 2], PULSE_WINDOW_MS);
}

export function createPulse({ now = () => Date.now() } = {}) {
  const s = {
    live: false, phase: null, task: false, tool: null,
    deltas: [], lastDeltaAt: 0, beats: [], lastBeatAt: 0,
    outcome: null, outcomeAt: 0,
  };

  function prune(t) {
    const cutDelta = t - 1000;
    while (s.deltas.length && s.deltas[0] < cutDelta) s.deltas.shift();
    const cutBeat = t - PULSE_WINDOW_MS;
    while (s.beats.length && s.beats[0] < cutBeat) s.beats.shift();
  }

  function onTurn(frame) {
    if (!frame || typeof frame !== 'object') return;
    const t = now();
    if (frame.state === 'open') {
      s.live = true;
      s.phase = frame.phase === 'prefill' || frame.phase === 'decode' ? frame.phase : null;
      if (frame.activity === 'task') s.task = true;
      s.outcome = null;
    } else if (frame.state === 'closed') {
      // The turn is over: nothing new beats. The beats it earned are NOT
      // wiped - they scroll out of the 4 s strip, so a reply that finished in
      // a tenth of a second still leaves the beat the operator earned.
      s.live = false; s.phase = null; s.tool = null; s.task = false;
      s.outcome = frame.outcome ? String(frame.outcome) : 'ok';
      s.outcomeAt = t;
    }
  }

  // A beat is an event. The measured chunk rate paces it: a fast stream merges
  // into legible beats, a slow one beats on every chunk, and an isolated event
  // (a tool starting) beats at once.
  function requestBeat(t) {
    if (!s.live) return; // nothing beats outside a live turn
    const interval = beatIntervalMs(s.deltas.length) ?? 0;
    if (s.lastBeatAt === 0 || t - s.lastBeatAt >= interval) {
      s.beats.push(t);
      s.lastBeatAt = t;
    }
  }

  function noteDelta() {
    const t = now();
    s.deltas.push(t);
    s.lastDeltaAt = t;
    prune(t);
    requestBeat(t);
  }

  function onTrace(ev) {
    if (!ev || typeof ev !== 'object') return;
    const kind = String(ev.kind || '');
    const data = ev.data && typeof ev.data === 'object' ? ev.data : {};
    if (kind === 'tool.execution.started') {
      s.tool = String(data.tool || 'tool');
      s.task = true;
      requestBeat(now()); // something is moving
    } else if (kind === 'tool.execution.completed') {
      s.tool = null;
      requestBeat(now()); // something moved
    } else if (kind === 'model.reasoning_summary.delta' || kind === 'model.reasoning_summary.completed') {
      // THE SUMMARY IS OUTPUT. The contract says the heart beats whenever output
      // chunks arrive, and the declared summary channel arrives as an
      // execution.trace frame rather than a model.delta one, so it drives the
      // pulse exactly as a reply chunk does. An empty chunk is not output.
      if (typeof data.text === 'string' && data.text) noteDelta();
    }
  }

  // The 5 s /api/turn poll is the fallback when the SSE frame was missed.
  function syncTurn(snap) {
    if (!snap || typeof snap !== 'object') return;
    if (snap.live === true) {
      s.live = true;
      s.phase = snap.phase === 'prefill' || snap.phase === 'decode' ? snap.phase : null;
      if (snap.activity === 'task') s.task = true;
      s.outcome = null;
    } else if (s.live) {
      s.live = false; s.phase = null; s.tool = null; s.task = false;
      s.outcome = snap.outcome ? String(snap.outcome) : 'ok';
      s.outcomeAt = now();
    }
  }

  function streaming() {
    const t = now();
    return s.live === true && s.tool === null && s.lastDeltaAt > 0 && (t - s.lastDeltaAt) <= OUTPUT_QUIET_MS;
  }

  function activity() {
    const t = now();
    if (s.live && s.tool) return toolActivity(s.tool);
    if (s.live) return streaming() ? PULSE.REPLYING : PULSE.WORKING;
    if (s.outcome && s.outcome !== 'ok' && (t - s.outcomeAt) <= ERROR_HOLD_MS) return PULSE.ERROR;
    return PULSE.IDLE;
  }

  function wave(t = now()) {
    return { activity: activity(), points: ecgPoints(s.beats, t) };
  }

  function step() {
    const t = now();
    prune(t);
    return wave(t);
  }

  // Is something moving right now? The reduced-motion surface shows one static
  // complex only while output or a tool is in flight.
  function beating() {
    return streaming() || s.tool !== null;
  }

  // Measured output chunk rate: chunks that arrived in the last second.
  function rate() {
    prune(now());
    return s.deltas.length;
  }

  return { onTurn, noteDelta, onTrace, syncTurn, step, wave, activity, streaming, beating, rate, state: s };
}
