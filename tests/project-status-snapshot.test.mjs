import assert from 'node:assert/strict';
import test from 'node:test';

const { projectStatusSnapshot } = await import('../src/discovery/commission.mjs?project-status-snapshot-test');

test('projects a bounded, timestamped Git snapshot without paths, remotes, or file names', () => {
  const snapshot = projectStatusSnapshot({
    generated_at: '2026-11-06T12:00:00.000Z',
    projects: [{
      name: 'Fixture project',
      path: 'E:\\private\\do-not-return',
      git: {
        repo: true,
        availability: 'AVAILABLE',
        branch: 'feature/demo',
        head: 'a'.repeat(40),
        remote: 'https://private.example/repo',
        dirty: true,
        tracked_changes: 3,
        untracked: 2,
        secret_files: ['.env'],
      },
      provenance: { observed_at: '2026-11-06T11:59:00.000Z' },
    }],
    missing: [{ path: 'C:\\private\\missing' }],
  });

  assert.deepEqual(snapshot.projects[0], {
    name: 'Fixture project',
    gitState: 'DIRTY',
    branch: 'feature/demo',
    head: 'a'.repeat(40),
    trackedChanges: 3,
    untracked: 2,
    observedAt: '2026-11-06T11:59:00.000Z',
  });
  assert.equal(snapshot.source, 'commissioned project registry snapshot');
  assert.equal(snapshot.snapshotAt, '2026-11-06T12:00:00.000Z');
  assert.equal(snapshot.projectCount, 1);
  assert.equal(snapshot.missingCount, 1);
  const serialized = JSON.stringify(snapshot);
  for (const privateValue of ['E:\\private', 'private.example', 'secret_files', '.env']) {
    assert.equal(serialized.includes(privateValue), false);
  }
});

test('does not infer clean state when observation time or a committed HEAD is unavailable', () => {
  const snapshot = projectStatusSnapshot({ projects: [
    { name: 'Missing time', git: { repo: true, availability: 'AVAILABLE', dirty: true, head: 'b'.repeat(40) } },
    { name: 'Missing HEAD', git: { repo: true, availability: 'AVAILABLE', dirty: false }, provenance: { observed_at: '2026-11-06T12:00:00.000Z' } },
    { name: 'Not a repository', git: { repo: false }, provenance: { observed_at: '2026-11-06T12:00:00.000Z' } },
    { name: 'Not a repository without time', git: { repo: false } },
  ] });

  assert.deepEqual(snapshot.projects.map((project) => project.gitState), ['UNKNOWN', 'UNKNOWN', 'NOT_A_REPOSITORY', 'UNKNOWN']);
  assert.equal(snapshot.projects[0].head, null);
  assert.equal(snapshot.projects[1].head, null);
});

test('bounds rows and reports missing or malformed registry data as unavailable', () => {
  const projects = Array.from({ length: 4 }, (_, index) => ({ name: `P${index}` }));
  const snapshot = projectStatusSnapshot({ projects, missing: [] }, { limit: 2 });
  assert.equal(snapshot.displayedCount, 2);
  assert.equal(snapshot.projectCount, 4);
  assert.equal(snapshot.truncated, true);

  assert.equal(projectStatusSnapshot(null).ok, false);
  assert.equal(projectStatusSnapshot({ projects: 'invalid' }).ok, false);
});
