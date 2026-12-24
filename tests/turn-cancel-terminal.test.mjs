// TURN CANCELLATION — TERMINAL.
// /stop posts the daemon cancel route; Esc cancels a live turn, and when the
// palette is open Esc closes the palette and never also cancels the turn.

import test from 'node:test';
import assert from 'node:assert/strict';
import { COMMANDS, parseInput, runCommand } from '../src/tui/commands.mjs';
import { escapeIntent } from '../src/tui/main.mjs';

function fakeClient(handler) {
  const calls = [];
  const call = (method) => async (pathName, body, opts = {}) => {
    calls.push({ method, pathName, body, opts });
    return handler({ method, pathName, body, opts });
  };
  return { calls, get: call('GET'), post: call('POST') };
}

test('/stop is a command and posts the cancel route', async () => {
  assert.ok(COMMANDS.some((c) => c.name === 'stop'), '/stop must be in the command table');
  assert.equal(parseInput('/stop').name, 'stop');
  const client = fakeClient(({ pathName }) => {
    if (pathName === '/api/chat/cancel') return { ok: true, status: 200, data: { ok: true, cancelled: true, token: 'turn-token-1' } };
    return { ok: false, status: 404, data: null, error: 'NOT_FOUND' };
  });
  const out = await runCommand({ type: 'command', name: 'stop', known: true, args: '' }, { client, mode: 'none', ctx: {}, width: 90 });
  assert.equal(client.calls.length, 1);
  assert.equal(client.calls[0].method, 'POST');
  assert.equal(client.calls[0].pathName, '/api/chat/cancel');
  assert.match(out.lines.join('\n'), /cancel/i);
});

test('/stop reports NO_LIVE_TURN honestly', async () => {
  const client = fakeClient(() => ({ ok: false, status: 409, data: { error: 'NO_LIVE_TURN', detail: 'no turn is live' }, error: 'NO_LIVE_TURN' }));
  const out = await runCommand({ type: 'command', name: 'stop', known: true, args: '' }, { client, mode: 'none', ctx: {}, width: 90 });
  assert.match(out.lines.join('\n'), /no live turn/i);
  assert.doesNotMatch(out.lines.join('\n'), /✗/, 'nothing live is a state, not an error');
});

test('Esc while a turn is live cancels the turn', () => {
  assert.equal(escapeIntent({ paletteOpen: false, turnLive: true }), 'cancel-turn');
});

test('Esc with the palette open only closes the palette, never also cancelling a live turn', () => {
  assert.equal(escapeIntent({ paletteOpen: true, turnLive: true }), 'close-palette');
  assert.equal(escapeIntent({ paletteOpen: true, turnLive: false }), 'close-palette');
  assert.equal(escapeIntent({ paletteOpen: false, turnLive: false }), 'none');
});
