// CHAT MODES — the composer's Talk / Plan / Build switch is a real daemon behaviour,
// not a label: the mode narrows the resident's legal tools and its instruction.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CHAT_MODES, DEFAULT_CHAT_MODE, normalizeChatMode, legalToolsForMode, chatModeContext, chatModeInstruction } from '../src/chat-mode.mjs';

test('modes are talk, plan and build; build is the default', () => {
  assert.deepEqual([...CHAT_MODES], ['talk', 'plan', 'build']);
  assert.equal(DEFAULT_CHAT_MODE, 'build');
  assert.equal(normalizeChatMode('talk'), 'talk');
  assert.equal(normalizeChatMode(' Plan '), 'plan');
  assert.equal(normalizeChatMode('BUILD'), 'build');
  assert.equal(normalizeChatMode('yolo'), null);
  assert.equal(normalizeChatMode(undefined), null);
  assert.equal(normalizeChatMode(null), null);
});

test('talk legalises no capability at all', () => {
  assert.deepEqual(legalToolsForMode('talk'), []);
});

test('plan legalises read-only capabilities only (class 0)', () => {
  const tools = legalToolsForMode('plan');
  assert.ok(Array.isArray(tools) && tools.length > 0, 'there must be read-only capabilities');
  assert.ok(tools.every((t) => t.class === 0), 'plan must offer class-0 tools only');
  assert.ok(!tools.some((t) => t.name === 'workspace_write'), 'a class-1 write is not legal in plan');
});

test('build leaves the capability universe unrestricted', () => {
  assert.equal(legalToolsForMode('build'), null);
});

test('the mode context narrows tools and turns off the delegation reviewer for talk and plan', () => {
  const base = { executionTrace: null, delegationRelevant: true };
  const talk = chatModeContext(base, 'talk');
  assert.equal(talk.chatMode, 'talk');
  assert.deepEqual(talk.legalTools, []);
  assert.equal(talk.delegationRelevant, false);
  const plan = chatModeContext(base, 'plan');
  assert.equal(plan.chatMode, 'plan');
  assert.equal(plan.delegationRelevant, false);
  assert.ok(plan.legalTools.every((t) => t.class === 0));
  const build = chatModeContext(base, 'build');
  assert.equal(build.chatMode, 'build');
  assert.equal(build.legalTools, undefined, 'build keeps the resident default (all capabilities)');
  assert.equal(build.delegationRelevant, true);
});

test('the resident gets a binding instruction for talk and plan, and none for build', () => {
  assert.match(chatModeInstruction('talk'), /MODE: TALK/);
  assert.match(chatModeInstruction('talk'), /TALK mode forbids tools and that BUILD mode is needed/, 'a request that needs a capability is named as blocked, never answered as if done');
  assert.match(chatModeInstruction('plan'), /MODE: PLAN/);
  assert.equal(chatModeInstruction('build'), null);
});
