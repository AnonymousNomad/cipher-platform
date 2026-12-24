// WS-5 item 2 — voice stage timings are VISIBLE.
// The receipt already existed in src/voice/turn.mjs; nothing displayed it.
// These boundary tests require: (1) a spoken turn writes its receipt through
// the product's own evidence ledger, (2) LIVE status carries the latest turn,
// (3) a stage that did not run prints as NOT RUN with its reason, never as
// zero milliseconds, in the face model and the terminal command, and
// (4) the face LIVE card carries the readout.
//
// No microphone and no wake word are involved: the pipeline handler is a fake,
// so nothing here claims LIVE works on this machine.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.CIPHER_HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-ws5-voice-receipts-'));

const turn = await import('../src/voice/turn.mjs');
const loop = await import('../src/voice/loop.mjs');
const live = await import('../src/voice/live.mjs');
const evidence = await import('../src/evidence.mjs');
const commands = await import('../src/tui/commands.mjs');

const handler = async (message) => ({ reply: 'answered: ' + message });
const NO_ZERO_MS = /(^|\s)0\s*ms(\s|$)/;

test('a spoken turn writes its stage receipt through the product evidence ledger', async () => {
  loop.resetSession();
  const receipt = await turn.spokenTurn({ text: 'what is this machine running', speak: false, handleMessage: handler });
  assert.equal(receipt.ok, true, JSON.stringify(receipt));
  const recorded = evidence.recentEvidence(100).filter((e) => e.kind === 'voice_turn');
  assert.ok(recorded.length >= 1, 'a voice turn must leave a voice_turn evidence record');
  const entry = recorded[recorded.length - 1];
  assert.equal(entry.schema, 'cipher-voice-turn/2');
  assert.equal(entry.ok, true);
  assert.equal(entry.input_source, 'text');
  assert.ok(Array.isArray(entry.stages) && entry.stages.length === 4, 'all four stages are recorded');
  const capture = entry.stages.find((s) => s.stage === 'CAPTURE');
  const think = entry.stages.find((s) => s.stage === 'THINK');
  assert.equal(capture.ran, false);
  assert.equal(capture.ms, null, 'a stage that did not run carries no timing');
  assert.equal(typeof capture.reason, 'string');
  assert.equal(think.ran, true);
  assert.equal(typeof think.ms, 'number');
});

test('LIVE status carries the latest turn receipt with every stage', async () => {
  loop.resetSession();
  await turn.spokenTurn({ text: 'good morning', speak: false, handleMessage: handler });
  const status = await live.liveStatus();
  assert.ok(status.latest_turn && typeof status.latest_turn === 'object', 'LIVE status must carry latest_turn');
  assert.equal(status.latest_turn.schema, 'cipher-voice-turn/2');
  const stages = status.latest_turn.stages;
  assert.ok(Array.isArray(stages));
  const capture = stages.find((s) => s.stage === 'CAPTURE');
  const think = stages.find((s) => s.stage === 'THINK');
  assert.equal(capture.ran, false);
  assert.equal(capture.ms, null);
  assert.equal(typeof capture.reason, 'string');
  assert.equal(think.ran, true);
  assert.equal(typeof think.ms, 'number');
});

test('a stage that did not run prints as NOT RUN with its reason, never as zero milliseconds', async () => {
  const { stageLine, receiptLines } = await import('../src/ui/desktop/live-receipt.js');
  const skipped = stageLine({ stage: 'CAPTURE', ran: false, ms: null, reason: 'text activation: this turn opens no microphone' });
  assert.match(skipped, /CAPTURE/);
  assert.match(skipped, /NOT RUN/);
  assert.match(skipped, /text activation: this turn opens no microphone/);
  assert.doesNotMatch(skipped, NO_ZERO_MS);
  assert.doesNotMatch(skipped, /null\s*ms/);
  const ran = stageLine({ stage: 'THINK', ran: true, ms: 42, ok: true });
  assert.match(ran, /THINK/);
  assert.match(ran, /42\s*ms/);
  assert.doesNotMatch(ran, /NOT RUN/);
  const receipt = {
    schema: 'cipher-voice-turn/2', ok: false, error: 'TEXT_REQUIRED', total_ms: 1,
    input_source: null, microphone_opened: false,
    stages: [
      { stage: 'CAPTURE', ran: false, ms: null, reason: 'text activation: this turn opens no microphone' },
      { stage: 'STT', ran: false, ms: null, reason: 'text activation: the text is the transcript' },
      { stage: 'THINK', ran: false, ms: null, reason: 'there is no transcript to answer' },
      { stage: 'TTS', ran: false, ms: null, reason: 'the turn produced no answer to speak' },
    ],
  };
  const lines = receiptLines(receipt);
  const text = lines.join('\n');
  for (const reason of ['text activation: this turn opens no microphone', 'the turn produced no answer to speak']) {
    assert.ok(text.includes(reason), 'the line must carry the reason: ' + reason);
  }
  assert.equal((text.match(/NOT RUN/g) || []).length, 4, 'every skipped stage prints NOT RUN');
  assert.doesNotMatch(text, NO_ZERO_MS, 'a skipped stage is never printed as 0 ms');
});

test('the LIVE card readout model renders the latest stages and says what it has not read', async () => {
  const { liveReceiptModel } = await import('../src/ui/desktop/live-receipt.js');
  const envelope = {
    ok: true,
    result: {
      schema: 'cipher-voice-live/1', on: false,
      latest_turn: {
        schema: 'cipher-voice-turn/2', ok: true, total_ms: 9, input_source: 'text', microphone_opened: false,
        stages: [
          { stage: 'CAPTURE', ran: false, ms: null, reason: 'text activation: this turn opens no microphone' },
          { stage: 'STT', ran: false, ms: null, reason: 'text activation: the text is the transcript' },
          { stage: 'THINK', ran: true, ms: 7, ok: true },
          { stage: 'TTS', ran: false, ms: null, reason: 'speaking was not requested' },
        ],
      },
    },
  };
  const model = liveReceiptModel(envelope, 200);
  assert.equal(model.readable, true);
  assert.equal(model.stages.length, 4);
  assert.match(model.stages[0], /NOT RUN/);
  assert.match(model.stages[0], /text activation/);
  assert.match(model.stages[2], /7\s*ms/);
  assert.doesNotMatch(model.stages[0], NO_ZERO_MS);
  const empty = liveReceiptModel({ ok: true, result: { schema: 'cipher-voice-live/1', on: false, latest_turn: null } }, 200);
  assert.equal(empty.readable, true);
  assert.equal(empty.stages.length, 0);
  assert.match(empty.note, /no voice turn/i);
  const unread = liveReceiptModel(null, 0);
  assert.equal(unread.readable, false);
  assert.match(unread.note, /\/api\/voice\/live/);
  assert.doesNotMatch(unread.stages.join('\n'), NO_ZERO_MS);
});

test('/voice is a known terminal command and prints the latest receipt, marking not-run stages', async () => {
  assert.ok(commands.commandByName('voice'), '/voice must be in the command table');
  const parsed = commands.parseInput('/voice');
  assert.equal(parsed.type, 'command');
  assert.equal(parsed.name, 'voice');
  assert.equal(parsed.known, true);
  const result = {
    schema: 'cipher-voice-live/1', on: false, qualified: false, missing: ['sherpa-onnx KWS'],
    latest_turn: {
      schema: 'cipher-voice-turn/2', ok: true, total_ms: 12, input_source: 'text', microphone_opened: false,
      stages: [
        { stage: 'CAPTURE', ran: false, ms: null, reason: 'text activation: this turn opens no microphone' },
        { stage: 'STT', ran: false, ms: null, reason: 'text activation: the text is the transcript' },
        { stage: 'THINK', ran: true, ms: 11, ok: true },
        { stage: 'TTS', ran: false, ms: null, reason: 'speaking was not requested' },
      ],
    },
  };
  const client = { async get(p) { assert.equal(p, '/api/voice/live'); return { ok: true, status: 200, data: { ok: true, result } }; } };
  const out = await commands.runCommand(parsed, { client, mode: 'none', ctx: {} });
  const text = out.lines.join('\n');
  assert.match(text, /CAPTURE\s+NOT RUN/);
  assert.match(text, /text activation: this turn opens no microphone/);
  assert.match(text, /THINK\s+11\s*ms/);
  assert.match(text, /TTS\s+NOT RUN/);
  assert.doesNotMatch(text, NO_ZERO_MS, 'the receipt must never print a skipped stage as 0 ms');

  const emptyClient = { async get() { return { ok: true, status: 200, data: { ok: true, result: { schema: 'cipher-voice-live/1', on: false, latest_turn: null } } }; } };
  const emptyOut = await commands.runCommand(parsed, { client: emptyClient, mode: 'none', ctx: {} });
  assert.match(emptyOut.lines.join('\n'), /no voice turn/i);
});

test('the accepted face LIVE card carries the stage readout and loads its module', () => {
  const html = fs.readFileSync(new URL('../src/ui/desktop/index.html', import.meta.url), 'utf8');
  const start = html.indexOf('id="live-control"');
  assert.ok(start > 0);
  const section = html.slice(start, html.indexOf('</section>', start));
  assert.match(section, /id="live-stages"/, 'the LIVE card must carry a stages readout');
  assert.match(section, /id="live-turn"/, 'the LIVE card must carry the latest-turn line');
  assert.match(section, /src="\/desktop\/live-receipt\.js"/, 'the LIVE card must load its readout module');
});
