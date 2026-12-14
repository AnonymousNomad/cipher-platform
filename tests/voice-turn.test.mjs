// The spoken-turn receipt: every stage is recorded, and a stage that did not run
// is never given a timing it did not have.
//
// No microphone is opened by anything here, and no engine is needed: the
// governed pipeline is a fake handler, so these tests measure the receipt's own
// rules rather than a model.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-voice-turn-'));
process.env.CIPHER_HOME = home;

const turn = await import('../src/voice/turn.mjs');
const loop = await import('../src/voice/loop.mjs');

const receipts = [];
const stageOf = (receipt, name) => receipt.stages.find((s) => s.stage === name);
const handler = async (message) => ({ reply: 'answered: ' + message });

test('a text turn enters the session, answers through the pipeline and sleeps again', async () => {
  const receipt = await turn.spokenTurn({ text: 'what is this machine running', speak: false, handleMessage: handler });
  receipts.push(receipt);
  assert.equal(receipt.schema, 'cipher-voice-turn/2');
  assert.equal(receipt.ok, true);
  assert.equal(receipt.input_source, 'text');
  assert.equal(receipt.microphone_opened, false);
  assert.equal(receipt.pipeline, 'governed');
  assert.match(String(receipt.answer), /^answered: /);
  assert.equal(stageOf(receipt, 'CAPTURE').ran, false);
  assert.equal(stageOf(receipt, 'STT').ran, false);
  assert.equal(stageOf(receipt, 'THINK').ran, true);
  assert.equal(typeof stageOf(receipt, 'THINK').ms, 'number');
  assert.equal(stageOf(receipt, 'TTS').ran, false);
  assert.equal(stageOf(receipt, 'TTS').reason, 'speaking was not requested');
  // The session is not left open behind a turn that is over, and a sleeping
  // session never reports a microphone that is not open.
  assert.equal(receipt.session.state, 'SLEEPING');
  assert.equal(receipt.session.mic, 'muted');
  assert.equal(receipt.session_entry.after.listening, false);
  assert.equal(receipt.session_entry.before.state, 'WAKE_READY');
  assert.equal(receipt.session_entry.after.state, 'SLEEPING');
});

test('a turn with no text and no audio file records four stages that did not run', async () => {
  const receipt = await turn.spokenTurn({ speak: false, handleMessage: handler });
  receipts.push(receipt);
  assert.equal(receipt.ok, false);
  assert.equal(receipt.error, 'TEXT_REQUIRED');
  assert.equal(receipt.stages.length, 4);
  for (const row of receipt.stages) {
    assert.equal(row.ran, false);
    assert.equal(row.ms, null);
    assert.equal(typeof row.reason, 'string');
  }
});

test('an audio file that does not exist runs the STT stage and records its failure', async () => {
  const missing = path.join(home, 'no-such-utterance.wav');
  const receipt = await turn.spokenTurn({ audio_file: missing, speak: false, handleMessage: handler });
  receipts.push(receipt);
  assert.equal(receipt.ok, false);
  assert.equal(receipt.error, 'FILE_NOT_FOUND');
  assert.equal(stageOf(receipt, 'CAPTURE').ran, false);
  assert.equal(stageOf(receipt, 'STT').ran, true);
  assert.equal(stageOf(receipt, 'STT').ok, false);
  assert.equal(typeof stageOf(receipt, 'STT').ms, 'number');
  assert.equal(stageOf(receipt, 'THINK').ran, false);
  assert.equal(stageOf(receipt, 'TTS').ran, false);
  // Nothing was entered, so nothing had to be released.
  assert.equal(receipt.session.state, 'SLEEPING');
});

test('a muted session refuses the turn and the receipt names the refusal', async () => {
  loop.mute();
  const receipt = await turn.spokenTurn({ text: 'are you awake', speak: false, handleMessage: handler });
  receipts.push(receipt);
  loop.unmute();
  assert.equal(receipt.ok, false);
  assert.equal(stageOf(receipt, 'THINK').ran, true);
  assert.equal(stageOf(receipt, 'THINK').ok, false);
  assert.equal(stageOf(receipt, 'THINK').error, 'MUTED');
  assert.equal(stageOf(receipt, 'TTS').ran, false);
  assert.equal(receipt.session.state, 'SLEEPING');
});

test('no stage that did not run was given a timing, in any receipt', () => {
  assert.ok(receipts.length >= 4);
  for (const receipt of receipts) {
    for (const row of receipt.stages) {
      if (row.ran === false) {
        assert.equal(row.ms, null, row.stage + ' did not run and must carry no timing');
        assert.equal(typeof row.reason, 'string', row.stage + ' must say why it did not run');
      } else {
        assert.equal(typeof row.ms, 'number', row.stage + ' ran and must carry a timing');
      }
    }
  }
});
