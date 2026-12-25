import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { ExecutionTrace, EXECUTION_TRACE_SCHEMA, sanitizeTraceValue, withExecutionTraceContext, observedDecisionSummary } from '../src/execution-trace.mjs';
import { residentTurn } from '../src/resident.mjs';
import { invoke } from '../src/workstation/index.mjs';

const PROJECTION = {
  generated_at: '2026-11-04T00:00:00.000Z',
  sections: {},
  text: '### TEST PROJECTION\nNo live workstation state is included.',
};

test('decision explanation binds purpose and outcome to observed receipts without inventing a diagnosis', () => {
  const events = [
    { kind: 'tool.execution.started', data: { tool: 'cli_inspect' } },
    { kind: 'tool.execution.completed', data: { tool: 'cli_inspect', ok: true, receipt_id: 'receipt-1', result: {version:'codex-cli 0.166.0',probe_exit_code:0} } },
    { kind: 'tool.execution.started', data: { tool: 'fs_read' } },
    { kind: 'tool.execution.completed', data: { tool: 'fs_read', ok: false, error: 'AUTHORITY_REQUIRED' } },
  ];
  const text = observedDecisionSummary({ intent: 'model', events });
  assert.match(text, /cli_inspect was used to check the registered command-line application/);
  assert.match(text, /Receipt: receipt-1/);
  assert.match(text, /reported version: codex-cli 0.166.0; version probe exit code: 0/);
  assert.match(text, /fs_read.*did not complete \(AUTHORITY_REQUIRED\)/);
  assert.match(text, /does not by itself establish a diagnosis/);
  assert.doesNotMatch(text, /repaired|diagnosis verified|root cause is|I decided/);
});

test('decision explanation preserves uncertainty for absent, pending and secret-bearing evidence', () => {
  assert.match(observedDecisionSummary({ intent: 'model' }), /no workstation inspection/);
  assert.match(observedDecisionSummary({ intent: 'diagnostic' }), /does not establish.*completed/);
  const pending = observedDecisionSummary({ events: [{ kind: 'tool.execution.started', data: { tool: 'fs_read' } }] });
  assert.match(pending, /1 operation\(s\) have no completion event/);
  const secret = observedDecisionSummary({ events: [{ kind: 'tool.execution.completed', data: {
    tool: 'fs_read', ok: false, error: 'token=secret-value-123', receipt_id: 'C:\\Users\\PrivateName\\receipt',
  } }] });
  assert.doesNotMatch(secret, /secret-value-123|PrivateName/);
  const long = observedDecisionSummary({ events: Array.from({ length: 20 }, () => ({
    kind: 'tool.execution.completed', data: { tool: 'fs_read', ok: false, error: 'x'.repeat(2000) },
  })) });
  assert.ok(long.length <= 1200);
  assert.match(long, /independent verification\.$/);
});

function residentOptions(extra = {}) {
  return {
    projection: PROJECTION,
    legalTools: [{ name: 'git_status', class: 0 }],
    actor: 'trace-test',
    history: [],
    turns: [],
    noRemember: true,
    record: () => ({ id: 'trace-test-receipt' }),
    ...extra,
  };
}

test('execution trace has a versioned, bounded, redactable shared shape', () => {
  const published = [];
  const trace = new ExecutionTrace({ id: 'trace-test-id', publish: event => published.push(event) });
  trace.add('tool.execution.completed', {
    tool: 'terminal_execute',
    args: { argv: ['node', 'test.mjs'], api_token: 'secret-value-123' },
    result: { output: 'ghp_abcdefghijklmnopqrstuvwxyz123456', status: 0 },
  });
  trace.setDecisionSummary('Observed tool execution; no private reasoning is represented.');
  const snapshot = trace.complete({ status: 'completed' });

  assert.equal(snapshot.schema, EXECUTION_TRACE_SCHEMA);
  assert.equal(snapshot.id, 'trace-test-id');
  assert.equal(snapshot.status, 'completed');
  assert.equal(snapshot.events.length, 2);
  assert.equal(snapshot.events[0].data.args.api_token, '<redacted>');
  assert.match(snapshot.events[0].data.result.output, /<redacted>/);
  assert.equal(published.length, 2, 'the trace publishes the tool event and terminal turn event');
  assert.ok(JSON.stringify(snapshot).length < 48_000);
});

test('progress events are bounded, sanitized, published, and distinct from private reasoning', () => {
  const published = [];
  const trace = new ExecutionTrace({ id: 'progress-trace', publish: event => published.push(event) });
  const event = trace.progress('Checking a tool with api_token=secret-value-123.', {
    stage: 'evidence-review', status: 'running',
  });
  const invalid = trace.progress('A bounded update.', { status: 'arbitrary-status' });

  assert.equal(event.kind, 'progress.update');
  assert.equal(event.data.stage, 'evidence-review');
  assert.equal(event.data.status, 'running');
  assert.match(event.data.message, /<redacted>/);
  assert.equal(invalid.data.status, 'running');
  assert.equal(published.length, 2);
  assert.equal(trace.reasoning.privateReasoningObserved, false);
  assert.doesNotMatch(JSON.stringify(trace.snapshot()), /secret-value-123|chain.of.thought/i);
});

test('trace serialization withholds nested credentials and Windows profile names', () => {
  const result = sanitizeTraceValue({
    headers: { Authorization: 'Bearer secret' },
    path: 'C:\\Users\\PrivateName\\repo\\file.js',
    nested: [{ refresh_token: 'refresh-value' }],
    output: 'authorization: Bearer abcdefghijklmnopqrstuvwxyz',
    jwt: 'eyJhbGciOiJIUzI1NiJ9.abcdefghijklmno.123456789abcdef',
  });
  assert.equal(result.headers.Authorization, '<redacted>');
  assert.equal(result.path, 'C:\\Users\\<user>\\repo\\file.js');
  assert.equal(result.nested[0].refresh_token, '<redacted>');
  assert.doesNotMatch(result.output, /Bearer [A-Za-z0-9._-]{12,}/);
  assert.doesNotMatch(result.jwt, /eyJ[A-Za-z0-9_-]{8,}\./);
});

test('trace retains numeric usage measurements without allowing token credentials through', () => {
  const safe = sanitizeTraceValue({prompt_tokens:42,completion_tokens:7,total_tokens:49,reused_tokens:0,
    token:123456,prompt_token:'private-value', nested:{prompt_tokens:'secret-value'},completion_token:'hidden'});
  assert.equal(safe.prompt_tokens,42);
  assert.equal(safe.completion_tokens,7);
  assert.equal(safe.total_tokens,49);
  assert.equal(safe.reused_tokens,0);
  assert.equal(safe.token,'<redacted>');
  assert.equal(safe.nested.prompt_tokens,'<redacted>');
  assert.doesNotMatch(JSON.stringify(safe),/private-value|secret-value|hidden/);
});

test('event truncation respects the UTF-8 byte bound', () => {
  const trace = new ExecutionTrace();
  const event = trace.add('large.tool.result', Object.fromEntries(
    Array.from({ length: 32 }, (_, index) => [`field_${index}`, '\u96ea'.repeat(1200)]),
  ));
  assert.equal(event.data.truncated, true);
  assert.ok(Buffer.byteLength(JSON.stringify(event.data), 'utf8') < 6000);
});

test('snapshot preserves bounded nested tool evidence and the full retained event count', () => {
  const trace = new ExecutionTrace();
  trace.add('tool.execution.completed', {tool:'application_inspect',ok:true,result:{installations:[{
    name:'Fixture App',version:'1.2.3',credentials:{access_token:'hidden-fixture-secret'},
  }]}});
  for(let i=0;i<40;i++) trace.progress(`Observed step ${i}.`);
  const snapshot=trace.snapshot();
  assert.equal(snapshot.events.length,41);
  assert.equal(snapshot.events[0].data.result.installations[0].version,'1.2.3');
  assert.doesNotMatch(JSON.stringify(snapshot),/hidden-fixture-secret/);
});

test('the shared workstation boundary traces deterministic-route invocations', async () => {
  const trace = new ExecutionTrace();
  const result = await withExecutionTraceContext(trace, () => invoke('trace_test_unknown', {
    api_token: 'must-not-appear-in-trace',
  }));
  assert.equal(result.error, 'UNKNOWN_CAPABILITY');
  assert.deepEqual(trace.events.map(event => event.kind), [
    'progress.update',
    'tool.execution.started',
    'progress.update',
    'tool.execution.completed',
  ]);
  const started = trace.events.find(event => event.kind === 'tool.execution.started');
  const completed = trace.events.find(event => event.kind === 'tool.execution.completed');
  assert.equal(started.data.args.api_token, '<redacted>');
  assert.equal(completed.data.error, 'UNKNOWN_CAPABILITY');
  assert.doesNotMatch(JSON.stringify(trace.snapshot()), /must-not-appear-in-trace/);
});

test('resident emits observed model and tool events, but never returns raw private reasoning', async () => {
  const live = [];
  const executionTrace = new ExecutionTrace({ publish: event => live.push(event) });
  let calls = 0;
  const chat = async ({ onReasoningSummary }) => {
    calls += 1;
    if (calls === 1) {
      onReasoningSummary('I will inspect the repository state.');
      return {
        available: true,
        reply: JSON.stringify({ tool: 'git_status', args: { repo: 'C:\\Users\\PrivateName\\repo' } }),
        thinking: 'PRIVATE INTERNAL REASONING MUST NOT LEAVE THE RESIDENT',
        reasoning_summary: 'I will inspect the repository state.',
        reasoning_summary_supported: true,
        run_id: 'model-run-1',
        engine: { provider: 'covert-engine', build_id: 'test-build', model: { file_name: 'test-model' } },
      };
    }
    return { available: true, reply: 'The repository state was inspected.', run_id: 'model-run-2' };
  };
  const out = await residentTurn('Check the repository state.', residentOptions({
    executionTrace,
    chat,
    invoke: async (tool, args) => ({
      ok: true,
      name: tool,
      authority: { class: 0, via: 'read-only' },
      timing_ms: 3,
      result: { branch: 'main', status: 'clean', api_token: 'do-not-show' },
    }),
  }));

  assert.equal(out.reply, 'The repository state was inspected.');
  const kinds = executionTrace.events.map(event => event.kind);
  assert.ok(kinds.includes('model.call.started'));
  assert.ok(kinds.includes('model.reasoning_summary.delta'));
  assert.ok(executionTrace.events.some(event => event.kind === 'progress.update' && /model call is starting/i.test(event.data.message)));
  assert.ok(executionTrace.events.some(event => event.kind === 'progress.update' && /response returned/i.test(event.data.message)));
  assert.ok(kinds.includes('tool.execution.started'));
  assert.ok(kinds.includes('tool.execution.completed'));
  assert.equal(executionTrace.events.find(event => event.kind === 'tool.execution.completed').data.result.api_token, '<redacted>');
  assert.doesNotMatch(JSON.stringify(out), /PRIVATE INTERNAL REASONING MUST NOT LEAVE THE RESIDENT/);
  assert.doesNotMatch(JSON.stringify(executionTrace.snapshot()), /PRIVATE INTERNAL REASONING MUST NOT LEAVE THE RESIDENT/);
  assert.equal(out.private_reasoning_observed, true);
});

test('raw model reasoning without a separately advertised summary is not represented as a summary', async () => {
  const trace = new ExecutionTrace();
  const out = await residentTurn('Answer from the supplied context.', residentOptions({
    executionTrace: trace,
    chat: async () => ({
      available: true,
      reply: 'A bounded answer.',
      thinking: 'A private chain that must not be shown.',
      run_id: 'model-run-private',
    }),
    invoke: async () => ({ ok: false, error: 'UNEXPECTED_TOOL' }),
  }));

  assert.equal(out.reply, 'A bounded answer.');
  assert.equal(trace.reasoning.userFacingSummary, false);
  assert.equal(trace.reasoning.privateReasoningObserved, true);
  assert.equal(trace.reasoning.capability, 'private-reasoning-suppressed');
  assert.doesNotMatch(JSON.stringify(out), /A private chain that must not be shown/);
});

test('execution trace persists with the conversation in an isolated CipherHome', () => {
  const tempHome = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-trace-history-'));
  const sessionPath = fileURLToPath(new URL('../src/session.mjs', import.meta.url));
  const sessionUrl = pathToFileURL(sessionPath).href;
  const script = [
    `import { appendChatTurn, recentChatTurns } from ${JSON.stringify(sessionUrl)};`,
    `appendChatTurn({ operator: 'inspect repo', reply: 'Done', execution_trace: { schema: ${JSON.stringify(EXECUTION_TRACE_SCHEMA)}, id: 'persisted-trace', events: [{ kind: 'progress.update', data: { stage: 'evidence-review', status: 'completed', message: 'Checked the result.' } }, { kind: 'tool.execution.completed', data: { ok: true, api_token: 'private-token-value', result: {installations:[{version:'1.2.3',access_token:'nested-secret'}]} } }, ...Array.from({length:40},(_,i)=>({kind:'progress.update',data:{message:'step '+i}}))] } });`,
    `const record = recentChatTurns(1)[0];`,
    `if (record?.execution_trace?.id !== 'persisted-trace' || record.execution_trace.events[0].kind !== 'progress.update' || record.execution_trace.events[0].data.message !== 'Checked the result.' || record.execution_trace.events[1].data.api_token !== '<redacted>') process.exit(2);`,
    `if (record.execution_trace.events.length !== 42 || record.execution_trace.events[1].data.result.installations[0].version !== '1.2.3' || record.execution_trace.events[1].data.result.installations[0].access_token !== '<redacted>') process.exit(3);`,
  ].join('\n');
  try {
    const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
      env: { ...process.env, CIPHER_HOME: tempHome },
      encoding: 'utf8',
      timeout: 10_000,
    });
    assert.equal(result.status, 0, result.stderr || result.stdout || 'isolated session persistence subprocess failed');
    const contents = fs.readFileSync(path.join(tempHome, 'state', 'chat-session.jsonl'), 'utf8');
    assert.match(contents, /"id":"persisted-trace"/);
    assert.doesNotMatch(contents, /private-token-value|nested-secret/);
  } finally {
    fs.rmSync(tempHome, { recursive: true, force: true });
  }
});

test('a flood of reasoning deltas never evicts a tool or model event', () => {
  const trace = new ExecutionTrace({ id: 'delta-flood', publish: () => {} });
  trace.add('turn.started', { status: 'accepted' });
  trace.add('model.call.started', { step: 0 });
  trace.add('tool.execution.started', { tool: 'web_search' });
  trace.add('tool.execution.completed', { tool: 'web_search', ok: true });
  for (let i = 0; i < 400; i++) trace.add('model.reasoning_summary.delta', { text: 'thinking ' + i });
  const snap = trace.snapshot();
  const kinds = snap.events.map((e) => e.kind);
  assert.ok(kinds.includes('tool.execution.started'), 'the tool start survives the flood');
  assert.ok(kinds.includes('tool.execution.completed'), 'the tool completion survives the flood');
  assert.ok(kinds.includes('model.call.started'), 'the model call survives the flood');
  assert.ok(snap.droppedEventCount > 0, 'the drop is counted, never hidden');
});
