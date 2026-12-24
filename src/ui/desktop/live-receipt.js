// The LIVE card readout for voice stage timings.
//
// Pure formatting + the browser controller, with NO node imports so the same
// module is served to the face (/desktop/live-receipt.js) and imported by the
// terminal command. A stage that did not run prints NOT RUN with its reason -
// never zero milliseconds, and never an invented duration.

export function stageLine(stage) {
  const name = String(stage && stage.stage ? stage.stage : 'STAGE').padEnd(8);
  if (!stage || stage.ran !== true) {
    const reason = typeof stage?.reason === 'string' && stage.reason ? stage.reason : 'reason not recorded';
    return name + ' NOT RUN - ' + reason;
  }
  const ms = typeof stage.ms === 'number' && Number.isFinite(stage.ms)
    ? Math.round(stage.ms) + ' ms'
    : 'duration NOT RECORDED';
  const status = stage.ok === true
    ? 'ok'
    : stage.ok === false
      ? 'failed' + (stage.error ? ' (' + stage.error + ')' : '')
      : 'ran';
  return name + ' ' + ms.padEnd(10) + ' ' + status;
}

export function receiptLines(receipt) {
  const r = receipt && typeof receipt === 'object' ? receipt : {};
  const stages = Array.isArray(r.stages) ? r.stages : [];
  const outcome = r.ok === true ? 'ok' : 'FAILED' + (r.error ? ' (' + r.error + ')' : '');
  const total = typeof r.total_ms === 'number' && Number.isFinite(r.total_ms)
    ? Math.round(r.total_ms) + ' ms total'
    : 'total NOT RECORDED';
  const head = 'VOICE TURN ' + outcome
    + ' - ' + total
    + ' - input ' + (r.input_source || 'not named')
    + ' - microphone ' + (r.microphone_opened === true ? 'opened' : 'not opened');
  return [head, ...stages.map(stageLine)];
}

export function liveReceiptModel(body, httpStatus = 200) {
  const value = body && body.result;
  if (httpStatus < 200 || httpStatus >= 300 || !value || value.schema !== 'cipher-voice-live/1') {
    return {
      readable: false,
      headline: 'NOT READ',
      stages: ['NOT MEASURED - /api/voice/live did not return a LIVE status.'],
      lines: [],
      note: 'UNREACHABLE: /api/voice/live did not return a LIVE status.',
    };
  }
  const latest = value.latest_turn;
  if (!latest || typeof latest !== 'object' || !Array.isArray(latest.stages)) {
    return {
      readable: true,
      headline: 'NO TURN',
      stages: [],
      lines: [],
      note: 'No voice turn has been recorded yet.',
    };
  }
  const stages = latest.stages.map(stageLine);
  const outcome = latest.ok === true ? 'ok' : 'FAILED' + (latest.error ? ' (' + latest.error + ')' : '');
  return {
    readable: true,
    headline: 'LATEST TURN ' + outcome + (typeof latest.at === 'string' ? ' at ' + latest.at : ''),
    stages,
    lines: receiptLines(latest),
    note: 'Latest voice turn ' + outcome + ' - ' + stages.length + ' stage(s)',
  };
}

export function createLiveReceipt({ document, fetch, setInterval }) {
  const node = (id) => document.getElementById(id);
  function paint(model) {
    if (node('live-turn')) node('live-turn').textContent = model.note;
    if (node('live-stages')) {
      const text = model.stages.length
        ? model.stages.join('\n')
        : (model.readable ? 'NO VOICE TURN RECORDED' : 'STAGE TIMINGS NOT READ');
      node('live-stages').textContent = text;
    }
  }
  async function refresh() {
    try {
      const response = await fetch('/api/voice/live');
      let body = null;
      try { body = JSON.parse(await response.text()); } catch { body = null; }
      paint(liveReceiptModel(body, response.status));
    } catch {
      paint(liveReceiptModel(null, 0));
    }
  }
  let bound = false;
  async function boot() {
    await refresh();
    if (!bound && typeof setInterval === 'function') {
      bound = true;
      setInterval(refresh, 5000);
    }
  }
  return { boot, refresh, paint };
}

if (typeof document !== 'undefined') {
  const controller = createLiveReceipt({ document, fetch: fetch.bind(globalThis), setInterval });
  controller.boot();
}
