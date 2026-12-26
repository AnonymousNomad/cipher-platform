// R3n — CONTAMINATION FIX regression controls.
//
// The operator's transcript (E:\CipherHome\state\chat-session.jsonl) contains
// the defect verbatim. These controls pin the fix and its boundaries:
//
//   POSITIVE  — a genuine follow-up ("go") keeps its preceding turn.
//   ABSENCE  — an unrelated request does NOT inherit the operator's earlier
//               phrases, and does NOT inherit a workstation telemetry dump.
//   REGRESSION— ordinary prose that merely mentions RAM/CPU is NOT treated as
//               an observation and is still replayed.
//   BOUNDARY  — the legal universe is untouched: history assembly narrows what
//               is SHOWN, never what may be EXECUTE.
//
// Run: node tests/history-assembly.test.mjs

import { srcUrl } from './_root.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

const residentUrl = srcUrl('src/resident.mjs').href;
const { boundedHistory, observationShaped, historyBoundaryNote } = await import(residentUrl);

// Verbatim from the operator's own session log.
const TELEMETRY_REPLY = 'The device_state result confirms: host NEURO-MIRROR, platform win32 10.0.26220, uptime 35,028 s, CPU 12 cores (Intel i7-8750H @ 2.20GHz), RAM total 15.9 GB, free 3.1 GB (81% used), disk usage: C: 95%, E: 87%, L: 55%. Memory pressure is real.';
const QUERY_REPLY = 'Yes. I can run research tools now. What exactly do you need — "Lord take me down town" or "some touch"? I\'ll pull the relevant docs, browser links, memory, etc.';
const PROSE_REPLY = 'RAM is the constraint, not CPU. I checked the repo and the build is the real blocker, so start there.';

test('observation guard: a workstation telemetry dump IS an observation', () => {
  assert.equal(observationShaped(TELEMETRY_REPLY), true);
});

test('observation guard: ordinary prose is NOT an observation', () => {
  assert.equal(observationShaped(PROSE_REPLY), false);
  assert.equal(observationShaped('Here is the plan: we ship the fix tomorrow.'), false);
});

test('POSITIVE — a bare "go" keeps the thread it refers to', () => {
  const turns = [
    { user: 'Create a browser game where I am a sniper. It\'s up to you, your choice.', assistant: 'I can build that as a single self-contained HTML file.' },
    { user: 'go', assistant: PROSE_REPLY },
  ];
  const history = boundedHistory(turns, 'go');
  const text = JSON.stringify(history);
  assert.ok(text.includes('single self-contained HTML file'), 'the proposal "go" refers to must survive');
});

test('ABSENCE — an unrelated request does not inherit the operator\'s earlier phrases', () => {
  const turns = [
    { user: 'Lord take me down town', assistant: 'Understood. Heading downtown.' },
    { user: 'I\'m just looking for some touch', assistant: QUERY_REPLY },
  ];
  const history = boundedHistory(turns, 'Are you ready for some research?');
  const text = JSON.stringify(history);
  assert.ok(!text.includes('Lord take me down town'), 'the earlier operator phrase leaked');
  assert.ok(!text.includes('Heading downtown'), 'the earlier reply leaked');
});

test('ABSENCE — the prompt states the past/present boundary', () => {
  const note = historyBoundaryNote();
  assert.ok(note.includes('EARLIER TURNS'));
  assert.ok(note.includes('FINAL message only'));
});

test('ABSENCE — a telemetry dump is never replayed as dialogue', () => {
  const turns = [
    { user: 'k', assistant: TELEMETRY_REPLY },
  ];
  const history = boundedHistory(turns, 'and what about the disk?');
  assert.equal(history.length, 0, 'an observation turn is not conversational context');
  assert.ok(!JSON.stringify(history).includes('NEURO-MIRROR'));
});

test('REGRESSION — a relevant earlier turn IS still replayed', () => {
  const turns = [
    { user: 'List the files in the repository root', assistant: 'The repository root contains package.json, src/ and tests/.' },
    { user: 'now open the second one', assistant: PROSE_REPLY },
  ];
  const history = boundedHistory(turns, 'now open the second one');
  assert.equal(history.length, 2, 'the immediately preceding turn is always kept');
});

test('BOUNDARY — history assembly narrows what is SHOWN, never what may EXECUTE', () => {
  // boundedHistory only builds prompt messages. It cannot grant or revoke a
  // capability: the legal universe is resolved elsewhere and is untouched.
  const turns = [{ user: 'run the tests', assistant: 'Tests passed: 136/136.' }];
  const history = boundedHistory(turns, 'something unrelated entirely');
  assert.ok(Array.isArray(history));
  assert.ok(history.every((m) => m.role === 'user' || m.role === 'assistant'));
});
