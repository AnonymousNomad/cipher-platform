// THE RELIABILITY SCOREBOARD - exact counts over fixture turns, and UNKNOWN
// (never zero) for a field no turn carries.
import test from 'node:test';
import assert from 'node:assert/strict';

const { buildScoreboard } = await import('../src/harness/scoreboard.mjs');

const events = (kinds) => ({ events: kinds.map((k, i) => ({ id: 'e' + i, kind: k, data: {} })) });

test('R1: exact counts over fixture turns', () => {
  const turns = [
    { reply: 'an answer', state: 'idle', mark: { model: 'm-a' }, execution_trace: events(['tool.execution.started', 'tool.execution.completed']) },
    { reply: '', failure: { kind: 'TERMINAL_EMPTY' }, state: 'concerned', mark: { model: 'm-a' }, execution_trace: events(['model.empty_reply_recovery', 'model.terminal_empty']) },
    { reply: 'another answer', state: 'idle', mark: { model: 'm-b' }, execution_trace: events(['tool.execution.started', 'tool.execution.completed', 'tool.execution.blocked']) },
  ];
  const board = buildScoreboard(turns);
  assert.equal(board.turns, 3);
  assert.equal(board.completed, 2);
  assert.equal(board.failed, 1);
  assert.deepEqual(board.failure_kinds, { TERMINAL_EMPTY: 1 });
  assert.equal(board.tool_calls.started, 2);
  assert.equal(board.tool_calls.completed, 2);
  assert.equal(board.tool_calls.blocked, 1);
  assert.equal(board.recoveries.empty_reply, 1);
  assert.equal(board.recoveries.terminal_empty, 1);
  assert.deepEqual(board.per_model['m-a'], { turns: 2, completed: 1, failed: 1 });
  assert.deepEqual(board.per_model['m-b'], { turns: 1, completed: 1, failed: 0 });
});

test('R2: a field no turn carries is UNKNOWN, never zero', () => {
  const board = buildScoreboard([{ reply: 'an answer', state: 'idle', execution_trace: events([]) }]);
  assert.equal(board.tokens.prompt, 'UNKNOWN');
  assert.equal(board.tokens.completion, 'UNKNOWN');
  assert.equal(board.tokens.total, 'UNKNOWN');
  assert.equal(board.tokens_per_success, 'UNKNOWN');
  assert.equal(board.tool_call_validity, 'UNKNOWN', 'no completed tool call means no ratio');
  assert.equal(board.malformed_call_rate, 'UNKNOWN');
});

test('R3: tokens are summed when the turns carry them, and per success is computed', () => {
  const board = buildScoreboard([
    { reply: 'a', state: 'idle', tokens: { prompt: 100, completion: 20 }, execution_trace: events([]) },
    { reply: 'b', state: 'idle', tokens: { prompt: 200, completion: 40 }, execution_trace: events([]) },
  ]);
  assert.equal(board.tokens.prompt, 300);
  assert.equal(board.tokens.completion, 60);
  assert.equal(board.tokens.total, 360);
  assert.equal(board.tokens_per_success, 180);
});

test('R4: an empty or malformed input is an empty board, not a throw', () => {
  const board = buildScoreboard(null);
  assert.equal(board.turns, 0);
  assert.equal(board.completed, 0);
  assert.equal(board.tokens.total, 'UNKNOWN');
});
