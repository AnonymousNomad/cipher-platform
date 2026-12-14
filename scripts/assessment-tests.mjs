import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-assessment-test-'));
process.env.CIPHER_HOME = sandbox;
process.env.CIPHER_EDITION = 'operator';
process.env.CIPHER_COLLABORATOR_ID = 'operator';
const {
  buildAssessment,
  refreshAssessment,
  loadAssessment,
  assessmentBriefing,
  applyAssessmentAction,
} = await import('../src/assessment/assessment.mjs');

function project(name, overrides = {}) {
  return {
    project_id: name,
    name,
    path: `C:\\Public\\${name}`,
    provenance: { observed_at: new Date().toISOString() },
    readme: { excerpt: '# fixture' },
    agents: null,
    ci: [],
    tests: [],
    build_systems: ['npm'],
    broken_build_refs: [],
    git: {
      repo: true,
      availability: 'AVAILABLE',
      branch: 'main',
      upstream: 'origin/main',
      remote: `https://example.invalid/${name}.git`,
      dirty: false,
      tracked_changes: 0,
      untracked: 0,
      ahead: 0,
      behind: 0,
      secret_files: [],
    },
    ...overrides,
  };
}

const clean = project('clean-fixture', { ci: ['.github/workflows/ci.yml'], tests: ['tests'] });
const dirty = project('dirty-fixture', { git: { ...project('x').git, dirty: true, tracked_changes: 2, untracked: 1 } });
const local = project('local-fixture', { git: { ...project('x').git, remote: null, upstream: null } });
const broken = project('broken-fixture', {
  broken_build_refs: [{ script: 'build', command: 'node missing.mjs', missing: 'C:\\Public\\broken-fixture\\missing.mjs' }],
  git: { ...project('x').git, secret_files: ['.env'] },
});
const unreadable = project('unreadable-fixture', { git: { repo: true, availability: 'UNREADABLE', error: 'NOT_A_REPO' } });
const dirty2 = project('dirty-fixture-2', { git: { ...project('x').git, dirty: true, tracked_changes: 1, untracked: 0 } });
const local2 = project('local-fixture-2', { git: { ...project('x').git, remote: null, upstream: null } });
const registry = {
  schema: 'cipher-project-registry/1',
  generated_at: new Date().toISOString(),
  projects: [clean, dirty, local, broken, unreadable, dirty2, local2],
  relationships: [],
};
const initiative = {
  suggestions: [
    {
      rule: 'DIRTY_WORKTREE', title: 'Protect dirty work', priority: 'HIGH',
      finding: 'dirty-fixture has uncommitted work', why_it_matters: 'Could be lost',
      proposed_action: 'Review and commit or stash', expected_benefit: 'Avoid loss', risks: 'Review first',
      confidence: 1, authority_required: 'OPERATOR_APPROVAL', rollback: 'No action',
      evidence: [{ source: 'git status', detail: '2 tracked', project: 'dirty-fixture', path: dirty.path }],
      affected_projects: [{ name: 'dirty-fixture', path: dirty.path }],
    },
  ],
};
const tools = {
  available: [{ name: 'git' }, { name: 'npm' }],
  unavailable: [{ name: 'rustc' }],
};
const receipts = [
  { kind: 'action_receipt', capability: 'test_execute', ok: true, timing_ms: 42, ts: new Date().toISOString(), args_summary: { repo: clean.path } },
];
const beforeRegistry = JSON.stringify(registry);

const assessment = buildAssessment({ registry, initiative, tools, evidence: receipts });
assert.equal(assessment.status, 'COMPLETE');
assert.equal(assessment.subject.kind, 'collaborator');
assert.equal(assessment.policy.personal_traits, false);
assert.equal(assessment.policy.execution_authorized, false);
assert.equal(assessment.policy.grants_authority, false);
assert.ok(assessment.summary.strengths >= 2, 'strengths generated');
assert.ok(assessment.summary.risks >= 4, 'risks generated');
assert.ok(assessment.summary.habits >= 2, 'habits generated');
assert.ok(assessment.summary.recommendations >= 1, 'recommendations generated');
const rules = new Set(assessment.items.map((i) => i.rule));
for (const rule of ['VERIFIED_UPSTREAM_HYGIENE', 'DIRTY_WORKTREE', 'LOCAL_ONLY_REPOSITORY', 'BROKEN_BUILD_REFERENCE', 'TRACKED_CREDENTIAL_REFERENCE', 'GIT_STATE_UNREADABLE', 'WORK_IN_PROGRESS_ACCUMULATION', 'VERIFIED_TEST_EVIDENCE']) {
  assert.ok(rules.has(rule), `expected ${rule}`);
}
const noTestAssessment = buildAssessment({ registry, tools, evidence: [] });
assert.ok(noTestAssessment.items.some((i) => i.rule === 'TEST_EVIDENCE_NOT_OBSERVED'), 'honest no-test-evidence observation');
const dirtyItem = assessment.items.find((i) => i.rule === 'DIRTY_WORKTREE');
assert.equal(dirtyItem.color, 'RED');
assert.equal(dirtyItem.execution_authorized, false);
assert.ok(dirtyItem.evidence.length > 0);
assert.ok(dirtyItem.provenance.registry_generated_at);
assert.ok(dirtyItem.freshness.ttl_s > 0);
assert.equal(JSON.stringify(assessment).includes('sk-FAKE'), false);
assert.equal(assessment.policy.personal_traits, false);
assert.equal(assessment.policy.health_family_finance_excluded, true);
assert.equal(JSON.stringify(assessment.items).includes('personality'), false);
assert.equal(JSON.stringify(assessment.items).includes('diagnosis'), false);
assert.equal(JSON.stringify(registry), beforeRegistry, 'assessment did not mutate registry');

const briefing = assessmentBriefing(assessment);
assert.equal(briefing.available, true);
assert.ok(briefing.risks.length > 0);

refreshAssessment({ registry, initiative, tools, evidence: receipts });
let loaded = loadAssessment();
assert.ok(loaded.revision >= 1);
const accepted = applyAssessmentAction({ id: dirtyItem.id, action: 'accept', actor: 'collaborator' });
assert.equal(accepted.item.status, 'ACCEPTED');
const rejected = applyAssessmentAction({ id: assessment.items.find((i) => i.rule === 'GIT_STATE_UNREADABLE').id, action: 'reject' });
assert.equal(rejected.item.status, 'REJECTED');
const correctionTarget = assessment.items.find((i) => i.rule === 'NO_UPSTREAM')
  || assessment.items.find((i) => i.rule === 'BROKEN_BUILD_REFERENCE');
const corrected = applyAssessmentAction({ id: correctionTarget.id, action: 'correct', corrected_finding: 'Corrected by collaborator: this is intentional.', note: 'fixture correction' });
assert.equal(corrected.item.status, 'CORRECTED');
assert.match(corrected.item.finding, /Corrected by collaborator/);
const deleteTarget = assessment.items.find((i) => i.rule === 'TRACKED_CREDENTIAL_REFERENCE');
const deleted = applyAssessmentAction({ id: deleteTarget.id, action: 'delete' });
assert.equal(deleted.item.status, 'DELETED');
assert.equal(deleted.item.evidence.length, 0);

refreshAssessment({ registry, initiative, tools, evidence: receipts });
loaded = loadAssessment();
const acceptedAfter = loaded.items.find((i) => i.id === accepted.item.id);
assert.equal(acceptedAfter.status, 'ACCEPTED');
const correctedAfter = loaded.items.find((i) => i.id === corrected.item.id);
assert.equal(correctedAfter.status, 'CORRECTED');
assert.match(correctedAfter.finding, /Corrected by collaborator/);
const deletedAfter = loaded.items.find((i) => i.id === deleted.item.id);
assert.equal(deletedAfter.status, 'DELETED');
assert.equal(deletedAfter.evidence.length, 0);
assert.ok(loaded.corrections.length >= 4);

assert.throws(() => applyAssessmentAction({ id: dirtyItem.id, action: 'execute' }), /INVALID_ASSESSMENT_ACTION/);
const empty = buildAssessment({ registry: { projects: [], generated_at: new Date().toISOString() } });
assert.equal(empty.status, 'INSUFFICIENT_EVIDENCE');
const noRegistry = buildAssessment({});
assert.equal(noRegistry.status, 'NOT_READY');

console.log('assessment tests: PASS');
console.log(JSON.stringify({
  status: assessment.status,
  strengths: assessment.summary.strengths,
  risks: assessment.summary.risks,
  habits: assessment.summary.habits,
  recommendations: assessment.summary.recommendations,
  colors: assessment.summary.by_color,
  corrections: loaded.corrections.length,
  store: path.join(sandbox, 'state', 'collaborator-assessment.json'),
}, null, 2));
