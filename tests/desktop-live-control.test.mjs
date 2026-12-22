import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { liveControlModel, createLiveController } from '../src/ui/desktop/live-control.js';

const base = {
  schema: 'cipher-voice-live/1', on: false, mic: 'muted', state: 'SLEEPING',
  qualified: true, missing: [],
  capture: { continuous_loop: 'NOT_IMPLEMENTED', audio_flowing: false, recording_active: false, recording_phase: null },
};
const envelope = (result) => ({ ok: true, result });

test('an unreadable route names its fault and never invents an OFF state', () => {
  const model = liveControlModel(null, 0);
  assert.equal(model.state, 'UNREADABLE');
  assert.match(model.note, /\/api\/voice\/live/);
  assert.equal(model.disabled, true);
});

test('an unqualified runtime cannot be enabled, but OFF stays available otherwise', () => {
  const blocked = liveControlModel(envelope({ ...base, qualified: false, missing: ['KWS runtime'] }));
  assert.equal(blocked.disabled, true);
  assert.match(blocked.note, /KWS runtime/);
  const off = liveControlModel(envelope(base));
  assert.equal(off.state, 'OFF');
  assert.equal(off.action, 'TURN LIVE ON');
  assert.equal(off.disabled, false);
});

test('wake-ready armed mode never claims continuous microphone capture', () => {
  const model = liveControlModel(envelope({ ...base, on: true, mic: 'wake_ready', state: 'WAKE_READY' }));
  assert.equal(model.state, 'ARMED');
  assert.equal(model.capture, 'NO CONTINUOUS CAPTURE');
  assert.equal(model.action, 'TURN LIVE OFF');
  assert.match(model.note, /not continuously captured/);
});

test('an actual one-shot recording is visible without proving continuous capture', () => {
  const model = liveControlModel(envelope({ ...base, on: true, capture: { continuous_loop: 'NOT_IMPLEMENTED', audio_flowing: true, recording_active: true, recording_phase: 'CAPTURING' } }));
  assert.equal(model.capture, 'ONE-SHOT RECORDING ACTIVE');
  assert.match(model.note, /recording is active now/);
  assert.doesNotMatch(model.note, /microphone is not recording/i);
});

test('a missing capture projection stays unreported, not measured false', () => {
  const model = liveControlModel(envelope({ ...base, on: true, capture: undefined }));
  assert.equal(model.capture, 'CAPTURE NOT REPORTED');
});

function response(body, status = 200) {
  return { ok: status >= 200 && status < 300, status, text: async () => JSON.stringify(body) };
}
function dom() {
  const nodes = new Map();
  for (const id of ['live-state', 'live-capture', 'live-note', 'live-toggle']) {
    nodes.set(id, { id, textContent: '', disabled: false, listeners: {}, addEventListener(name, fn) { this.listeners[name] = fn; } });
  }
  return { nodes, getElementById(id) { return nodes.get(id) || null; } };
}

test('the real controller reads session, binds the button, and POSTs CSRF-protected JSON', async () => {
  const document = dom();
  const calls = [];
  let current = envelope(base);
  const fetch = async (path, options = {}) => {
    calls.push({ path, options });
    if (path === '/api/session') return response({ csrf: 'test-csrf' });
    if (path === '/api/voice/live' && options.method === 'POST') {
      current = envelope({ ...base, on: true, mic: 'wake_ready', state: 'WAKE_READY' });
      return response(current);
    }
    if (path === '/api/voice/live') return response(current);
    throw new Error('unexpected route ' + path);
  };
  const controller = createLiveController({ document, fetch, setInterval: () => 1 });
  await controller.boot();
  await document.nodes.get('live-toggle').listeners.click();
  const post = calls.find((call) => call.options.method === 'POST');
  assert.ok(post);
  assert.equal(post.options.headers['x-cipher-csrf'], 'test-csrf');
  assert.deepEqual(JSON.parse(post.options.body), { on: true });
  assert.equal(document.nodes.get('live-state').textContent, 'ARMED');
  assert.equal(document.nodes.get('live-toggle').textContent, 'TURN LIVE OFF');
});

test('a refused POST paints the real refusal and missing prerequisite', async () => {
  const document = dom();
  const fetch = async (path, options = {}) => {
    if (path === '/api/session') return response({ csrf: 'test-csrf' });
    if (options.method === 'POST') return response(envelope({ ...base, ok: false, error: 'LIVE_NOT_QUALIFIED', qualified: false, missing: ['KWS runtime'] }));
    return response(envelope(base));
  };
  const controller = createLiveController({ document, fetch, setInterval: () => 1 });
  await controller.boot();
  await controller.setOn(true);
  assert.equal(document.nodes.get('live-state').textContent, 'REFUSED');
  assert.match(document.nodes.get('live-note').textContent, /LIVE_NOT_QUALIFIED/);
  assert.match(document.nodes.get('live-note').textContent, /KWS runtime/);
});

test('the accepted face ships the LIVE card and module without adding a tab', () => {
  const html = fs.readFileSync(new URL('../src/ui/desktop/index.html', import.meta.url), 'utf8');
  for (const id of ['live-control', 'live-state', 'live-capture', 'live-note', 'live-toggle']) assert.match(html, new RegExp('id="' + id + '"'));
  assert.match(html, /src="\/desktop\/live-control\.js"/);
  assert.equal((html.match(/<a class="tab(?: on)?" /g) || []).length, 2);
});
