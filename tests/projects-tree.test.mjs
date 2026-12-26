// SETTINGS -> PROJECTS: the bounded one-level tree route, its path containment,
// the Linux-style branch helpers, the box-line CSS and the settings hub mount.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const REPO = path.resolve(import.meta.dirname, '..');
const read = (p) => fs.readFileSync(path.join(REPO, p), 'utf8');

const { listProjectTree, getProjectTree } = await import('../src/discovery/commission.mjs?projects-tree-test');
const helpers = await import('../src/ui/desktop/projects-helpers.js');

function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-projects-tree-'));
  fs.mkdirSync(path.join(root, 'src', 'util'), { recursive: true });
  fs.mkdirSync(path.join(root, 'docs'));
  fs.mkdirSync(path.join(root, '.git'));
  fs.writeFileSync(path.join(root, 'README.md'), '# x');
  fs.writeFileSync(path.join(root, 'package.json'), '{}');
  fs.writeFileSync(path.join(root, 'src', 'index.js'), '');
  return root;
}

test('lists one level: directories first, then files, .git left out', () => {
  const root = fixture();
  try {
    const r = listProjectTree(root);
    assert.equal(r.ok, true);
    assert.equal(r.schema, 'cipher-project-tree/1');
    assert.equal(r.rel, '');
    assert.deepEqual(r.entries.map((e) => e.name), ['docs', 'src', 'package.json', 'README.md']);
    assert.deepEqual(r.entries.map((e) => e.kind), ['dir', 'dir', 'file', 'file']);
    assert.equal(r.total, 4);
    assert.equal(r.truncated, false);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('expands a subfolder by relative path, and only that one level', () => {
  const root = fixture();
  try {
    const r = listProjectTree(root, { relPath: 'src' });
    assert.equal(r.ok, true);
    assert.equal(r.rel, 'src');
    assert.deepEqual(r.entries.map((e) => e.name), ['util', 'index.js']);
    const deeper = listProjectTree(root, { relPath: 'src/util' });
    assert.equal(deeper.ok, true);
    assert.equal(deeper.rel, 'src/util');
    assert.deepEqual(deeper.entries, []);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('refuses escapes: .. segments, absolute paths outside, and files', () => {
  const root = fixture();
  try {
    for (const bad of ['..', '../..', 'src/../../outside', path.join(os.tmpdir(), 'elsewhere')]) {
      const r = listProjectTree(root, { relPath: bad });
      assert.equal(r.ok, false, bad);
      assert.equal(r.error, 'PATH_OUTSIDE_PROJECT', bad);
    }
    const file = listProjectTree(root, { relPath: 'README.md' });
    assert.equal(file.ok, false);
    assert.equal(file.error, 'NOT_A_DIRECTORY');
    const missing = listProjectTree(root, { relPath: 'nope' });
    assert.equal(missing.ok, false);
    assert.equal(missing.error, 'PATH_NOT_FOUND');
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('a junction that points outside the project is refused (real-path containment)', () => {
  const root = fixture();
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-projects-outside-'));
  const link = path.join(root, 'escape');
  try {
    fs.writeFileSync(path.join(outside, 'secret.txt'), 'x');
    fs.symlinkSync(outside, link, 'junction');
    const r = listProjectTree(root, { relPath: 'escape' });
    assert.equal(r.ok, false);
    assert.equal(r.error, 'PATH_OUTSIDE_PROJECT');
  } finally {
    try { fs.rmdirSync(link); } catch { /* not created */ }
    fs.rmSync(outside, { recursive: true, force: true });
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('caps a huge listing and says it truncated', () => {
  const root = fixture();
  try {
    const r = listProjectTree(root, { maxEntries: 2 });
    assert.equal(r.entries.length, 2);
    assert.equal(r.total, 4);
    assert.equal(r.truncated, true);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('getProjectTree is honest without a commissioned registry', async () => {
  const r = await getProjectTree('anything');
  assert.equal(r.ok, false);
  assert.equal(r.error, 'NOT_COMMISSIONED');
});

test('the daemon serves /api/projects/tree for the operator only', () => {
  const server = read('src/server.mjs');
  const block = server.slice(server.indexOf("'/api/projects/tree'"));
  const at = server.indexOf("'/api/projects/tree'");
  assert.ok(at > 0, 'tree route missing');
  const slice = server.slice(at, at + 320);
  assert.match(slice, /requireOperator\(req\)/);
  assert.match(slice, /commission\.getProjectTree\(q\.get\('q'\), \{ relPath: q\.get\('path'\) \|\| '' \}\)/);
});

test('branch helpers draw the Linux tree: tee, last, pipe and gap', () => {
  assert.equal(helpers.branchPrefix([], false), '\u251C\u2500\u2500 ');
  assert.equal(helpers.branchPrefix([], true), '\u2514\u2500\u2500 ');
  assert.equal(helpers.branchPrefix([true], true), '\u2502   \u2514\u2500\u2500 ');
  assert.equal(helpers.branchPrefix([false], false), '    \u251C\u2500\u2500 ');
  assert.equal(helpers.branchPrefix([true, false], true), '\u2502       \u2514\u2500\u2500 ');
  assert.equal(helpers.treeKey('cipher-platform', ''), 'cipher-platform::');
  assert.equal(helpers.treeKey('cipher-platform', 'src'), 'cipher-platform::src');
});

test('project rows read git state, language and dates honestly', () => {
  assert.equal(helpers.topLanguage({ languages: { by_language: { JavaScript: 10, CSS: 3 } } }), 'JavaScript');
  assert.equal(helpers.topLanguage({}), null);
  assert.deepEqual(helpers.gitCell({ git: { repo: false, availability: 'NOT_A_REPO' } }), { branch: '\u2014', dirty: false });
  assert.deepEqual(helpers.gitCell({ git: { repo: true, availability: 'AVAILABLE', branch: 'main', head: 'a'.repeat(40), dirty: true } }), { branch: 'main', dirty: true });
  assert.deepEqual(helpers.gitCell({ git: { repo: true, availability: 'AVAILABLE', head: 'abcdef1234567890', dirty: false } }), { branch: 'abcdef1', dirty: false });
  assert.equal(helpers.day('2026-12-24T10:00:00.000Z'), '2026-12-24');
  assert.equal(helpers.day(null), '\u2014');
  const rows = helpers.projectCardRows({
    path: 'E:\\pc-manager', status: 'DISCOVERED_UNASSIGNED', type: 'Node/JavaScript', techs: ['Node/JavaScript'],
    build_systems: ['npm'], git: { repo: true, availability: 'AVAILABLE', branch: 'feature/x', head: 'a'.repeat(40), dirty: true },
    last_commit_at: '2026-12-24T10:00:00.000Z', last_commit_subject: 'face: revert',
    languages: { by_language: { JavaScript: 20 } }, readme: 'README.md', agents: 'AGENTS.md', tests: ['t1', 't2'],
  });
  const map = Object.fromEntries(rows);
  assert.equal(map.PATH, 'E:\\pc-manager');
  assert.match(map.GIT, /feature\/x/);
  assert.match(map.GIT, /aaaaaaa/);
  assert.match(map.GIT, /DIRTY/);
  assert.match(map['LAST COMMIT'], /2026-12-24/);
  assert.match(map.LANGUAGES, /JavaScript 20/);
  assert.match(map.FILES, /README/);
  assert.match(map.FILES, /AGENTS/);
  assert.match(map.FILES, /tests 2/);
});

test('settings.html is a hub: left-nav sections, the PROJECTS tree and one visible panel', () => {
  const html = read('src/ui/desktop/settings.html');
  assert.match(html, /class="inner hub set-shell"/, 'the hub is the D1 set-shell layout (sidebar + content column)');
  assert.match(html, /class="set-nav"/);
  assert.match(html, /id="set-search"/);
  assert.match(html, /id="settings-projects"/);
  assert.match(html, /id="ptree-search"/);
  assert.match(html, /id="ptree"/);
  assert.match(html, /id="pcard"/);
  assert.match(html, /src="\/desktop\/settings-hub\.js"/);
  assert.match(html, /src="\/desktop\/projects\.js"/);
  // existing cards keep their ids inside hub sections
  for (const id of ['settings-models', 'settings-advisor', 'settings-subagents', 'settings-mcp', 'settings-sops', 'settings-hooks', 'settings-cloud']) {
    assert.match(html, new RegExp('id="' + id + '"'), id);
  }
  const nav = [...html.matchAll(/class="set-nav-item[^"]*" data-section="([a-z]+)"/g)].map((m) => m[1]);
  const panels = [...html.matchAll(/class="hub-section" data-section="([a-z]+)"/g)].map((m) => m[1]);
  assert.deepEqual(nav, panels, 'every nav item has its panel and in the same order');
  assert.deepEqual(nav, ['projects', 'models', 'advisor', 'subagents', 'mcp', 'sops', 'hooks', 'cloud']);
  assert.equal((html.match(/class="hub-section"/g) || []).length, 8);
  assert.match(read('src/ui/desktop/settings-hub.js'), /SECTIONS = \['projects', 'models', 'advisor', 'subagents', 'mcp', 'sops', 'hooks', 'cloud'\]/);
});

test('the Parrot box lines are in the restored palette: card leads, transcript frame, speaker colours', () => {
  const css = read('src/ui/desktop/design-instrument.css');
  // card box lead drawn in the card edge colour (--edge mapped to existing tokens only)
  assert.match(css, /\.edge-violet\{--edge:var\(--violet\)\} \.edge-cyan\{--edge:var\(--cyan\)\} \.edge-copper\{--edge:var\(--copper\)\}/);
  assert.match(css, /\.card h2::before\{content:"\\250C\\2500\["/);
  assert.match(css, /\.card h2 span::after\{content:"\] /);
  assert.match(css, /\.card::after\{content:"\\2514\\2500"/);
  // speaker rule: op green name + pink words; model blue name + violet words
  // (the sidebar-bar violet), model rail blue; markdown inherits
  assert.match(css, /\.tl \.who\{color:var\(--ok\);white-space:pre\}/);
  assert.match(css, /\.tl\.model \.who\{color:var\(--cyan\)\}/);
  assert.match(css, /\.tl\.op \.say\{color:var\(--pink\)\}/);
  assert.match(css, /\.tl\.model \.say\{color:var\(--violet\)\}/);
  // transcript block: rail on the glyph column, closed foot, lead/body columns
  assert.match(css, /\.tl::before\{content:"";position:absolute;left:calc\(12px \+ \.5ch - 1px\);top:9px;bottom:6px;width:2px/);
  assert.match(css, /\.tl\.op::before\{background:var\(--pink\);opacity:\.85\}/);
  assert.match(css, /\.tl\.model::before\{background:var\(--cyan\);opacity:\.85\}/);
  assert.match(css, /\.tl::after\{content:"\\2514\\2500";position:absolute;left:12px;bottom:0/);
  assert.match(css, /\.tl \.say\{display:flex;align-items:flex-start\}/);
  assert.match(css, /\.tl \.say-lead\{flex:none;white-space:pre/);
  assert.match(css, /\.tl \.say-body\{flex:1 1 auto;min-width:0;white-space:pre-wrap/);
  // markdown children keep the speaker colour
  assert.match(css, /\.tl \.say \.md-h\{color:inherit\}/);
  assert.match(css, /\.tl \.say \.md-strong\{color:inherit\}/);
  // settings hub + projects tree styles exist
  assert.match(css, /\.app \.inner\.hub\{display:grid;grid-template-columns:220px minmax\(0,1fr\)/);
  assert.match(css, /\.ptree\{font-family:var\(--mono\)/);
  assert.match(css, /\.pt-row\.pt-project\{display:grid;grid-template-columns:minmax\(0,1fr\) 132px 104px 78px/);
});

test('app.js builds the say line as lead + body so long messages hang inside the box', () => {
  const app = read('src/ui/desktop/app.js');
  assert.match(app, /function sayLine\(body\) \{/);
  assert.match(app, /say\.appendChild\(el\('span', 'say-lead', '\\u2514\\u2500\\u2500\\u257C \$ '\)\);/);
  assert.match(app, /function sayText\(text\) \{/);
  assert.match(app, /op\.appendChild\(sayText\(message\)\);/);
  assert.match(app, /body = el\('span', 'say-body md-body'\);/);
  assert.match(app, /liveBody = el\('span', 'say-body', ''\);/);
  assert.match(app, /if \(liveBody\) liveBody\.textContent = liveText;/);
  assert.doesNotMatch(app, /el\('div', 'say',/);
});
