// THE SKILL MOUNT - list, search, read and the review gate.
//
// A skill is listed the moment it is found; its body reaches a model only
// when the operator has reviewed those exact bytes.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-skill-mount-'));
process.env.CIPHER_HOME = HOME;
const mount = await import('../src/skills/mount.mjs');

const ROOT = path.join(HOME, 'skills');
const write = (dir, name, description, body) => {
  fs.mkdirSync(path.join(ROOT, dir), { recursive: true });
  fs.writeFileSync(path.join(ROOT, dir, 'SKILL.md'), ['---', 'name: ' + name, 'description: ' + description, '---', '', body].join('\n'), 'utf8');
};
fs.mkdirSync(ROOT, { recursive: true });
fs.writeFileSync(path.join(HOME, 'skills.json'), JSON.stringify({ roots: [{ id: 'test', label: 'Test root', path: ROOT }] }), 'utf8');

write('alpha', 'alpha-skill', 'Does alpha things for the operator', 'ALPHA BODY');
write('beta', 'beta-skill', 'Does beta things', 'BETA BODY');

test.after(() => { try { fs.rmSync(HOME, { recursive: true, force: true }); } catch { /* temp */ } });

test('the mount lists every skill and marks it unreviewed', () => {
  const all = mount.listMountedSkills();
  assert.equal(all.length, 2);
  assert.deepEqual(all.map((s) => s.name), ['alpha-skill', 'beta-skill']);
  assert.equal(all[0].usable, false);
  assert.equal(all[0].reason, 'SKILL_NOT_REVIEWED');
  assert.equal(all[0].root, 'test');
});

test('search offers reviewed skills only, and a review makes one usable', () => {
  const before = mount.searchSkills({ query: 'alpha' });
  assert.equal(before.count, 0, 'an unreviewed skill is never offered');
  const reviewed = mount.reviewMountedSkill({ name: 'alpha-skill', by: 'operator' });
  assert.equal(reviewed.ok, true);
  assert.equal(reviewed.reviewed, 1);
  const after = mount.searchSkills({ query: 'alpha' });
  assert.equal(after.count, 1);
  assert.equal(after.skills[0].name, 'alpha-skill');
});

test('read returns the body of a reviewed skill and refuses an unreviewed one', () => {
  const ok = mount.readMountedSkill({ name: 'alpha-skill' });
  assert.equal(ok.ok, true);
  assert.match(ok.body, /ALPHA BODY/);
  assert.equal(ok.reviewed_by, 'operator');
  const refused = mount.readMountedSkill({ name: 'beta-skill' });
  assert.equal(refused.ok, false);
  assert.equal(refused.error, 'SKILL_NOT_REVIEWED');
});

test('a skill that changed after its review is not readable', () => {
  write('alpha', 'alpha-skill', 'Does alpha things for the operator', 'ALPHA BODY CHANGED');
  const refused = mount.readMountedSkill({ name: 'alpha-skill' });
  assert.equal(refused.ok, false);
  assert.equal(refused.error, 'SKILL_CHANGED_SINCE_REVIEW');
});

test('a whole root can be reviewed in one action', () => {
  const result = mount.reviewMountedSkill({ root: 'test', by: 'operator', note: 'root review' });
  assert.equal(result.ok, true);
  assert.equal(result.reviewed, 2);
  assert.equal(mount.readMountedSkill({ name: 'beta-skill' }).ok, true);
});
