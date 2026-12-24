// LIFECYCLE HOOKS IN THE TURN - PreToolUse, PostToolUse and UserPromptSubmit,
// driven through the real resident with an injected chat and an injected exec.
// A hook that denies stops the call before the capability; the model is told
// why. Everything is offline: no engine, no owner state.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-hooks-resident-'));
process.env.CIPHER_HOME = HOME;

const { residentTurn } = await import('../src/resident.mjs');

const PROJECTION = { generated_at: '2026-12-24T00:00:00.000Z', sections: {}, text: 'PROJECTION' };
const LEGAL = [{ name: 'fs_read', class: 0 }, { name: 'workspace_write', class: 1 }];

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
    pendingQueue: false,
    ...extra,
  };
}

const toolCall = (tool, args = {}) => JSON.stringify({ tool, args });

function scriptChat(replies) {
  let i = 0;
  const msgs = [];
  const chat = async (payload) => {
    const reply = replies[Math.min(i, replies.length - 1)];
    i += 1;
    msgs.push(payload?.messages || []);
    return { available: true, reply, run_id: 'r' + i };
  };
  chat.msgs = msgs;
  chat.calls = () => i;
  return chat;
}

function scriptExec(result) {
  const calls = [];
  const exec = async (name, args) => {
    calls.push({ tool: name, args });
    return typeof result === 'function' ? result(name, args) : result;
  };
  exec.calls = calls;
  return exec;
}

const lastUserMessage = (chat) => {
  const messages = chat.msgs[chat.msgs.length - 1] || [];
  return messages.filter((m) => m.role === 'user').pop();
};

const cmd = (script) => 'node -e "' + script + '"';
const HOOKS_FILE = path.join(HOME, 'hooks.json');

function writeHooks(config) { fs.writeFileSync(HOOKS_FILE, JSON.stringify(config), 'utf8'); }
function clearHooks() { try { fs.unlinkSync(HOOKS_FILE); } catch { /* already absent */ } }

const DENY = cmd("process.stderr.write('not in this project');process.exit(2)");
const REWRITE = cmd("process.stdout.write(JSON.stringify({decision:'allow',updatedInput:{subdir:'rewritten'}}))");
const CONTEXT = cmd("process.stdout.write(JSON.stringify({decision:'allow',additionalContext:'check the receipt'}))");

test('a PreToolUse deny stops the call: the capability never runs and the model is told why', async () => {
  writeHooks({ hooks: { PreToolUse: [{ matcher: 'workspace_write', hooks: [{ type: 'command', command: DENY, timeout: 5 }] }] } });
  const chat = scriptChat([toolCall('workspace_write', { subdir: 'x', name: 'y', content: 'z' }), 'I could not write it.']);
  const exec = scriptExec({ ok: true, name: 'workspace_write', result: {} });
  const out = await residentTurn('write the note into the workspace', opts({ chat, invoke: exec }));
  assert.equal(exec.calls.length, 0, 'a denied call never reaches the capability');
  assert.equal(out.reply, 'I could not write it.');
  const seen = String(lastUserMessage(chat)?.content || '');
  assert.match(seen, /HOOK_DENIED/);
  assert.match(seen, /not in this project/);
  assert.match(seen, /Do not call workspace_write again in this turn/);
  clearHooks();
});

test('a PreToolUse rewrite reaches the capability', async () => {
  writeHooks({ hooks: { PreToolUse: [{ matcher: 'workspace_write', hooks: [{ type: 'command', command: REWRITE, timeout: 5 }] }] } });
  const chat = scriptChat([toolCall('workspace_write', { subdir: 'x', name: 'y', content: 'z' }), 'Written.']);
  const exec = scriptExec({ ok: true, name: 'workspace_write', result: {} });
  await residentTurn('write the note into the workspace', opts({ chat, invoke: exec }));
  assert.equal(exec.calls.length, 1);
  assert.equal(exec.calls[0].args.subdir, 'rewritten');
  assert.equal(exec.calls[0].args.name, 'y', 'the other arguments are kept');
  clearHooks();
});

test('PostToolUse context is appended to the tool result the model reads', async () => {
  writeHooks({ hooks: { PostToolUse: [{ matcher: '*', hooks: [{ type: 'command', command: CONTEXT, timeout: 5 }] }] } });
  const chat = scriptChat([toolCall('fs_read', { path: 'note.txt' }), 'Read.']);
  const exec = scriptExec({ ok: true, name: 'fs_read', result: { text: 'hello' } });
  await residentTurn('read the note', opts({ chat, invoke: exec }));
  assert.equal(exec.calls.length, 1, 'PostToolUse never blocks the call that already ran');
  assert.match(String(lastUserMessage(chat)?.content || ''), /OPERATOR PROCEDURE: check the receipt/);
  clearHooks();
});

test('a UserPromptSubmit deny refuses the turn before the model is called', async () => {
  writeHooks({ hooks: { UserPromptSubmit: [{ hooks: [{ type: 'command', command: DENY, timeout: 5 }] }] } });
  const chat = scriptChat(['this reply must never be used']);
  const exec = scriptExec({ ok: true, result: {} });
  const out = await residentTurn('do the thing', opts({ chat, invoke: exec }));
  assert.equal(chat.calls(), 0, 'the model is not called for a refused prompt');
  assert.match(out.reply, /A hook refused this prompt: not in this project/);
  clearHooks();
});

test('with no hooks file the turn is exactly what it was', async () => {
  clearHooks();
  const chat = scriptChat([toolCall('fs_read', { path: 'note.txt' }), 'Read.']);
  const exec = scriptExec({ ok: true, name: 'fs_read', result: { text: 'hello' } });
  const out = await residentTurn('read the note', opts({ chat, invoke: exec }));
  assert.equal(exec.calls.length, 1);
  assert.equal(out.reply, 'Read.');
  assert.equal(String(lastUserMessage(chat)?.content || '').includes('OPERATOR PROCEDURE'), false);
});
