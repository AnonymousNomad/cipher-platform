import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { after } from 'node:test';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-continuity-route-'));
process.env.CIPHER_HOME = home;
process.env.CIPHER_MISSION_ROOT = path.join(home, 'missions');

const { HttpAccess } = await import('../src/http-access.mjs?continuity-route-boundary-test');
const { createServer } = await import('../src/server.mjs?continuity-route-boundary-test');
const access = new HttpAccess();
const server = createServer({ access, port: 0 });
const taskId = 'child-12345678-1234-1234-1234-123456789abc';
const delegationDirectory = path.join(home, 'state', 'delegations');
fs.mkdirSync(delegationDirectory, { recursive: true });
const taskPath = path.join(delegationDirectory, `${taskId}.json`);
const projectRegistryPath = path.join(home, 'state', 'projects.json');
fs.mkdirSync(path.dirname(projectRegistryPath), { recursive: true });
fs.writeFileSync(projectRegistryPath, JSON.stringify({
  schema: 'cipher-project-registry/1',
  generated_at: '2026-11-06T12:00:00.000Z',
  projects: [{
    project_id: 'fixture-project',
    name: 'fixture-project',
    path: 'C:\\private\\project-root',
    git: {
      repo: true, availability: 'AVAILABLE', branch: 'feature/fixture', head: 'a'.repeat(40),
      remote: 'https://private.example/fixture', dirty: true, tracked_changes: 2, untracked: 1,
      secret_files: ['.env'],
    },
    provenance: { observed_at: '2026-11-06T11:59:00.000Z' },
  }],
  missing: [{ path: 'C:\\private\\missing-project' }],
}), 'utf8');
const originalProjectRegistryBytes = fs.readFileSync(projectRegistryPath);
fs.writeFileSync(taskPath, JSON.stringify({
  schema: 'cipher-delegation/1',
  id: taskId,
  status: 'RUNNING',
  dispatch_status: 'SESSION_ACKNOWLEDGED',
  created_at: '2026-11-06T12:00:00.000Z',
  updated_at: '2026-11-06T12:01:00.000Z',
  objective: 'private objective sentinel',
  context: 'private context sentinel',
  result: null,
  verification: null,
  project_git_identity: { head: 'a'.repeat(40) },
  credentials: { token: 'private credential sentinel' },
}), 'utf8');
const originalTaskBytes = fs.readFileSync(taskPath);

async function listen() {
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  return `http://127.0.0.1:${server.address().port}`;
}

after(async () => {
  if (server.listening) await new Promise((resolve) => server.close(resolve));
  fs.rmSync(home, { recursive: true, force: true });
});

test('continuity and project snapshot routes are operator-only, sanitized, and read-only', async () => {
  const base = await listen();

  const anonymous = await fetch(`${base}/api/delegation/continuity`);
  assert.equal(anonymous.status, 401);
  assert.equal((await anonymous.json()).error, 'ACCESS_REQUIRED');

  const anonymousProjects = await fetch(`${base}/api/workshop/project-status`);
  assert.equal(anonymousProjects.status, 401);
  assert.equal((await anonymousProjects.json()).error, 'ACCESS_REQUIRED');

  const guest = access.issueGuestSession('continuity-route-guest');
  const guestResponse = await fetch(`${base}/api/delegation/continuity`, {
    headers: { cookie: guest.cookie.split(';')[0], 'x-cipher-csrf': guest.csrf },
  });
  assert.equal(guestResponse.status, 403);
  assert.equal((await guestResponse.json()).error, 'GUEST_ROUTE_DENIED');
  const guestProjects = await fetch(`${base}/api/workshop/project-status`, {
    headers: { cookie: guest.cookie.split(';')[0], 'x-cipher-csrf': guest.csrf },
  });
  assert.equal(guestProjects.status, 403);
  assert.equal((await guestProjects.json()).error, 'GUEST_ROUTE_DENIED');

  const operator = access.issueOperatorSession();
  const operatorResponse = await fetch(`${base}/api/delegation/continuity`, {
    headers: { cookie: operator.cookie.split(';')[0], 'x-cipher-csrf': operator.csrf },
  });
  assert.equal(operatorResponse.status, 200);
  const snapshot = await operatorResponse.json();
  assert.equal(snapshot.ok, true);
  assert.equal(snapshot.tasks.length, 1);
  assert.equal(snapshot.tasks[0].continuity.classification, 'UNKNOWN');
  assert.equal(snapshot.tasks[0].continuity.safeToResume, false);
  assert.equal(snapshot.tasks[0].continuity.action, 'NONE_INSPECTION_ONLY');
  const serialized = JSON.stringify(snapshot);
  assert.equal(serialized.includes('private objective sentinel'), false);
  assert.equal(serialized.includes('private context sentinel'), false);
  assert.equal(serialized.includes('private credential sentinel'), false);
  assert.deepEqual(fs.readFileSync(taskPath), originalTaskBytes);
  assert.deepEqual(fs.readdirSync(delegationDirectory), [`${taskId}.json`]);

  const projectResponse = await fetch(`${base}/api/workshop/project-status`, {
    headers: { cookie: operator.cookie.split(';')[0], 'x-cipher-csrf': operator.csrf },
  });
  assert.equal(projectResponse.status, 200);
  const projectSnapshot = await projectResponse.json();
  assert.equal(projectSnapshot.ok, true);
  assert.equal(projectSnapshot.projects.length, 1);
  assert.deepEqual(projectSnapshot.projects[0], {
    name: 'fixture-project',
    gitState: 'DIRTY',
    branch: 'feature/fixture',
    head: 'a'.repeat(40),
    trackedChanges: 2,
    untracked: 1,
    observedAt: '2026-11-06T11:59:00.000Z',
  });
  const projectSerialized = JSON.stringify(projectSnapshot);
  for (const privateValue of ['C:\\private', 'private.example', 'secret_files', '.env']) {
    assert.equal(projectSerialized.includes(privateValue), false);
  }
  assert.deepEqual(fs.readFileSync(projectRegistryPath), originalProjectRegistryBytes);
});
