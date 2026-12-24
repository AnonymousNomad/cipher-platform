// TURN CANCELLATION — RESIDENT AND ROUTER.
// A seam that waits on the turn signal must end the turn with failure.kind
// CANCELLED; the router must pass ctx.signal into the resident.

import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-turn-cancel-resident-'));
const previous = {
  CIPHER_HOME: process.env.CIPHER_HOME,
  CIPHER_MISSION_ROOT: process.env.CIPHER_MISSION_ROOT,
  CIPHER_PRODUCTION: process.env.CIPHER_PRODUCTION,
  CIPHER_ACTOR_WORKER: process.env.CIPHER_ACTOR_WORKER,
  CIPHER_SILENT_ORIGINS: process.env.CIPHER_SILENT_ORIGINS,
};
process.env.CIPHER_HOME = home;
process.env.CIPHER_MISSION_ROOT = path.join(home, 'missions');
delete process.env.CIPHER_PRODUCTION;
delete process.env.CIPHER_ACTOR_WORKER;
delete process.env.CIPHER_SILENT_ORIGINS;

const { residentTurn, failureKind } = await import('../src/resident.mjs');
const { handleMessage } = await import('../src/router.mjs');

after(() => {
  for (const [key, value] of Object.entries(previous)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  fs.rmSync(home, { recursive: true, force: true });
});

const LEGAL = [{ name: 'fs_read', class: 0 }];
const PROJECTION = { generated_at: '2026-10-30T00:00:00.000Z', sections: {}, text: 'PROJECTION' };

function opts(extra = {}) {
  return {
    projection: PROJECTION,
    legalTools: LEGAL,
    noRemember: true,
    history: [],
    turns: [],
    actor: 'test',
    maxTools: 2,
    thinking: false,
    record: () => ({ id: 'stub' }),
    ...extra,
  };
}

function fakeTrace() {
  const events = [];
  const trace = {
    events,
    reasoning: {},
    add(kind, data) { events.push({ kind, data }); },
    progress() {},
    setModel() {},
    setReasoning(reasoning) { trace.reasoning = reasoning; },
    complete() { return { status: 'test', events }; },
  };
  return trace;
}

test('resident: a seam that waits on the signal ends the turn as CANCELLED and keeps reasoning', async () => {
  const controller = new AbortController();
  const trace = fakeTrace();
  let requestSignal = null;
  const pending = residentTurn('summarize the repository', opts({
    signal: controller.signal,
    executionTrace: trace,
    chat: async (request) => {
      requestSignal = request.signal;
      return await new Promise((resolve) => {
        if (request.signal && request.signal.aborted) {
          resolve({ available: false, reason: 'CANCELLED', cancelled: true, reasoning_summary: 'partial thought arrived' });
          return;
        }
        request.signal.addEventListener('abort', () => resolve({
          available: false,
          reason: 'CANCELLED',
          cancelled: true,
          reasoning_summary: 'partial thought arrived',
        }), { once: true });
      });
    },
  }));
  setTimeout(() => controller.abort(), 20);
  const out = await pending;
  assert.equal(requestSignal, controller.signal, 'resident must pass opts.signal on the chat request');
  assert.equal(out.state, 'concerned');
  assert.equal(out.data.failure.kind, 'CANCELLED');
  assert.equal(failureKind(out.reply), 'CANCELLED');
  assert.match(out.reply, /Failure class: CANCELLED/);
  assert.match(out.data.failure.cause.join(' '), /cancel/i, 'the cause names the cancellation truthfully');
  const completed = trace.events.find((e) => e.kind === 'model.reasoning_summary.completed');
  assert.ok(completed && completed.data.text === 'partial thought arrived', 'reasoning that arrived before the abort is kept');
  assert.equal(out.reply.includes('partial thought arrived'), false, 'a cancelled turn never presents partial output as its answer');
});

test('resident: a CANCELLED engine result ends the turn as CANCELLED even without an abort event', async () => {
  const out = await residentTurn('summarize the repository', opts({
    chat: async () => ({ available: false, reason: 'CANCELLED', cancelled: true }),
  }));
  assert.equal(out.state, 'concerned');
  assert.equal(out.data.failure.kind, 'CANCELLED');
  assert.equal(failureKind(out.reply), 'CANCELLED');
});

test('router: ctx.signal reaches the resident model call and ends the turn as CANCELLED', async () => {
  const controller = new AbortController();
  let requestSignal = null;
  const out = await handleMessage('I enjoy playing web-based video games with friends.', {
    delegationMode: 'OFF',
    source: 'test',
    signal: controller.signal,
    projection: PROJECTION,
    legalTools: LEGAL,
    noRemember: true,
    history: [],
    turns: [],
    actor: 'test',
    maxTools: 2,
    thinking: false,
    record: () => ({ id: 'stub' }),
    chat: async (request) => {
      requestSignal = request.signal;
      return await new Promise((resolve) => {
        request.signal.addEventListener('abort', () => resolve({ available: false, reason: 'CANCELLED', cancelled: true }), { once: true });
        setTimeout(() => controller.abort(), 10);
      });
    },
  });
  assert.equal(requestSignal, controller.signal, 'router must pass ctx.signal into the resident context');
  assert.equal(out.data.failure.kind, 'CANCELLED');
  assert.equal(failureKind(out.reply), 'CANCELLED');
});
