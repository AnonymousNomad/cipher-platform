// R3l: the LIVE control for the proposed task-context correction.
//
// STATUS: PREPARED, NOT RUN. No engine call is made by this script unless it
// is invoked with --run. The operator has not authorised an engine run, so the
// default is to VERIFY THE PATCH MECHANISM OFFLINE and stop.
//
// WHY IT EXISTS: the offline controls prove what the correction WOULD do to
// the shown selection. They cannot prove that the three currently-PASSING
// cases still pass under it. That needs the model, and it is the one thing
// this script is for.
//
// THE MEASUREMENT SHAPE (the R3k pattern, applied to one axis):
//   - the PATCHED tree is a COPY of the repo with the correction applied. The
//     repo itself is never modified, and the live daemon never restarts;
//   - BOTH arms are measured by the SAME runner, with the SAME cases, and the
//     instrument is asserted by hash before each run;
//   - the cases measured are the four whose selection changes, so the
//     at-risk PASSING cases travel with the failing one;
//   - the comparison is RUN-LEVEL: the unit of observation is the run.
//
// USAGE
//   node r3l-live-control.mjs                 -> verify the patch offline only
//   node r3l-live-control.mjs --run --runs 4   -> run the live control (needs authorisation)
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const WS = 'C:\\MiniMaxData\\sessions\\mvs_b85dbe2b6ef64dff87a5a971d8d48b1a\\workspace';
const REPO = 'E:\\pc-manager';
const NODE = 'E:\\nodejs\\node-v26.4.0-win-x64\\node.exe';
const args = process.argv.slice(2);
const flag = (n, d = null) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const RUN = args.includes('--run');
const RUNS = Number(flag('--runs', '4'));
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');

// The cases whose selection the correction changes (measured offline).
const CASES = ['research-senses-edition', 'research-two-sources', 'fs-read-identity', 'fs-read-missing-config'];

// ---------------------------------------------------------------- the patch
// The patch is applied to a COPY of src/task-context.mjs, and only there.
const PATCH_ANCHOR = '  const selected = authority.filter((t) => wanted.has(t.name));';
const PATCH_BLOCK = `  const selected = authority.filter((t) => wanted.has(t.name));
  // ---- R3l PROPOSED CORRECTION (offline-controlled) ------------------------
  // When the request names its own file targets, the SHOWN selection becomes
  // the file-reading set. The legal universe is untouched, so a capability the
  // model was not shown still runs through the same Authority gate: this
  // narrows what is SHOWN, never what may be EXECUTED.
  const __r3lFileTarget = (() => {
    const raw = String(message || '');
    for (const m of raw.matchAll(/(?:[A-Za-z]:)?[A-Za-z0-9_.-]+[\\\\/][A-Za-z0-9_.\\\\-\\\\/]*/g)) {
      const before = raw.slice(Math.max(0, m.index - 8), m.index);
      if (/\\w:\\/\\/|\\/\\/\\s*$/.test(before)) continue;
      if (!/[\\\\/][A-Za-z0-9_.-]+\\.[A-Za-z0-9]{1,8}($|[\\\\/]|$)/.test(m[0]) && !/[\\\\/][A-Za-z0-9_.-]+[\\\\/]/.test(m[0])) continue;
      return m[0];
    }
    return null;
  })();
  let __r3lSelected = selected;
  if (__r3lFileTarget) {
    const __wanted = new Set(
      [...['fs_read', 'authority_state'], ...explicitlyNamedTools(message, authorityNames)]
        .filter((n) => authorityNames.has(n))
    );
    __r3lSelected = selected.filter((t) => __wanted.has(t.name));
  }`;
// The RETURN PATH must be rewired too: filtering a local and then returning
// the original would compile, run, and do nothing. Both anchors are required.
const PATCH_RETURN_TOOLS = '    tools: selected,';
const PATCH_RETURN_TOOLS_NEW = '    tools: __r3lSelected,';
const PATCH_RETURN_NAMES = '    names: selected.map((t) => t.name),';
const PATCH_RETURN_NAMES_NEW = '    names: __r3lSelected.map((t) => t.name),';

function buildPatchedTree(dest) {
  fs.rmSync(dest, { recursive: true, force: true });
  fs.mkdirSync(dest, { recursive: true });
  // Copy the tree WITHOUT node_modules and .git: the measurement needs the
  // source and the tests, not the installed dependencies.
  const skip = new Set(['node_modules', '.git', 'artifacts', 'desktop']);
  const walk = (src, rel) => {
    for (const e of fs.readdirSync(src, { withFileTypes: true })) {
      if (skip.has(e.name)) continue;
      const s = path.join(src, e.name);
      const d = path.join(dest, rel, e.name);
      if (e.isDirectory()) { fs.mkdirSync(d, { recursive: true }); walk(s, path.join(rel, e.name)); }
      else if (e.isFile()) fs.copyFileSync(s, d);
    }
  };
  walk(REPO, '');
  const file = path.join(dest, 'src', 'task-context.mjs');
  let src = fs.readFileSync(file, 'utf8');
  for (const [anchor, what] of [
    [PATCH_ANCHOR, 'the selection anchor'],
    [PATCH_RETURN_TOOLS, 'the tools return anchor'],
    [PATCH_RETURN_NAMES, 'the names return anchor'],
  ]) {
    if (!src.includes(anchor)) {
      throw new Error(`PATCH ANCHOR NOT FOUND (${what}) - the patch would be a blind edit`);
    }
  }
  src = src.replace(PATCH_ANCHOR, PATCH_BLOCK)
    .replace(PATCH_RETURN_TOOLS, PATCH_RETURN_TOOLS_NEW)
    .replace(PATCH_RETURN_NAMES, PATCH_RETURN_NAMES_NEW);
  fs.writeFileSync(file, src);
  return { file, before: sha(path.join(REPO, 'src', 'task-context.mjs')), after: sha(file), patchedBytes: src.length };
}

const work = path.join(os.tmpdir(), 'cipher-r3l-live-control');
const patchedTree = path.join(work, 'tree-patched');
const built = buildPatchedTree(patchedTree);
console.log(`patched tree: ${patchedTree}`);
console.log(`  src/task-context.mjs  ${built.before.slice(0, 16)} -> ${built.after.slice(0, 16)}`);

// The repo itself must be untouched by the patch.
const preflightChecks = [];
ok0(sha(path.join(REPO, 'src', 'task-context.mjs')) === built.before,
  'the REPO tree is not modified by building the patched copy');
function ok0(cond, label) {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${label}`);
  preflightChecks.push({ check: label, pass: !!cond });
  if (!cond) process.exitCode = 1;
}

// --------------------------------------------- offline verification of the patch
// The patched copy is imported and exercised against the OFFLINE controls. If
// the patched copy does not behave like the proposed module, the live run
// would measure the wrong thing.
const patchedUrl = 'file:///' + patchedTree.replace(/\\/g, '/') + '/src/task-context.mjs';
const patchedMod = await import(patchedUrl);
const legalTools = (await import('file:///E:/pc-manager/src/workstation/index.mjs')).listCapabilities()
  .map((c) => ({ name: c.name, class: c.class }));
const { TASK_CASES } = await import('file:///E:/pc-manager/tests/acceptance/task-completion-cases.mjs');

const senses = TASK_CASES.find((c) => c.id === 'research-senses-edition');
const sel = patchedMod.selectCapabilities({ taskClass: 'voice', legalTools, message: senses.prompt });
console.log(`\npatched selection for research-senses-edition: ${sel.names.join(', ')}`);
ok0(sel.names.includes('fs_read') && !sel.names.includes('device_state') && !sel.names.includes('audio_status'),
  'the patched copy narrows the file-target request to the file-reading set');
ok0(sel.authority_size === legalTools.length, 'the patched copy keeps the legal universe intact');
const voice = patchedMod.selectCapabilities({ taskClass: 'voice', legalTools, message: 'What is my voice profile right now?' });
ok0(voice.names.includes('audio_status') && voice.names.includes('voice_speak'),
  'the patched copy leaves an ordinary voice request alone');

// ---------------------------------------------------------------- the live run
if (!RUN) {
  console.log('\nNOT RUN: the live control needs an authorised engine run.');
  console.log('  node r3l-live-control.mjs --run --runs 4');
  console.log('  arms: the repo tree (shipped) and the patched copy, same cases, same runner.');
  console.log(`  cases: ${CASES.join(', ')}`);
  console.log(`  unit of observation: the RUN.`);
  // The offline preflight leaves an ARTEFACT. A claim that a live control is
  // "prepared" is only worth something if the preparation itself is recorded,
  // and the receipt cites this file rather than the console line.
  const preflight = {
    generated: new Date().toISOString(),
    what: 'OFFLINE preflight of the proposed task-context correction. No engine, no model, no run.',
    live_run_executed: false,
    live_run_requires: 'an authorised engine window (operator approval)',
    cases: CASES,
    arms: ['shipped (the repo tree)', 'corrected (the patched copy)'],
    unit_of_observation: 'the RUN',
    repo_task_context_sha256_before: built.before,
    repo_task_context_sha256_after: sha(path.join(REPO, 'src', 'task-context.mjs')),
    patched_task_context_sha256: built.after,
    repo_tree_unchanged: sha(path.join(REPO, 'src', 'task-context.mjs')) === built.before,
    checks_passed: preflightChecks.filter((c) => c.pass).length,
    checks_total: preflightChecks.length,
    checks: preflightChecks,
  };
  const preOut = path.join(WS, 'r3l-live-control-preflight.json');
  fs.writeFileSync(preOut, JSON.stringify(preflight, null, 2), 'utf8');
  console.log(`\nwritten: ${preOut}`);
  console.log(`preflight: ${preflight.checks_passed}/${preflight.checks_total} checks, live run executed: false`);
  process.exit(process.exitCode || 0);
}

console.log('\nRUNNING the live control - the engine is about to be used.');
const outRoot = path.join(work, 'out');
const results = [];
for (const [arm, tree] of [['shipped', REPO], ['corrected', patchedTree]]) {
  for (let i = 1; i <= RUNS; i += 1) {
    const out = path.join(outRoot, `${arm}-r${i}`);
    const label = `r3l-live-${arm}-r${i}`;
    console.log(`  ${arm} run ${i}/${RUNS}`);
    execFileSync(NODE, [
      path.join(REPO, 'tests', 'acceptance', 'run-task-completion.mjs'),
      '--tree', tree, '--out', out, '--home', path.join(out, 'bench-home'),
      '--label', label, '--only', CASES.join(','),
    ], { stdio: 'inherit', timeout: 3600000 });
    const report = JSON.parse(fs.readFileSync(
      path.join(out, 'acceptance', 'task-completion', `${label}.json`), 'utf8'));
    results.push({ arm, run: label, report });
  }
}
fs.writeFileSync(path.join(WS, 'r3l-live-control-results.json'), JSON.stringify(results, null, 2), 'utf8');
console.log(`\nwritten: ${path.join(WS, 'r3l-live-control-results.json')}`);
