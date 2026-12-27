// 01 LOCAL - LIVE METRICS. A metric without a reading is NOT MEASURED, which is
// its own state and never a zero.

const $ = (id) => document.getElementById(id);
// The route the product really serves. The reference face labels this card with
// a route that does not exist, and a card that names a route it does not read
// is a defect, so the label and the read are the same string.
const TELEMETRY_ROUTE = '/api/workshop/telemetry';

async function readJson(path) {
  try {
    const res = await fetch(path);
    const text = await res.text();
    if (!res.ok) return { ok: false, status: res.status, body: null };
    try { return { ok: true, status: res.status, body: JSON.parse(text) }; } catch { return { ok: false, status: res.status, body: null }; }
  } catch {
    return { ok: false, status: 0, body: null };
  }
}

/** Whether the engine ANSWERED. A probe that missed its deadline is not an answer. */
export function engineAnswered(b) {
  const engineAnswered = b.ok === true && b.reachable === true;
  return engineAnswered;
}

function text(id, value) { const node = $(id); if (node) node.textContent = String(value); }

// A reading is a TRI-STATE, never a bare number: VALUE, UNAVAILABLE, UNSUPPORTED
// or STALE. A sensor that is absent and a sensor reading zero are different
// facts, so each state is shown as itself.
function show(entry) {
  if (!entry || typeof entry !== 'object') return 'NOT MEASURED';
  const unit = entry.unit ? ' ' + entry.unit : '';
  if (entry.state === 'VALUE' && typeof entry.value === 'number') return entry.value.toLocaleString('en-US') + unit;
  if (entry.state === 'STALE' && typeof entry.value === 'number') {
    return entry.value.toLocaleString('en-US') + unit + ' - STALE ' + Math.round((entry.age_ms || 0) / 1000) + ' S';
  }
  if (entry.state === 'UNAVAILABLE' || entry.state === 'UNSUPPORTED') return entry.state;
  return 'NOT MEASURED';
}

// THE PLACEMENT IS THE ENGINE'S OWN READING, and it is only shown when the
// engine answered. A refusal to place on the GPU is named, not hidden.
function placement(engineBody, answered) {
  if (!answered) return 'ENGINE NOT ANSWERED';
  const device = engineBody && engineBody.device && typeof engineBody.device === 'object' ? engineBody.device : null;
  if (!device) return 'NOT MEASURED';
  if (device.refused === true) return 'CPU WHILE GPU REQUESTED';
  const layers = typeof device.n_gpu_layers === 'number' ? device.n_gpu_layers + ' layers' : 'layers not reported';
  return layers + ' - ' + String(device.device_name || device.canonicality || 'device not named');
}

export function paintResources(telemetry, engineBody) {
  const answered = engineAnswered(engineBody || { ok: false, reachable: false });
  text('res-place', placement(engineBody, answered));
  // D004: the collapsed LIVE METRICS row carries a state token, never a raw
  // NOT MEASURED line - the tri-state readings stay on the card itself.
  paintMetricsSummary(telemetry);
  if (!telemetry || telemetry.ok !== true || !telemetry.body) {
    text('res-cpu', 'NOT MEASURED'); text('res-mem', 'NOT MEASURED'); text('res-disk', 'NOT MEASURED'); text('res-net', 'NOT MEASURED');
    text('res-note', 'The telemetry route could not be read, so no metric here is a reading.');
    return;
  }
  // THE READINGS LIVE UNDER signals. A direct read of the route on 2026-12-08
  // (evidence/phase-07-telemetry-probe.json) answered { schema, sampled_at,
  // signals }, and a reader that looked at the top level found nothing and
  // printed NOT MEASURED for a machine that can measure.
  const body = telemetry.body;
  const signals = body.signals && typeof body.signals === 'object' ? body.signals : body;
  text('res-cpu', show(signals.cpu_load_pct));
  text('res-mem', show(signals.ram_used_pct));
  text('res-disk', show(signals.disk_used_pct));
  text('res-net', show(signals.network_bytes_per_sec));
  const absent = ['cpu_load_pct', 'ram_used_pct', 'disk_used_pct', 'network_bytes_per_sec']
    .filter((key) => !signals[key] || signals[key].state !== 'VALUE')
    .map((key) => key + ': ' + (signals[key] && signals[key].state ? signals[key].state : 'ABSENT'));
  text('res-note', absent.length ? 'Not every sensor answered: ' + absent.join(', ') + '.' : 'These are real readings from this machine.');
}

// D004: one state token for the collapsed LIVE METRICS row. A card whose
// route did not answer says ROUTE NOT READ; an answered route says how many
// sensors delivered real VALUE readings. No NOT MEASURED token is invented.
function paintMetricsSummary(telemetry) {
  const card = document.getElementById('res-cpu');
  const section = card && card.closest ? card.closest('section.card') : null;
  const sum = section && typeof section.querySelector === 'function' ? section.querySelector('.card-sum') : null;
  if (!sum) return;
  const ok = telemetry && telemetry.ok === true && telemetry.body;
  if (!ok) { sum.textContent = 'LIVE METRICS · ROUTE NOT READ'; return; }
  const signals = telemetry.body.signals && typeof telemetry.body.signals === 'object' ? telemetry.body.signals : telemetry.body;
  const keys = ['cpu_load_pct', 'ram_used_pct', 'disk_used_pct', 'network_bytes_per_sec'];
  const values = keys.filter((key) => signals[key] && signals[key].state === 'VALUE').length;
  sum.textContent = values ? 'LIVE METRICS · ' + values + ' READING' + (values === 1 ? '' : 'S') : 'LIVE METRICS · NO READING';
}

// The card reads the ROUTE body: { ok, reachable, device, ... }. readJson returns
// a wrapper around that body, so the wrapper must be unwrapped here or placement
// reads nothing and reports ENGINE NOT ANSWERED for an engine that answered.
function engineView(answer) {
  return answer && answer.ok === true && answer.body && typeof answer.body === 'object'
    ? { ok: true, ...answer.body }
    : { ok: false, reachable: false };
}

async function boot() {
  const engine = engineView(await readJson('/api/engine'));
  paintResources({ ok: false }, engine);
  // THE TELEMETRY ROUTE CAN HANG OR WAIT ON OPERATOR LAW (it has hung > 30 s
  // on this machine): the card paints from the engine read first, so the
  // summary is owned by a finished read, and the telemetry read never blocks
  // the paint cycle. A hanging read never blocks its 5 s cadence either.
  const telemetry = await readJson(TELEMETRY_ROUTE);
  paintResources(telemetry, engine);
  setInterval(async () => {
    const nextEngine = engineView(await readJson('/api/engine'));
    const nextTelemetry = await readJson(TELEMETRY_ROUTE);
    paintResources(nextTelemetry, nextEngine);
  }, 5000);
}

boot();
