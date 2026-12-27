// 01 LOCAL - the LIVE operator control.
// Wake-ready is a session mode, not proof of continuous microphone capture.

const IDS = { state: 'live-state', capture: 'live-capture', note: 'live-note', toggle: 'live-toggle' };

export function liveControlModel(body, httpStatus = 200) {
  const value = body && body.result;
  if (httpStatus < 200 || httpStatus >= 300 || !value || value.schema !== 'cipher-voice-live/1') {
    return {
      state: 'UNREADABLE', capture: 'CAPTURE NOT REPORTED',
      note: 'UNREACHABLE: /api/voice/live did not return a LIVE status.',
      action: 'TURN LIVE ON', nextOn: true, disabled: true,
    };
  }
  const on = value.on === true;
  const refused = value.ok === false;
  const capture = value.capture;
  const flowing = capture && capture.audio_flowing;
  const listening = capture && capture.continuous_loop === 'WAKE_DETECTOR_LISTENING';
  const captureText = !capture
    ? 'CAPTURE NOT REPORTED'
    : flowing === true
      ? 'ONE-SHOT RECORDING ACTIVE'
      : listening
        ? 'WAKE DETECTOR LISTENING'
        : flowing === false
          ? 'NO CONTINUOUS CAPTURE'
          : 'CAPTURE NOT REPORTED';
  let note;
  if (refused) {
    note = String(value.error || 'LIVE_REQUEST_REFUSED') + ': ' + (Array.isArray(value.missing) && value.missing.length ? value.missing.join('; ') : 'the daemon refused the change');
  } else if (!on && value.qualified !== true) {
    note = 'LIVE unavailable: ' + (Array.isArray(value.missing) && value.missing.length ? value.missing.join('; ') : 'prerequisite not reported');
  } else if (on && flowing === true) {
    note = 'Wake-word mode is armed; a recording is active now. This does not prove continuous wake-word capture.';
  } else if (on && listening) {
    note = 'Wake-word mode is armed and the microphone is open for the wake detector only. Nothing is transcribed and no model runs until the wake word is heard.';
  } else if (on) {
    note = 'Wake-word mode is armed; the microphone is not continuously captured.';
  } else {
    note = 'Push-to-talk is the default. LIVE is off; the microphone is closed.';
  }
  return {
    state: refused ? 'REFUSED' : on ? 'ARMED' : 'OFF',
    capture: captureText,
    note,
    action: on ? 'TURN LIVE OFF' : 'TURN LIVE ON',
    nextOn: !on,
    disabled: !on && value.qualified !== true,
  };
}

async function readResponse(response) {
  let body = null;
  try { body = JSON.parse(await response.text()); } catch { body = null; }
  return { body, status: response.status };
}

export function createLiveController({ document, fetch, setInterval }) {
  const state = { csrf: null, busy: false, model: null, bound: false };
  const node = (id) => document.getElementById(id);
  function paint(model) {
    state.model = model;
    if (node(IDS.state)) node(IDS.state).textContent = model.state;
    // D004: the collapsed LIVE row mirrors the LIVE card's own state at the
    // moment it paints, so it can never read stale against the card.
    const section = node(IDS.state) && node(IDS.state).closest ? node(IDS.state).closest('section.card') : null;
    const sum = section && typeof section.querySelector === 'function' ? section.querySelector('.card-sum') : null;
    if (sum) sum.textContent = 'LIVE · ' + String(model.state || 'NOT READ');
    if (node(IDS.capture)) node(IDS.capture).textContent = model.capture;
    if (node(IDS.note)) node(IDS.note).textContent = model.note;
    if (node(IDS.toggle)) {
      node(IDS.toggle).textContent = state.busy ? 'WORKING' : model.action;
      node(IDS.toggle).disabled = state.busy || model.disabled;
    }
  }
  async function refresh() {
    try {
      const answer = await readResponse(await fetch('/api/voice/live'));
      paint(liveControlModel(answer.body, answer.status));
    } catch {
      paint(liveControlModel(null, 0));
    }
  }
  async function setOn(on) {
    if (state.busy) return;
    state.busy = true;
    paint(state.model || liveControlModel(null, 0));
    try {
      const headers = { 'content-type': 'application/json' };
      if (state.csrf) headers['x-cipher-csrf'] = state.csrf;
      const answer = await readResponse(await fetch('/api/voice/live', {
        method: 'POST', headers, body: JSON.stringify({ on: on === true }),
      }));
      state.busy = false;
      paint(liveControlModel(answer.body, answer.status));
    } catch {
      state.busy = false;
      paint(liveControlModel(null, 0));
    }
  }
  async function boot() {
    if (!state.bound && node(IDS.toggle)) {
      node(IDS.toggle).addEventListener('click', () => setOn(state.model ? state.model.nextOn : true));
      state.bound = true;
    }
    try {
      const session = await readResponse(await fetch('/api/session'));
      state.csrf = session.body && session.body.csrf ? String(session.body.csrf) : null;
    } catch { state.csrf = null; }
    await refresh();
    setInterval(refresh, 5000);
  }
  return { boot, refresh, setOn };
}

if (typeof document !== 'undefined') {
  const controller = createLiveController({ document, fetch: fetch.bind(globalThis), setInterval });
  controller.boot();
}
