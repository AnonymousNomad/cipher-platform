// The operator's ABSOLUTE EXCLUSION must hold at the gate itself, not only in
// worker discipline.
//
// MEASURED 2026-12-03: C:\NomadicLabs\WorkerHarness\PROJECT_INDEX.json maps the
// project name cipher-programmed-intelligence to a path INSIDE the excluded
// directory, and the ledger holds that project ACTIVE under minimax. Before this
// change a minimax-actor mutation at a path inside the exclusion would have been
// ALLOWED by ownershipVerdict.
//
// The fixture cases run against a TEMP harness root so they do not depend on
// live machine state; the live case runs in a CHILD PROCESS because HARNESS_ROOT
// is a module-level constant and cannot be switched inside one process.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..');
const EXCLUDED = 'C:\\Users\\Grey_\\OneDrive\\Documents\\MiniMax\\Cipher program weights';
const SAFE_HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-exclusion-home-'));

// The LIVE default-root case reads the operator's C: mesh PROJECT_INDEX. Where
// that index is absent, the live wiring is NOT_TESTED with the named
// prerequisite; every temp-root fixture case above still runs.
const LIVE_INDEX_PRESENT = fs.existsSync(path.join(process.env.WORKER_HARNESS_ROOT || 'C:\\NomadicLabs\\WorkerHarness', 'PROJECT_INDEX.json'));
const NEEDS_LIVE_INDEX = LIVE_INDEX_PRESENT
  ? false
  : 'the live C: mesh PROJECT_INDEX.json is not present on this machine; the live default-root wiring is NOT_TESTED without it';
const HARNESS = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-exclusion-harness-'));

fs.mkdirSync(path.join(HARNESS, 'mesh'), { recursive: true });
fs.writeFileSync(path.join(HARNESS, 'PROJECT_INDEX.json'), JSON.stringify({
  projects: [
    { name: 'cipher-programmed-intelligence', path: EXCLUDED + '\\CipherProgrammedIntelligence' },
    { name: 'fixture-project', path: 'C:\\FixtureRoot\\fixture-project' },
  ],
}), 'utf8');
fs.writeFileSync(path.join(HARNESS, 'mesh', 'team-state.json'), JSON.stringify({
  policy: { defaultMutation: 'DENY_UNLESS_ASSIGNED' },
  assignments: [
    { project: 'cipher-programmed-intelligence', owner: 'minimax', status: 'ACTIVE' },
    { project: 'fixture-project', owner: 'minimax', status: 'ACTIVE' },
  ],
}), 'utf8');

process.env.CIPHER_HOME = SAFE_HOME;
process.env.WORKER_HARNESS_ROOT = HARNESS;
process.env.CIPHER_ACTOR_WORKER = 'minimax';
delete process.env.CIPHER_PRODUCTION;

const url = (rel) => pathToFileURL(path.join(REPO, ...rel.split('/'))).href;
const gate = await import(url('src/workstation/v0/assignment.mjs'));

test('the exclusion is exactly the operator path, and does not swallow its parent', () => {
  assert.deepEqual(gate.EXCLUDED_PATHS, [EXCLUDED]);
  assert.equal(gate.isExcludedPath(EXCLUDED), true);
  assert.equal(gate.isExcludedPath(EXCLUDED + '\\CipherProgrammedIntelligence\\weights.bin'), true);
  assert.equal(gate.isExcludedPath(path.dirname(EXCLUDED)), false, 'the parent holds other working trees');
  assert.equal(gate.isExcludedPath(EXCLUDED + '-archive'), false, 'a similar sibling name is not excluded');
  assert.equal(gate.isExcludedPath('E:/pc-manager/src/config.mjs'), false);
});

test('the registry never names an excluded path', () => {
  assert.equal(gate.projectForPath(EXCLUDED + '\\CipherProgrammedIntelligence\\weights.bin'), null);
  assert.equal(gate.projectForPath('C:\\FixtureRoot\\fixture-project\\src\\a.js')?.name, 'fixture-project');
});

test('a mutation inside the exclusion is DENIED even for the ACTIVE owner', () => {
  const v = gate.checkCapability('fs_write', { path: EXCLUDED + '\\CipherProgrammedIntelligence\\weights.bin' });
  assert.equal(v.decision, 'DENIED');
  assert.equal(v.reason, 'PATH_EXCLUDED_BY_OPERATOR');
});

test('content-read and metadata-read are refused inside the exclusion too', () => {
  for (const [name, args] of [
    ['fs_read', { path: EXCLUDED + '\\notes.md' }],
    ['fs_search', { root: EXCLUDED }],
    ['git_status', { repo: EXCLUDED }],
    ['project_detect', { dir: EXCLUDED }],
  ]) {
    const v = gate.checkCapability(name, args);
    assert.equal(v.decision, 'DENIED', name + ' must be refused');
    assert.equal(v.reason, 'PATH_EXCLUDED_BY_OPERATOR', name + ' reason');
  }
});

test('an excluded path in terminal argv is refused', () => {
  const v = gate.checkCapability('terminal_execute', { cwd: 'C:/FixtureRoot', argv: [EXCLUDED + '\\x'] });
  assert.equal(v.decision, 'DENIED');
  assert.equal(v.reason, 'PATH_EXCLUDED_BY_OPERATOR');
});

test('a local state/projects.json supplement cannot re-open the exclusion', () => {
  fs.mkdirSync(path.join(SAFE_HOME, 'state'), { recursive: true });
  fs.writeFileSync(path.join(SAFE_HOME, 'state', 'projects.json'), JSON.stringify({
    projects: [{ name: 'weights', path: EXCLUDED }],
  }), 'utf8');
  assert.equal(gate.projectForPath(EXCLUDED + '\\anything'), null);
  const v = gate.checkCapability('fs_write', { path: EXCLUDED + '\\anything' });
  assert.equal(v.decision, 'DENIED');
  assert.equal(v.reason, 'PATH_EXCLUDED_BY_OPERATOR');
});

test('an ordinary project is still allowed for its ACTIVE owner', () => {
  const v = gate.checkCapability('fs_write', { path: 'C:\\FixtureRoot\\fixture-project\\src\\a.js' });
  assert.equal(v.decision, 'ALLOWED');
  assert.equal(v.reason, 'ACTIVE_ASSIGNMENT_MATCH');
});

test('LIVE default root: the C: index is used, pc-manager still resolves, the exclusion still refuses', { skip: NEEDS_LIVE_INDEX }, () => {
  const env = { ...process.env, CIPHER_HOME: SAFE_HOME, CIPHER_ACTOR_WORKER: 'minimax' };
  delete env.WORKER_HARNESS_ROOT;
  delete env.CIPHER_PRODUCTION;
  const code =
    'const g = await import(' + JSON.stringify(url('src/workstation/v0/assignment.mjs')) + ');' +
    'const r7 = g.projectForPath("E:/covert-engine-thinking-20261103/src");' +
    'const pm = g.checkCapability("fs_write", { path: "E:/pc-manager/src/config.mjs" });' +
    'const ex = g.checkCapability("fs_write", { path: ' + JSON.stringify(EXCLUDED + '\\CipherProgrammedIntelligence\\probe-do-not-touch.bin') + ' });' +
    'console.log(JSON.stringify({ r7: r7 && r7.name, pm: pm.decision + "/" + pm.reason, ex: ex.decision + "/" + ex.reason }));';
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', code], {
    cwd: REPO, env, encoding: 'utf8', timeout: 120000,
  });
  assert.equal(r.status, 0, r.stderr);
  const j = JSON.parse(String(r.stdout || '').trim());
  assert.equal(j.r7, 'covert-engine-r7-source', 'the default root must now read the C: index');
  assert.equal(j.pm, 'ALLOWED/ACTIVE_ASSIGNMENT_MATCH');
  assert.equal(j.ex, 'DENIED/PATH_EXCLUDED_BY_OPERATOR');
});
