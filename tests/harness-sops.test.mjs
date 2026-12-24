// STANDARD OPERATING PROCEDURES - parse, read, match, render, and the live
// projection proof. No daemon, no network; a temp home.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const TMP_HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-sops-home-'));
process.env.CIPHER_HOME = TMP_HOME;

const { parseSop, readSops, matchSops, renderSops, sopState, MAX_SOP_BYTES } = await import('../src/harness/sops.mjs');

function tmpDir() { return fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-sops-')); }

function write(dir, name, text) {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, name), text, 'utf8');
}

const FULL = [
  '---',
  'id: verify-before-commit',
  'title: Verify before you commit',
  'when:',
  '  task_class: [code, files]',
  '  tools: [git_commit]',
  '  keywords: [commit, ship]',
  '---',
  'Run the tests and read the gate log before you commit.',
].join('\n');

test('a procedure is parsed from its frontmatter, with the body kept whole', () => {
  const parsed = parseSop(FULL, 'verify.md');
  assert.equal(parsed.ok, true);
  assert.equal(parsed.sop.id, 'verify-before-commit');
  assert.equal(parsed.sop.title, 'Verify before you commit');
  assert.deepEqual(parsed.sop.when.task_class, ['code', 'files']);
  assert.deepEqual(parsed.sop.when.tools, ['git_commit']);
  assert.deepEqual(parsed.sop.when.keywords, ['commit', 'ship']);
  assert.equal(parsed.sop.body, 'Run the tests and read the gate log before you commit.');
});

test('an id and a title fall back to the file name, and a list form is accepted', () => {
  const parsed = parseSop('---\nwhen:\n  keywords:\n    - deploy\n    - release\n---\nShip only what was verified.', 'release.md');
  assert.equal(parsed.ok, true);
  assert.equal(parsed.sop.id, 'release');
  assert.equal(parsed.sop.title, 'release');
  assert.deepEqual(parsed.sop.when.keywords, ['deploy', 'release']);
});

test('a file that is not a procedure is skipped with its reason, never guessed', () => {
  assert.deepEqual(parseSop('just prose', 'x.md'), { ok: false, reason: 'NO_FRONTMATTER' });
  assert.deepEqual(parseSop('---\nid: x\n---\n   ', 'x.md'), { ok: false, reason: 'EMPTY_BODY' });
});

test('a folder is read whole: procedures in file order, everything else reported', () => {
  const dir = tmpDir();
  write(dir, 'b-release.md', '---\nid: b\nwhen:\n  keywords: [release]\n---\nRelease procedure.');
  write(dir, 'a-verify.md', FULL);
  write(dir, 'c-broken.md', 'no frontmatter here');
  write(dir, 'd-empty.md', '---\nid: d\n---\n');
  write(dir, 'e-huge.md', '---\nid: e\nwhen:\n  keywords: [x]\n---\n' + 'x'.repeat(MAX_SOP_BYTES + 10));
  write(dir, 'notes.txt', 'not a procedure');
  const read = readSops({ dir });
  assert.deepEqual(read.sops.map((s) => s.id), ['verify-before-commit', 'b'], 'a-verify.md is read before b-release.md');
  assert.deepEqual(read.skipped.map((s) => s.file + ':' + s.reason).sort(), ['c-broken.md:NO_FRONTMATTER', 'd-empty.md:EMPTY_BODY', 'e-huge.md:SOP_TOO_LARGE']);
  assert.deepEqual(readSops({ dir: path.join(dir, 'absent') }), { sops: [], skipped: [] });
});

test('a procedure loads by tool, keyword or task class, and never when it says nothing', () => {
  const sops = [
    { id: 'tool', title: 'tool', when: { task_class: [], tools: ['git_commit'], keywords: [] }, body: 'x' },
    { id: 'word', title: 'word', when: { task_class: [], tools: [], keywords: ['deploy'] }, body: 'x' },
    { id: 'class', title: 'class', when: { task_class: ['code'], tools: [], keywords: [] }, body: 'x' },
    { id: 'silent', title: 'silent', when: { task_class: [], tools: [], keywords: [] }, body: 'x' },
  ];
  assert.deepEqual(matchSops(sops, { taskClass: 'code', toolNames: [], message: 'please deploy it' }).map((s) => s.id), ['word', 'class']);
  assert.deepEqual(matchSops(sops, { taskClass: 'general', toolNames: ['git_commit'], message: '' }).map((s) => s.id), ['tool']);
  assert.deepEqual(matchSops(sops, { taskClass: 'general', toolNames: [], message: 'nothing relevant' }), []);
  assert.deepEqual(matchSops(sops, { taskClass: 'code', toolNames: ['git_commit'], message: 'deploy' }).map((s) => s.id), ['tool', 'word', 'class'], 'a tool match outranks a keyword, which outranks the class');
  assert.equal(matchSops(sops, { taskClass: 'code', toolNames: ['git_commit'], message: 'deploy', limit: 2 }).length, 2);
});

test('the rendered section is bounded and carries the titles and bodies', () => {
  assert.equal(renderSops([]), '');
  const text = renderSops([{ id: 'a', title: 'Alpha', body: 'do the thing' }]);
  assert.match(text, /### STANDARD OPERATING PROCEDURES/);
  assert.match(text, /never widen what you may execute/);
  assert.match(text, /- Alpha \(a\): do the thing/);
  const long = renderSops([{ id: 'b', title: 'Beta', body: 'y'.repeat(5000) }]);
  assert.ok(long.length < 2000, 'one body is capped');
  const many = renderSops(Array.from({ length: 9 }, (_, i) => ({ id: 's' + i, title: 'S' + i, body: 'z'.repeat(1400) })));
  assert.ok(many.length <= 4000 + 200, 'the whole section is capped');
});

test('the state a route shows carries identity and trigger, never the body', () => {
  const dir = tmpDir();
  write(dir, 'verify.md', FULL);
  const state = sopState({ dir });
  assert.equal(state.schema, 'cipher-sop-state/1');
  assert.equal(state.count, 1);
  assert.equal(state.sops[0].id, 'verify-before-commit');
  assert.deepEqual(state.sops[0].when.tools, ['git_commit']);
  assert.equal(state.sops[0].chars, 'Run the tests and read the gate log before you commit.'.length);
  assert.equal(JSON.stringify(state).includes('gate log'), false, 'the body is not in the projection');
});

test('the live projection carries a matching procedure into the prompt', async () => {
  write(path.join(TMP_HOME, 'sops'), 'verify.md', FULL);
  const { buildProjection } = await import('../src/resident.mjs');
  const { projection } = await buildProjection('commit the parser fix');
  const section = projection.sections['### STANDARD OPERATING PROCEDURES (binding for this task)'];
  assert.ok(section, 'a procedure whose tool is in the selection is loaded');
  assert.match(section, /Verify before you commit/);
  assert.match(projection.text, /read the gate log before you commit/, 'the procedure reaches the prompt text, not only the section map');
});
