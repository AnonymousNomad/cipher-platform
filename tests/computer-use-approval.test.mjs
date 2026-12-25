// COMPUTER USE - the approval request for a natural desktop-action request.
//
// A refused class-1 computer_* ACTION on a desktop-action request opens an
// approval record carrying the exact arguments, so the operator can approve it
// and the action runs. Before 2026-12-19 the approval request was opened only
// when the operator literally typed the capability name, so "click at 1400,
// 1060" ended in AUTHORITY_REQUIRED with no request and no way forward.
//
// Offline: scripted chat, scripted exec, a temp CIPHER_HOME for the ledger.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const SANDBOX = 'C:\\Users\\Grey_\\AppData\\Local\\Temp\\opencode';
fs.mkdirSync(SANDBOX, { recursive: true });
const HOME = fs.mkdtempSync(path.join(SANDBOX, 'cipher-cu-approval-'));
process.env.CIPHER_HOME = HOME;

const { residentTurn } = await import('../src/resident.mjs');
const pending = await import('../src/pending.mjs');

test.after(() => { try { fs.rmSync(HOME, { recursive: true, force: true }); } catch { /* temp */ } });

const PROJECTION = { generated_at: '2026-12-19T00:00:00.000Z', sections: {}, text: 'PROJECTION' };
const LEGAL = [
  { name: 'computer_desktop_state', class: 0 },
  { name: 'computer_click', class: 1 },
  { name: 'fs_write', class: 1 },
];

function scriptChat(replies) {
  let i = 0;
  const chat = async () => {
    const reply = replies[Math.min(i, replies.length - 1)];
    i += 1;
    return { available: true, reply, run_id: 'r' + i };
  };
  chat.calls = () => i;
  return chat;
}

function opts(extra = {}) {
  return {
    projection: PROJECTION,
    legalTools: LEGAL,
    noRemember: true,
    history: [],
    turns: [],
    actor: 'test',
    maxTools: 2,
    record: () => ({ id: 'stub' }),
    // This suite proves the record OPENS for the operator; the bounded-wait resume
    // is covered by resident-approval-resume.test.mjs. Keep this turn fast.
    approvalWaitMs: 0,
    ...extra,
  };
}

const toolCall = (tool, args = {}) => JSON.stringify({ tool, args });

test('a refused computer_click on a natural desktop-action request opens an approval with the exact args', async () => {
  const chat = scriptChat([
    toolCall('computer_click', { x: 1400, y: 1060 }),
    'I could not click yet: the click needs the operator approval that is now waiting.',
  ]);
  const exec = async () => ({ ok: false, error: 'AUTHORITY_REQUIRED' });
  const out = await residentTurn('click at 1400, 1060 on the desktop', opts({ chat, invoke: exec }));
  const open = pending.listPending({ status: 'open' });
  const rec = open.find((r) => r.kind === 'approval' && r.capability === 'computer_click');
  assert.ok(rec, 'an approval request must be open for computer_click');
  assert.deepEqual(rec.args, { x: 1400, y: 1060 }, 'the record carries the exact proposed arguments');
  assert.match(String(rec.question), /computer_click/);
  assert.ok(Array.isArray(out.data.pending_approvals)
    && out.data.pending_approvals.some((p) => p.tool === 'computer_click'),
    'the turn reports the approval it opened');
});

test('a refused computer_click where the operator did NOT ask for a desktop action opens no approval', async () => {
  const chat = scriptChat([
    toolCall('computer_click', { x: 10, y: 10 }),
    'Here is a summary of the notes file in two sentences.',
  ]);
  const before = new Set(pending.listPending({ status: 'open' }).map((r) => r.id));
  const exec = async () => ({ ok: false, error: 'AUTHORITY_REQUIRED' });
  await residentTurn('summarize the notes file in two sentences', opts({ chat, invoke: exec }));
  const opened = pending.listPending({ status: 'open' }).filter((r) => !before.has(r.id));
  assert.equal(opened.some((r) => r.capability === 'computer_click'), false,
    'a model-chosen click on a non-desktop request must not ask the operator');
});

test('a class-0 computer read never opens an approval (control)', async () => {
  const chat = scriptChat([
    toolCall('computer_desktop_state', {}),
    'The desktop state was observed.',
  ]);
  const before = new Set(pending.listPending({ status: 'open' }).map((r) => r.id));
  const exec = async () => ({ ok: true, result: { ok: true, width: 1920, height: 1080 } });
  await residentTurn('what is on the desktop?', opts({ chat, invoke: exec }));
  const opened = pending.listPending({ status: 'open' }).filter((r) => !before.has(r.id));
  assert.equal(opened.some((r) => r.capability === 'computer_desktop_state'), false);
});
