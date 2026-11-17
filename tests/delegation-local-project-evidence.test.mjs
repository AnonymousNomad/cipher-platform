import test from 'node:test';
import { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-local-helper-home-'));
const projectRoot = path.join(home, 'registered-project');
fs.mkdirSync(path.join(home, 'state'), { recursive: true });
fs.mkdirSync(projectRoot, { recursive: true });
fs.writeFileSync(path.join(home, 'state', 'projects.json'), JSON.stringify({
  projects: [{ name: 'fixture-project', path: projectRoot }],
}), 'utf8');
process.env.CIPHER_HOME = home;
process.env.CIPHER_MISSION_ROOT = path.join(home, 'missions');

const broker = await import('../src/delegation/broker.mjs?local-project-evidence-test');
after(() => fs.rmSync(home, { recursive: true, force: true }));

test('local helper reads only selected registered project files before inference and never persists their contents', async () => {
  const source = 'export const fixture = true;\napi_key=sk-test-secret-value';
  const digest = createHash('sha256').update(source).digest('hex');
  const status = {
    ok: true,
    result: { ok: true, head: '1'.repeat(40), branch: 'fixture', dirty: true, tracked_changes: 1, untracked: 0, changes: 1 },
  };
  const events = [];
  let receivedTask = null;
  const created = await broker.createLocalHelper({
    role: 'cipher-local-reviewer',
    objective: 'Review the selected implementation file for correctness.',
    project_root: projectRoot,
    evidence_paths: ['src/example.mjs'],
    acceptance_criteria: ['Cite only supplied evidence.'],
  }, {
    readEvidence: async ({ projectRoot: root, paths }) => {
      events.push('read');
      assert.equal(root, projectRoot);
      assert.deepEqual(paths, ['src/example.mjs']);
      return {
        ok: true,
        before: status,
        after: status,
        files: [{
          path: 'src/example.mjs',
          response: {
            ok: true,
            result: {
              bytes: Buffer.byteLength(source),
              truncated: false,
              sha256_scope: 'COMPLETE_FILE',
              sha256_bytes: Buffer.byteLength(source),
              sha256: digest,
              text: source,
            },
          },
        }],
      };
    },
    runHelper: async (task) => {
      events.push('model');
      receivedTask = task;
      return {
        ok: true,
        text: 'The selected source declares a fixture constant; the credential-shaped value was redacted.',
        attribution: { author: 'cipher-local-reviewer', shared_model: true, independent_model: false },
        engine: { build_id: 'fixture' },
        timings: { total_ms: 1 },
      };
    },
  });

  assert.equal(created.ok, true);
  const completed = await broker.wait(created.task.id, { timeoutMs: 5000, pollMs: 10 });
  assert.equal(completed.status, 'COMPLETE');
  assert.deepEqual(events, ['read', 'model']);
  assert.match(receivedTask.context, /export const fixture = true/);
  assert.doesNotMatch(receivedTask.context, /sk-test-secret-value/);
  const persistedPath = path.join(home, 'state', 'delegations', `${created.task.id}.json`);
  const persisted = fs.readFileSync(persistedPath, 'utf8');
  assert.doesNotMatch(persisted, /sk-test-secret-value|export const fixture/);
  const view = broker.localHelperTaskView(completed);
  assert.equal(view.project, 'fixture-project');
  assert.equal(view.evidence_files[0].path, 'src/example.mjs');
  assert.equal(Object.hasOwn(view, 'project_root'), false);
});

test('failed assignment-gated evidence capture prevents local helper inference', async () => {
  let modelCalls = 0;
  const created = await broker.createLocalHelper({
    role: 'cipher-local-debug-analyst',
    objective: 'Diagnose only the selected evidence.',
    project_root: projectRoot,
    evidence_paths: ['README.md'],
    acceptance_criteria: ['State only what the evidence supports.'],
  }, {
    readEvidence: async () => ({ ok: false, error: 'PROJECT_NOT_ASSIGNED', path: 'README.md' }),
    runHelper: async () => { modelCalls += 1; return { ok: true, text: 'must not run' }; },
  });
  assert.equal(created.ok, true);
  const failed = await broker.wait(created.task.id, { timeoutMs: 5000, pollMs: 10 });
  assert.equal(failed.status, 'FAILED');
  assert.equal(failed.error, 'PROJECT_NOT_ASSIGNED');
  assert.equal(modelCalls, 0);
});
