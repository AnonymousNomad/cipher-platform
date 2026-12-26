// HOST ACTIVITY ROWS + CONTEXT INJECTION ROWS + THE THINKING GLIMMER.
// The resident records what the harness injected (a context.injection trace
// event + data.context_injections); the face renders blue activity rows from
// the turn's execution_trace; the reasoning label gets the purple glimmer.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const REPO = path.resolve(import.meta.dirname, '..');
const read = (p) => fs.readFileSync(path.join(REPO, p), 'utf8');

const { residentTurn } = await import('../src/resident.mjs');
const { recordLesson } = await import('../src/delegation/memory-lessons.mjs');

const PROJECTION = { generated_at: '2026-12-25T00:00:00.000Z', sections: {}, text: 'PROJECTION' };
function traceStub() {
  const events = [];
  return { events, reasoning: {}, add(kind, data) { events.push({ kind, data }); }, setModel() {}, setReasoning() {} };
}
async function runOnce(raw, extra = {}) {
  const trace = traceStub();
  const out = await residentTurn(raw, {
    chat: async () => ({ available: true, reply: 'Checked.', run_id: 'r1' }),
    projection: PROJECTION,
    legalTools: [{ name: 'fs_read', class: 0 }],
    noRemember: true, history: [], turns: [], actor: 'test', maxTools: 2,
    record: () => ({ id: 'stub' }),
    executionTrace: trace,
    ...extra,
  });
  return { out, trace };
}

test('the turn records the context injection receipt (trace event + data list)', async () => {
  const { out, trace } = await runOnce('Say checked.');
  const injected = trace.events.filter((e) => e.kind === 'context.injection');
  assert.equal(injected.length, 1, 'exactly one context.injection trace event per turn');
  assert.deepEqual(injected[0].data.items, ['time-context'], 'fresh home: only the time reading is injected');
  assert.deepEqual(out.data.context_injections, ['time-context'], 'the turn data carries the same receipt');
});

test('a recorded lesson adds the lessons item to the receipt, in reminder order', async () => {
  const lane = 'E:\\activity-lane';
  recordLesson({ home: process.env.CIPHER_HOME, lane, text: 'A cited activity lesson.', cite: 'audit:20261225001' });
  const { out, trace } = await runOnce('Say checked again.', { projectRoot: lane });
  const injected = trace.events.filter((e) => e.kind === 'context.injection');
  assert.deepEqual(injected[0].data.items, ['time-context', 'lessons']);
  assert.deepEqual(out.data.context_injections, ['time-context', 'lessons']);
});

test('the face builds activity rows from the trace and streams them live (model-name blue, failed marked)', () => {
  const app = read('src/ui/desktop/app.js');
  for (const fn of ['function toolVerb(tool)', 'function toolDetail(args)', 'function actRow(', 'function traceEventsOf(turn)', 'function activityRowsFromEvents(events)', 'function noteLiveActivity(event)', 'function resetLiveActivity()']) {
    assert.ok(app.includes(fn), fn + ' missing');
  }
  assert.match(app, /fs_read: 'Read file'/);
  assert.match(app, /terminal_execute: 'Ran command'/);
  assert.match(app, /fs_write: 'Edited'/);
  assert.match(app, /kind === 'context.injection'/);
  assert.match(app, /kind === 'tool.execution.completed'/);
  assert.match(app, /rows.push\(actRow\(\{ kind: 'Context injection', detail: String\(item\) \}\)\)/);
  assert.match(app, /for \(const row of activityRowsFromEvents\(traceEventsOf\(turn\)\)\) log\.appendChild\(row\);/);
  assert.match(app, /noteLiveActivity\(frame\.event\);/);
  assert.match(app, /resetLiveActivity\(\);/);
});

test('activity rows are cyan (model-name blue) and the thinking label carries the purple glimmer', () => {
  const css = read('src/ui/desktop/design-instrument.css');
  assert.match(css, /\.act-row\{display:flex;align-items:baseline;gap:8px;[^}]*color:var\(--cyan\)/);
  assert.match(css, /\.act-kind\{color:#7fd6ee;flex:none\}/);
  assert.match(css, /\.act-row\.act-failed \.act-status\{color:var\(--bad\)\}/);
  assert.match(css, /\.act-live\{display:contents\}/);
  assert.match(css, /\.think-title\{color:#d5cfea;background:linear-gradient\(90deg,#9b82f3 0%,#d5cfea 38%,#f4efff 50%,#d5cfea 62%,#9b82f3 100%\)/);
  assert.match(css, /animation:think-glimmer 2\.8s linear infinite/);
  assert.match(css, /@keyframes think-glimmer\{/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)\{\.think-title\{animation:none;background:none;-webkit-text-fill-color:#d5cfea;color:#d5cfea\}\}/);
});
