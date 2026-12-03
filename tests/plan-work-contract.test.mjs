import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { renderPlanCard, renderTimeline } = await import('../src/ui/desktop/plan-ui.mjs');

function plan(status = 'awaiting_approval') {
  return {
    id: 'pl_test', version: 2, goal_id: 'g_test', status,
    objective: 'Create <script>alert(1)</script> safely',
    objective_sha256: 'a'.repeat(64), content_sha256: 'b'.repeat(64),
    acceptance: ['file exists: result.txt'],
    steps: [{
      id: 'S1', objective: 'Write result', depends_on: [],
      tools: [{ name: 'fs_write', authority_class: 1, args_summary: 'result only' }],
      verify: ['file exists: result.txt'], risks: ['wrong path'], rollback: 'retain prior bytes',
    }],
  };
}

test('awaiting plan renders exact revision, tools, risks, and three decisions', () => {
  const html = renderPlanCard({ plan: plan(), goal: { id: 'g_test', attempts: [] }, sourceRoute: '/api/plan/current' });
  assert.match(html, /AWAITING YOU/);
  assert.match(html, /pl_test/);
  assert.match(html, /v2/);
  assert.match(html, /bbbbbbbbbbbb/);
  assert.match(html, /fs_write/);
  assert.match(html, /CLASS 1/);
  assert.match(html, /wrong path/);
  assert.match(html, /retain prior bytes/);
  assert.match(html, /id="plan-approve"/);
  assert.match(html, /id="plan-modify"/);
  assert.match(html, /id="plan-reject"/);
  assert.match(html, /id="plan-modify-form"/);
  assert.match(html, /RUN LOCKED UNTIL THIS REVISION IS APPROVED/);
  assert.match(html, /\/api\/plan\/current/);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.doesNotMatch(html, /<script>alert/);
});

test('approved, modified, rejected, running, and done states never fake an approval action', () => {
  for (const status of ['approved', 'superseded', 'rejected', 'running', 'done']) {
    const html = renderPlanCard({ plan: plan(status), goal: { id: 'g_test', attempts: [] }, sourceRoute: '/api/goals/g_test/plan' });
    assert.doesNotMatch(html, /id="plan-approve"/);
    assert.doesNotMatch(html, /id="plan-reject"/);
    assert.doesNotMatch(html, /RUN LOCKED UNTIL THIS REVISION IS APPROVED/);
  }
});

test('missing and unavailable plans are honest and contain no specimen', () => {
  assert.match(renderPlanCard({ plan: null, goal: null }), /NO PLAN/);
  assert.match(renderPlanCard({ plan: null, goal: null, error: 'UNREACHABLE - the daemon did not answer' }), /UNAVAILABLE/);
  const html = renderPlanCard({ plan: plan(), goal: null });
  assert.doesNotMatch(html, /Delete 2.1 GB/);
  assert.doesNotMatch(html, /1284 records/);
  assert.doesNotMatch(html, /78%/);
});

test('timeline cites ordered step ids, verification, tools, traces, and receipts', () => {
  const html = renderTimeline({
    id: 'g_test', status: 'done', plan_state: { current_step_index: 2, completed_step_ids: ['S1', 'S2'] },
    attempts: [
      {
        n: 1, step_id: 'S1', step_index: 0, verdict: 'MET', summary: 'verified first', trace_id: 'trace-1',
        tool_calls: ['fs_write'],
        execution_trace: { events: [{ kind: 'tool.execution.completed', data: { tool: 'fs_write', receipt_id: 'receipt-1', ok: true } }] },
        checks: [{ criterion: 'file exists: first.txt', status: 'VERIFIED', detail: 'first exists' }],
      },
      {
        n: 2, step_id: 'S2', step_index: 1, verdict: 'BLOCKED', summary: 'authority refused', trace_id: 'trace-2',
        dispatch: { delegate: { specialist: 'local-implementer' } }, execution_trace: { events: [] }, checks: [],
      },
    ],
  });
  assert.match(html, /S1/);
  assert.match(html, /S2/);
  assert.match(html, /fs_write/);
  assert.match(html, /trace-1/);
  assert.match(html, /receipt-1/);
  assert.match(html, /VERIFIED/);
  assert.match(html, /local-implementer/);
  assert.match(html, /authority refused/);
});

test('empty timeline and unavailable goal stay explicit', () => {
  assert.match(renderTimeline(null), /UNAVAILABLE/);
  assert.match(renderTimeline({ attempts: [], status: 'open' }), /NO EXECUTION ATTEMPTS/);
});

test('WORK shell and goal CLI carry the plan wiring', () => {
  const html = fs.readFileSync(path.join(ROOT, 'src/ui/desktop/work.html'), 'utf8');
  const js = fs.readFileSync(path.join(ROOT, 'src/ui/desktop/work.js'), 'utf8');
  const cli = fs.readFileSync(path.join(ROOT, 'scripts/goal-run.mjs'), 'utf8');
  assert.match(html, /id="plan-approval-sec"/);
  assert.match(html, /id="plan-approval-host"/);
  assert.match(html, /id="plan-timeline-host"/);
  assert.match(js, /plan-ui\.mjs/);
  assert.match(js, /\/api\/plan\/current/);
  const server = fs.readFileSync(path.join(ROOT, 'src/server.mjs'), 'utf8');
  assert.match(server, /['"]\.mjs['"]\s*:\s*['"]application\/javascript/);
  assert.match(cli, /\/plan\/draft/);
  assert.match(cli, /--run-approved/);
});
