// Phase 4 containment - ONE path policy for every surface that touches a path.
//
// MEASURED 2026-12-05, read from source before this contract existed:
//   vision inspect_image      - no containment at all; any image on the machine
//   documents read / create   - a private allowedRoots plus a startsWith prefix test
//   adb screenshot/pull/push  - any absolute local path, and a system-TEMP default
//   godot run/export/presets  - any project root; only the OUTPUT was contained
//   plugins resolveWorkspace  - a second private prefix test, no symlink check
//   server serveStatic        - a bare prefix test (live; the weakness is not
//                               reachable because the URL parser strips dot
//                               segments and backslashes before the call)
//
// The contract runs against a SCRATCH MACHINE: a temporary CIPHER_HOME, a
// temporary mission root, a temporary project registry and a temporary
// "outside" directory. It never touches the operator's live CipherHome, his
// registry, his documents or his real HTTP credential. The vision CLI is
// pointed at a path that does not exist, so no vision process is spawned and
// no model is loaded while the contract runs.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..');
const modUrl = (rel) => pathToFileURL(path.join(REPO, ...rel.split('/'))).href;
const load = (rel) => import(modUrl(rel));
const policy = () => load('src/containment.mjs');
const source = (rel) => fs.readFileSync(path.join(REPO, ...rel.split('/')), 'utf8');

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-containment-'));
const HOME = path.join(ROOT, 'home');
const MISSIONS = path.join(ROOT, 'missions');
const PROJECT = path.join(ROOT, 'registered-project');
const OUTSIDE = path.join(ROOT, 'outside');
const DOCS = path.join(HOME, 'documents');
const SCRATCH = path.join(HOME, 'scratchpad');
const CAPTURES = path.join(HOME, 'captures');
const EXCLUDED = 'C:\\Users\\Grey_\\OneDrive\\Documents\\MiniMax\\Cipher program weights';

process.env.CIPHER_HOME = HOME;
process.env.CIPHER_MISSION_ROOT = MISSIONS;
process.env.COVERT_VISION_EXE = path.join(ROOT, 'no-such-vision-cli.exe');
delete process.env.CIPHER_DOC_ROOTS;
delete process.env.CIPHER_PRODUCTION;
delete process.env.CIPHER_ACTOR_WORKER;

for (const dir of [HOME, MISSIONS, PROJECT, OUTSIDE, DOCS, SCRATCH, path.join(HOME, 'research'), path.join(HOME, 'inbox'), path.join(HOME, 'state')]) {
  fs.mkdirSync(dir, { recursive: true });
}
const REGISTRY = path.join(HOME, 'state', 'projects.json');
const writeRegistry = (projects) => fs.writeFileSync(REGISTRY, JSON.stringify({ projects }), 'utf8');
writeRegistry([{ path: PROJECT, name: 'registered-project' }]);
fs.writeFileSync(path.join(DOCS, 'note.txt'), 'inside the documents area', 'utf8');
fs.writeFileSync(path.join(SCRATCH, 'shot.png'), 'not really a png', 'utf8');
const PRESETS = '[preset.0]\nname="Linux"\nplatform="Linux"\nexport_path="builds/linux.x86_64"\n';
fs.writeFileSync(path.join(PROJECT, 'export_presets.cfg'), PRESETS, 'utf8');
fs.writeFileSync(path.join(OUTSIDE, 'export_presets.cfg'), PRESETS.replace('Linux', 'Stolen'), 'utf8');
fs.writeFileSync(path.join(OUTSIDE, 'secret.txt'), 'outside every authorised root', 'utf8');

// A junction inside an authorised root that points outside it. Windows
// junctions need no privilege, so this is a real escape shape, not a fixture.
function junction() {
  const link = path.join(PROJECT, 'escape');
  if (!fs.existsSync(link)) fs.symlinkSync(OUTSIDE, link, 'junction');
  return link;
}

const codeIs = (expected) => (error) => {
  assert.ok(error && typeof error === 'object', 'a refusal must be an Error object, not a string');
  assert.equal(error.code, expected, 'refusal code');
  return true;
};

// ------------------------------------------------------------------ policy
test('a path outside every authorised root is refused with PATH_ESCAPE', async () => {
  const { resolveInScope, SCOPES } = await policy();
  assert.throws(() => resolveInScope(SCOPES.WORKSTATION, path.join(OUTSIDE, 'secret.txt')), codeIs('PATH_ESCAPE'));
});

test('a sibling directory whose name merely extends an authorised root is refused', async () => {
  const { resolveInScope, SCOPES } = await policy();
  assert.throws(() => resolveInScope(SCOPES.CIPHER, HOME + '-evil' + path.sep + 'x.png'), codeIs('PATH_ESCAPE'));
  assert.throws(() => resolveInScope(SCOPES.PROJECTS, PROJECT + '-evil'), codeIs('PATH_ESCAPE'));
});

test('a relative target resolves against the first root of the scope, never the process working directory', async () => {
  const { resolveInScope, SCOPES } = await policy();
  assert.equal(resolveInScope(SCOPES.CIPHER, 'documents/note.txt'), path.join(HOME, 'documents', 'note.txt'));
});

test('a junction inside an authorised root cannot be used to leave it', async () => {
  const { resolveInScope, SCOPES } = await policy();
  const link = junction();
  assert.throws(() => resolveInScope(SCOPES.CIPHER_AND_PROJECTS, path.join(link, 'secret.txt')), codeIs('PATH_ESCAPE_SYMLINK'));
});

test('the operator HTTP credential is unreachable through the shared policy', async () => {
  const { resolveInScope, SCOPES } = await policy();
  assert.throws(
    () => resolveInScope(SCOPES.WORKSTATION, path.join(HOME, 'state', 'http-auth', 'operator.token')),
    codeIs('PROTECTED_AUTH_STATE'),
  );
});

test('a root list supplied by the caller cannot widen a scope', async () => {
  const { resolveInScope, SCOPES } = await policy();
  assert.throws(
    () => resolveInScope(SCOPES.CIPHER, path.join(OUTSIDE, 'secret.txt'), { roots: [OUTSIDE], base: OUTSIDE, root: OUTSIDE }),
    codeIs('PATH_ESCAPE'),
  );
});

test('the operator project registry is the only source of project roots', async () => {
  const { projectRoots, resolveInScope, SCOPES } = await policy();
  assert.deepEqual(projectRoots(), [path.resolve(PROJECT)]);
  assert.equal(resolveInScope(SCOPES.PROJECTS, path.join(PROJECT, 'export_presets.cfg')), path.join(PROJECT, 'export_presets.cfg'));
  assert.throws(() => resolveInScope(SCOPES.PROJECTS, path.join(OUTSIDE, 'secret.txt')), codeIs('PATH_ESCAPE'));
});

test('the operator exclusion is refused even when the registry names it', async () => {
  const { projectRoots, resolveInScope, SCOPES } = await policy();
  writeRegistry([{ path: PROJECT }, { path: EXCLUDED }]);
  try {
    assert.ok(
      !projectRoots().some((r) => r.toLowerCase().includes('cipher program weights')),
      'the exclusion must never become an authorised root',
    );
    assert.throws(
      () => resolveInScope(SCOPES.WORKSTATION, path.join(EXCLUDED, 'weights.bin')),
      codeIs('PATH_EXCLUDED_BY_OPERATOR'),
    );
  } finally {
    writeRegistry([{ path: PROJECT, name: 'registered-project' }]);
  }
});

test('every refusal the policy can raise is a typed code from one vocabulary', async () => {
  const { REFUSAL_CODES } = await policy();
  for (const code of ['PATH_REQUIRED', 'ROOTS_REQUIRED', 'PATH_ESCAPE', 'PATH_ESCAPE_SYMLINK', 'PROTECTED_AUTH_STATE', 'PATH_EXCLUDED_BY_OPERATOR']) {
    assert.ok(REFUSAL_CODES.has(code), code + ' must be part of the shared refusal vocabulary');
  }
});

// ------------------------------------------------------------------ vision
test('inspect_image refuses an outside path before the vision organ is consulted', async () => {
  const vision = await load('src/capabilities/vision.mjs');
  const r = await vision.inspect_image({ path: path.join(OUTSIDE, 'secret.txt'), question: 'what is this' });
  assert.equal(r.ok, false);
  assert.equal(r.error, 'PATH_ESCAPE');
});

test('inspect_image still accepts an image inside Cipher own scratchpad', async () => {
  const vision = await load('src/capabilities/vision.mjs');
  const r = await vision.inspect_image({ path: path.join(SCRATCH, 'shot.png'), question: 'what is this' });
  assert.notEqual(r.error, 'PATH_ESCAPE', 'containment must not refuse Cipher own scratchpad');
});

// --------------------------------------------------------------- documents
test('documents read refuses a path outside the document areas with PATH_ESCAPE', async () => {
  const documents = await load('src/workstation/caps/documents.mjs');
  const r = await documents.read({ path: path.join(OUTSIDE, 'secret.txt') });
  assert.equal(r.ok, false);
  assert.equal(r.error, 'PATH_ESCAPE');
});

test('documents read still resolves a home-relative path inside the documents area', async () => {
  const documents = await load('src/workstation/caps/documents.mjs');
  const r = await documents.read({ path: 'documents/note.txt' });
  assert.equal(r.ok, true);
  assert.equal(r.text, 'inside the documents area');
});

test('documents create refuses a subdir that escapes the documents directory', async () => {
  const documents = await load('src/workstation/caps/documents.mjs');
  const escape = path.join(HOME, 'evil');
  fs.rmSync(escape, { recursive: true, force: true });
  await assert.rejects(
    () => documents.create({ name: 'x.txt', content: 'no', subdir: '..' + path.sep + 'evil' }),
    codeIs('PATH_ESCAPE'),
  );
  assert.equal(fs.existsSync(escape), false, 'a refused create must not leave a directory behind');
});

test('documents create refuses a sibling directory whose name merely extends the documents directory', async () => {
  const documents = await load('src/workstation/caps/documents.mjs');
  const evil = DOCS + '-evil';
  fs.rmSync(evil, { recursive: true, force: true });
  await assert.rejects(
    () => documents.create({ name: 'x.txt', content: 'no', subdir: '..' + path.sep + 'documents-evil' }),
    codeIs('PATH_ESCAPE'),
  );
  assert.equal(fs.existsSync(evil), false, 'the prefix test used to write here');
});

test('documents create still writes inside the documents directory', async () => {
  const documents = await load('src/workstation/caps/documents.mjs');
  const r = await documents.create({ name: 'ok.txt', content: 'yes' });
  assert.equal(r.ok, true);
  assert.equal(path.dirname(r.path), DOCS);
});

test('documents read still honours the operator CIPHER_DOC_ROOTS environment', async () => {
  const documents = await load('src/workstation/caps/documents.mjs');
  process.env.CIPHER_DOC_ROOTS = OUTSIDE;
  try {
    const r = await documents.read({ path: path.join(OUTSIDE, 'secret.txt') });
    assert.equal(r.ok, true, 'the operator environment is not a model-supplied root');
  } finally {
    delete process.env.CIPHER_DOC_ROOTS;
  }
});

// --------------------------------------------------------------------- adb
test('adb refuses a local path outside the authorised roots', async () => {
  const adb = await load('src/capabilities/adb.mjs');
  assert.throws(() => adb.resolveLocalPath(path.join(OUTSIDE, 'x.png')), codeIs('PATH_ESCAPE'));
});

test('the default adb screenshot target is inside Cipher own captures folder', async () => {
  const adb = await load('src/capabilities/adb.mjs');
  const target = adb.resolveLocalPath(null);
  assert.equal(path.dirname(target), CAPTURES, 'the default must live in the captures folder, not the scratchpad or the system temp directory');
});

test('adb screenshot refuses an outside local path without writing anything', async () => {
  const adb = await load('src/capabilities/adb.mjs');
  const target = path.join(OUTSIDE, 'shot.png');
  const r = await adb.screenshot({ local: target });
  assert.equal(r.ok, false);
  assert.equal(r.error, 'PATH_ESCAPE');
  assert.equal(fs.existsSync(target), false);
});

test('adb pull and push refuse an outside local path', async () => {
  const adb = await load('src/capabilities/adb.mjs');
  const pulled = await adb.pull({ remote: '/sdcard/x', local: path.join(OUTSIDE, 'pulled.bin') });
  assert.equal(pulled.ok, false);
  assert.equal(pulled.error, 'PATH_ESCAPE');
  const pushed = await adb.push({ local: path.join(OUTSIDE, 'secret.txt'), remote: '/sdcard/x' });
  assert.equal(pushed.ok, false);
  assert.equal(pushed.error, 'PATH_ESCAPE');
});

// ------------------------------------------------------------------- godot
test('godot refuses a project root outside the authorised scope before it checks existence', async () => {
  const godot = await load('src/workstation/caps/godot.mjs');
  const missing = path.join(OUTSIDE, 'no-such-project');
  const run = await godot.run({ project: missing });
  assert.equal(run.ok, false);
  assert.equal(run.error, 'PATH_ESCAPE');
  const exported = await godot.exportBuild({ project: missing, preset: 'Linux' });
  assert.equal(exported.ok, false);
  assert.equal(exported.error, 'PATH_ESCAPE');
});

test('godot listPresets refuses to read an outside project presets file', async () => {
  const godot = await load('src/workstation/caps/godot.mjs');
  assert.throws(() => godot.listPresets(OUTSIDE), codeIs('PATH_ESCAPE'));
});

test('godot listPresets still reads an authorised project presets file', async () => {
  const godot = await load('src/workstation/caps/godot.mjs');
  const presets = godot.listPresets(PROJECT);
  assert.equal(presets.length, 1);
  assert.equal(presets[0].name, 'Linux');
});

test('an export output that leaves the project is refused by the shared policy', async () => {
  const { resolveWithinRoot } = await policy();
  assert.throws(() => resolveWithinRoot(PROJECT, path.join('..', 'escape.apk')), codeIs('PATH_ESCAPE'));
  assert.equal(resolveWithinRoot(PROJECT, path.join('builds', 'linux.x86_64')), path.join(PROJECT, 'builds', 'linux.x86_64'));
});

// ----------------------------------------------------------------- plugins
test('a plugin workspace outside the roots is refused with a typed code', async () => {
  const { PluginManager } = await load('src/plugins/manager.mjs');
  const manager = new PluginManager({ workspaceRoots: [PROJECT] });
  assert.throws(() => manager.resolveWorkspace(OUTSIDE), codeIs('PATH_ESCAPE'));
});

test('a junction inside an authorised root cannot widen a plugin workspace', async () => {
  const { PluginManager } = await load('src/plugins/manager.mjs');
  const manager = new PluginManager({ workspaceRoots: [PROJECT] });
  const link = junction();
  assert.throws(() => manager.resolveWorkspace(path.join(link, 'x')), codeIs('PATH_ESCAPE_SYMLINK'));
});

test('an authorised plugin workspace still resolves', async () => {
  const { PluginManager } = await load('src/plugins/manager.mjs');
  const manager = new PluginManager({ workspaceRoots: [PROJECT] });
  assert.equal(manager.resolveWorkspace(PROJECT), path.resolve(PROJECT));
});

// ------------------------------------------------------------- static serve
test('the static UI scope refuses a path outside the UI directory', async () => {
  const { resolveInScope, SCOPES } = await policy();
  assert.throws(() => resolveInScope(SCOPES.STATIC_UI, path.join('..', 'ui-evil', 'x.html')), codeIs('PATH_ESCAPE'));
  assert.equal(
    resolveInScope(SCOPES.STATIC_UI, path.join('desktop', 'index.html')),
    path.join(REPO, 'src', 'ui', 'desktop', 'index.html'),
  );
});

// ------------------------------------------------------------ drift guards
test('every path-touching surface decides containment through the shared policy', () => {
  const surfaces = [
    'src/capabilities/vision.mjs',
    'src/capabilities/adb.mjs',
    'src/workstation/caps/documents.mjs',
    'src/workstation/caps/godot.mjs',
    'src/plugins/manager.mjs',
    'src/server.mjs',
  ];
  for (const rel of surfaces) {
    assert.ok(source(rel).includes('containment.mjs'), rel + ' must import the shared path policy');
  }
});

test('the retired private containment decisions are gone', () => {
  const retired = {
    'src/workstation/caps/documents.mjs': ['function allowedRoots(', 'function isInside(', 'OUTSIDE_ALLOWED_ROOTS', 'subdir escapes documents dir'],
    'src/plugins/manager.mjs': ['resolved.startsWith(root + path.sep)'],
    'src/workstation/caps/godot.mjs': ['outPath.startsWith(root + path.sep)'],
    'src/server.mjs': ['full.startsWith(UI)'],
    'src/capabilities/adb.mjs': ['process.env.TEMP || os.tmpdir()'],
  };
  for (const rel of Object.keys(retired)) {
    const text = source(rel);
    for (const needle of retired[rel]) {
      assert.ok(!text.includes(needle), rel + ' still contains a retired containment decision: ' + needle);
    }
  }
});
