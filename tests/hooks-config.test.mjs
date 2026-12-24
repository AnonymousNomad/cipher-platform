// LIFECYCLE HOOKS - the operator's hooks.json: what it may declare and what is
// refused by name. Pure module plus a temp file; no daemon, no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { normalizeHooks, readHooks, handlersFor, hooksState, HOOK_EVENTS, MAX_HANDLERS, MAX_CONFIG_BYTES, DEFAULT_TIMEOUT_S, MAX_TIMEOUT_S } from '../src/hooks/config.mjs';

function tmpFile() { return path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-hooks-')), 'hooks.json'); }

const VALID = {
  hooks: {
    PreToolUse: [
      { matcher: 'fs_write|terminal_execute', hooks: [{ type: 'command', command: 'node guard.mjs', timeout: 5, name: 'guard' }] },
      { matcher: '*', hooks: [{ command: 'node all.mjs' }] },
    ],
    Stop: [{ hooks: [{ type: 'command', command: 'node stop.mjs', timeout: 99 }] }],
  },
};

test('a valid file declares handlers per event, with the matcher split and the timeout clamped', () => {
  const c = normalizeHooks(VALID);
  assert.equal(c.error, null);
  assert.deepEqual(c.skipped, []);
  assert.equal(c.handlers.length, 3);
  const guard = c.handlers[0];
  assert.equal(guard.event, 'PreToolUse');
  assert.deepEqual(guard.match, ['fs_write', 'terminal_execute']);
  assert.equal(guard.timeout_s, 5);
  assert.equal(guard.name, 'guard');
  assert.deepEqual(c.handlers[1].match, ['*']);
  assert.equal(c.handlers[1].timeout_s, DEFAULT_TIMEOUT_S, 'a missing timeout is the default');
  assert.equal(c.handlers[2].timeout_s, MAX_TIMEOUT_S, 'a timeout beyond the cap is clamped');
});

test('what it may not declare is refused by name, never repaired', () => {
  const c = normalizeHooks({
    hooks: {
      NotAnEvent: [{ hooks: [{ command: 'x' }] }],
      PreToolUse: [
        { matcher: 'fs_(write', hooks: [{ command: 'x' }] },
        { hooks: [{ type: 'script', command: 'x' }] },
        { hooks: [{ type: 'command' }] },
      ],
    },
  });
  assert.equal(c.handlers.length, 0);
  assert.deepEqual(c.skipped.map((s) => s.reason), ['UNKNOWN_EVENT', 'INVALID_MATCHER', 'UNSUPPORTED_HANDLER_TYPE', 'COMMAND_REQUIRED']);
});

test('the handler count is capped', () => {
  const many = { hooks: { Stop: [{ hooks: Array.from({ length: MAX_HANDLERS + 5 }, () => ({ command: 'node x.mjs' })) }] } };
  const c = normalizeHooks(many);
  assert.equal(c.handlers.length, MAX_HANDLERS);
  assert.equal(c.skipped.filter((s) => s.reason === 'HANDLER_CAP_REACHED').length, 5);
});

test('an absent file is an empty hook set, not a fault; an unreadable or oversized one is reported', () => {
  assert.deepEqual(readHooks({ file: tmpFile() }).handlers, []);
  assert.equal(readHooks({ file: tmpFile() }).error, null);
  const bad = tmpFile();
  fs.writeFileSync(bad, '{ not json', 'utf8');
  assert.equal(readHooks({ file: bad }).error, 'HOOKS_CONFIG_UNREADABLE');
  const big = tmpFile();
  fs.writeFileSync(big, JSON.stringify({ hooks: { Stop: [{ hooks: [{ command: 'node ' + 'x'.repeat(MAX_CONFIG_BYTES) }] }] } }), 'utf8');
  assert.equal(readHooks({ file: big }).error, 'HOOKS_CONFIG_TOO_LARGE');
});

test('a handler applies to its event and its tool names only', () => {
  const c = normalizeHooks(VALID);
  assert.deepEqual(handlersFor(c, 'PreToolUse', 'fs_write').map((h) => h.command), ['node guard.mjs', 'node all.mjs']);
  assert.deepEqual(handlersFor(c, 'PreToolUse', 'fs_read').map((h) => h.command), ['node all.mjs']);
  assert.deepEqual(handlersFor(c, 'PostToolUse', 'fs_write'), []);
  assert.deepEqual(handlersFor(c, 'Stop').map((h) => h.command), ['node stop.mjs']);
  assert.deepEqual(handlersFor(c, 'UserPromptSubmit'), []);
});

test('the state a route shows names the events, the handlers and what was skipped', () => {
  const file = tmpFile();
  fs.writeFileSync(file, JSON.stringify(VALID), 'utf8');
  const state = hooksState({ file });
  assert.equal(state.schema, 'cipher-hooks-state/1');
  assert.deepEqual(state.events, [...HOOK_EVENTS]);
  assert.equal(state.count, 3);
  assert.equal(state.handlers[0].event, 'PreToolUse');
  assert.match(state.notice, /never widen authority/);
});
