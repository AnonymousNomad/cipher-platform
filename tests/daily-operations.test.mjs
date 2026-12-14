import assert from 'node:assert/strict';
import test from 'node:test';
import { renderDailyOperations } from '../src/ui/daily-operations.js';

test('daily operations renders source-backed task, project, mesh and continuity state without actions', () => {
  const html = renderDailyOperations({
    status: { name: 'Cipher', uptime_s: 12 },
    telemetry: { sampled_at: '2026-11-06T12:00:00.000Z', signals: { disk_free_gb: { state: 'VALUE', value: 65.3 }, ram_used_pct: { state: 'VALUE', value: 82 } } },
    registry: { counts: { READY: 8 }, entries: Array(10).fill({}) },
    initiative: {
      generated_at: '2026-11-06T12:00:01.000Z',
      suggestions: [{
        priority: 'HIGH', title: 'Protect dirty work', finding: 'One repository has changes.',
        evidence: [{ source: 'git status --porcelain=v1', project: 'fixture', detail: '2 tracked changes', observed_at: '2026-11-06T11:59:00.000Z' }],
      }],
    },
    tasks: { tasks: [{ owner: 'operator', status: 'open', text: 'Review proposal' }] },
    continuity: { ok: true, tasks: [{ id: 'child-example', continuity: { classification: 'UNKNOWN', reasonCodes: ['ENVIRONMENT_IDENTITY_NOT_RECORDED'] } }] },
    mesh: { ok: true, result: { availability: 'AVAILABLE', self: 'cipher', ts: '2026-11-06T12:00:02.000Z', assignments: [{ owner: 'cipher', status: 'ACTIVE', project: 'fixture' }, { owner: 'other', status: 'ACTIVE', project: 'private-other' }] } },
    projectStatus: {
      schema: 'cipher-project-status-snapshot/1', ok: true,
      source: 'commissioned project registry snapshot', snapshotAt: '2026-11-06T11:55:00.000Z',
      projectCount: 2, displayedCount: 2, truncated: false,
      projects: [
        { name: 'dirty-fixture', gitState: 'DIRTY', branch: 'feature/work', head: 'a'.repeat(40), trackedChanges: 2, untracked: 1, observedAt: '2026-11-06T11:54:00.000Z' },
        { name: 'clean-fixture', gitState: 'CLEAN', branch: 'main', head: 'b'.repeat(40), trackedChanges: 0, untracked: 0, observedAt: '2026-11-06T11:53:00.000Z' },
      ],
    },
    observedAt: '2026-11-06T12:00:03.000Z',
  });

  assert.match(html, /Daily Operations/);
  assert.match(html, /Review proposal/);
  assert.match(html, /git status --porcelain=v1/);
  assert.match(html, /UNKNOWN/);
  assert.match(html, /fixture · ACTIVE/);
  assert.match(html, /Repository snapshots/);
  assert.match(html, /Cached commissioning evidence only/);
  assert.match(html, /<strong>DIRTY<\/strong> · dirty-fixture/);
  assert.match(html, /<strong>CLEAN<\/strong> · clean-fixture/);
  assert.match(html, /HEAD aaaaaaaaaaaa/);
  assert.doesNotMatch(html, /E:\\private/);
  assert.doesNotMatch(html, /private-other/);
  assert.doesNotMatch(html, /<button|<form/);
});

test('unavailable sources remain unavailable rather than becoming zero or healthy', () => {
  const html = renderDailyOperations({
    status: null, telemetry: null, registry: null, initiative: null,
    tasks: null, continuity: null, mesh: null, projectStatus: null, observedAt: '2026-11-06T12:00:00.000Z',
  });

  assert.match(html, /Cipher status unavailable/);
  assert.match(html, /UNAVAILABLE/);
  assert.match(html, /ownership is not inferred/);
  assert.match(html, /no count is inferred/);
  assert.match(html, /no Git state is inferred/);
  assert.doesNotMatch(html, /0 \/ 0 ready/);
});

test('continuity counts cover the full snapshot while rendering only a bounded sample', () => {
  const tasks = [
    { id: 'task-1', continuity: { classification: 'ACTIVE', reasonCodes: ['LIVE'] } },
    { id: 'task-2', continuity: { classification: 'INTERRUPTED', reasonCodes: ['STOPPED'] } },
    { id: 'task-3', continuity: { classification: 'STALE', reasonCodes: ['HEAD_CHANGED'] } },
    { id: 'task-4', continuity: { classification: 'UNKNOWN', reasonCodes: ['MISSING_EVIDENCE'] } },
    { id: 'task-5', continuity: { classification: 'UNKNOWN', reasonCodes: ['MISSING_EVIDENCE'] } },
    { id: 'task-6', continuity: { classification: 'INTERRUPTED', reasonCodes: ['STOPPED'] } },
  ];
  const html = renderDailyOperations({ continuity: { ok: true, tasks } });

  assert.match(html, /1 active · 2 interrupted · 1 stale · 2 unknown/);
  assert.match(html, /Showing 5 of 6 delegation records/);
  assert.match(html, /task-5/);
  assert.doesNotMatch(html, /task-6/);
});

test('HTML supplied by task and project evidence is escaped', () => {
  const html = renderDailyOperations({
    tasks: { tasks: [{ owner: '<script>', status: 'open', text: '<img src=x onerror=1>' }] },
    initiative: { suggestions: [{ priority: 'HIGH', title: '<b>bad</b>', finding: '<script>bad</script>', evidence: [{ source: '<svg>', detail: '&' }] }] },
    projectStatus: {
      ok: true, source: 'registry', snapshotAt: 'now', displayedCount: 1, projectCount: 1,
      projects: [{ name: '<img src=x>', gitState: 'DIRTY', branch: '<script>', head: 'a'.repeat(40), trackedChanges: 1, untracked: 0, observedAt: 'now', path: 'C:\\private\\data' }],
    },
    observedAt: 'now',
  });

  assert.doesNotMatch(html, /<script>|<img|<b>bad|<svg>/);
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /&lt;img/);
  assert.doesNotMatch(html, /<script>|<img src=x>/);
  assert.doesNotMatch(html, /C:\\private\\data/);
});

test('open tasks are not hidden behind older completed rows', () => {
  const html = renderDailyOperations({
    tasks: { tasks: [
      ...Array.from({ length: 7 }, (_, index) => ({ status: 'done', text: `old task ${index}` })),
      { status: 'open', owner: 'operator', text: 'visible open task' },
    ] },
  });

  assert.match(html, /visible open task/);
});
