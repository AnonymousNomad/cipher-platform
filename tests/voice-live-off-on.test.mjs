// LIVE off -> on must leave the voice session able to speak. The runtime is
// stubbed: this proves the session/mute handling only, not that LIVE works on
// this machine (the sherpa-onnx KWS qualification probe has not run here).

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.CIPHER_HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-voice-live-off-on-'));

const loop = await import('../src/voice/loop.mjs');
const live = await import('../src/voice/live.mjs');

const STUB_RUNTIMES = {
  ffmpeg_whisper: { available: true, reason: null },
  whisper_server: { available: false, reason: null },
  sherpa_onnx_kws: { available: true, reason: null },
  silero_vad: { available: false, reason: null },
  sapi_tts: { available: true, reason: null },
};

const handler = async (message) => ({ reply: 'answered: ' + message });

test('enableAlwaysReady clears the mute left by turning LIVE off and the next spoken turn runs', async () => {
  loop.resetSession();
  const off = loop.disableAlwaysReady();
  assert.equal(off.muted, true, 'turning LIVE off mutes the session');
  const on = await loop.enableAlwaysReady({ runtimes: STUB_RUNTIMES });
  assert.equal(on.muted, false, 'turning LIVE on must clear the mute');
  assert.equal(on.mode, 'CONVERSATION');
  const turn = await loop.submitText('what is the status', { handleMessage: handler });
  assert.equal(turn.ok, true, JSON.stringify(turn));
  assert.notEqual(turn.error, 'MUTED');
  assert.equal(turn.cipher_response, 'answered: what is the status');
});

test('setLive(false) then setLive(true) arms an unmuted session through the injected stub runtime', async () => {
  loop.resetSession();
  const status = async () => ({ qualified: true, missing: [], on: loop.getSession().mode === 'CONVERSATION' });
  const stop = () => {};
  const start = () => {};
  // The enable stub switches the session on but deliberately does NOT clear
  // muted: setLive(true) itself must leave the session unmuted.
  const enable = async () => {
    const s = loop.getSession();
    s.mode = 'CONVERSATION';
    if (s.state === 'SLEEPING') s.state = 'WAKE_READY';
    return { state: s.state, mode: s.mode, muted: s.muted };
  };
  const off = await live.setLive(false, { status, stop });
  assert.equal(off.ok, true);
  assert.equal(loop.getSession().muted, true);
  const on = await live.setLive(true, { status, enable, start });
  assert.equal(on.ok, true, JSON.stringify(on));
  assert.equal(loop.getSession().muted, false, 'LIVE ON must clear the mute left by LIVE OFF');
  const turn = await loop.submitText('is the session awake', { handleMessage: handler });
  assert.equal(turn.ok, true, JSON.stringify(turn));
  assert.notEqual(turn.error, 'MUTED');
});

test('setLive(true) still refuses an unqualified runtime and leaves the session asleep', async () => {
  loop.resetSession();
  const status = async () => ({ qualified: false, missing: ['sherpa-onnx KWS wake-word runtime'] });
  const refused = await live.setLive(true, { status, enable: async () => { throw new Error('must not enable'); }, start: () => {}, stop: () => {} });
  assert.equal(refused.ok, false);
  assert.equal(refused.error, 'LIVE_NOT_QUALIFIED');
  assert.equal(loop.getSession().state, 'SLEEPING');
});
