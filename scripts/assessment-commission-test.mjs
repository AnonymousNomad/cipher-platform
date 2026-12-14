import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-assess-commission-'));
process.env.CIPHER_HOME = sandbox;
fs.mkdirSync(path.join(sandbox, 'state'), { recursive: true });

const project = (name, git) => ({
  project_id: name,
  name,
  path: `C:\\Public\\${name}`,
  type: 'Node/JavaScript',
  provenance: { observed_at: new Date().toISOString() },
  readme: { excerpt: '# fixture' },
  git: { repo: true, availability: 'AVAILABLE', branch: 'main', remote: `https://example.invalid/${name}.git`, upstream: 'origin/main', dirty: false, tracked_changes: 0, untracked: 0, ahead: 0, behind: 0, secret_files: [] },
  build_systems: ['npm'],
  broken_build_refs: [],
  ...git,
});
const registry = {
  schema: 'cipher-project-registry/1',
  generated_at: new Date().toISOString(),
  roots: ['C:\\Public'],
  projects: [
    project('clean', {}),
    project('dirty', { git: { ...project('x', {}).git, dirty: true, tracked_changes: 1 } }),
  ],
  relationships: [],
};
fs.writeFileSync(path.join(sandbox, 'state', 'projects.json'), JSON.stringify(registry), 'utf8');
fs.writeFileSync(path.join(sandbox, 'state', 'initiative.json'), JSON.stringify({
  schema: 'cipher-initiative/1',
  generated_at: new Date().toISOString(),
  summary: { total: 1, by_priority: { HIGH: 1, MEDIUM: 0, LOW: 0 } },
  suggestions: [{
    rule: 'DIRTY_WORKTREE', title: 'Protect dirty work', priority: 'HIGH',
    finding: 'dirty has uncommitted work', why_it_matters: 'risk', proposed_action: 'review',
    expected_benefit: 'safety', risks: 'none', confidence: 1, authority_required: 'OPERATOR_APPROVAL',
    rollback: 'none', evidence: [{ source: 'git status', detail: '1 tracked' }],
    affected_projects: [{ name: 'dirty', path: 'C:\\Public\\dirty' }],
  }],
}), 'utf8');

const commission = await import('../src/discovery/commission.mjs');
const assessment = commission.refreshAssessmentFromRegistry();
assert.ok(assessment);
assert.equal(assessment.status, 'COMPLETE');
assert.ok(assessment.summary.risks >= 1);
assert.ok(assessment.summary.recommendations >= 1);
const briefing = commission.getBriefing();
assert.equal(briefing.assessment.available, true);
assert.ok(briefing.assessment.risks.length >= 1);
assert.equal(JSON.stringify(briefing).includes('sk-FAKE'), false);
console.log('assessment/commission integration: PASS');
console.log(JSON.stringify({ status: assessment.status, summary: assessment.summary, briefing_available: briefing.assessment.available }, null, 2));
