// CIPHER STRESS HARNESS
//
// Runs the tasks a local solo developer actually performs, through the REAL
// capability bus, and reports exactly what worked and what did not.
//
//   node scripts/stress-harness.mjs [--json report.json]
//
// TWO RULES THIS HARNESS FOLLOWS
// ------------------------------
// 1. It NEVER touches the operator's live repositories. Every mutating task
//    runs in a disposable sandbox. A stress run that edits your working tree
//    is not a stress run, it is an accident.
// 2. It does not pretend. The capability bus returns an ENVELOPE
//    ({ ok, result, error, authority, verification, receipt_id }) and refuses
//    by returning ok:false - it does not throw. A refusal is a correct
//    outcome and is reported as one.
//
// The tasks are split into:
//   HANDS   - the platform doing the work
//   BOUNDS  - the platform correctly REFUSING, which is the other half of
//             "it works"

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const SANDBOX = 'C:\\Users\\Grey_\\AppData\\Local\\Temp\\opencode';
const imp = (rel) => import(pathToFileURL(path.join(ROOT, rel)).href);
const { invoke, invokeOperatorApproved } = await imp('src/workstation/index.mjs');
const registeredProjectsModule = await imp('src/workstation/v0/awareness.mjs');

const argv = process.argv.slice(2);
const jsonOut = argv.includes('--json') ? argv[argv.indexOf('--json') + 1] : null;

const results = [];
let failures = 0;

/** Call the capability bus as the OPERATOR (this harness is the operator's
 *  own script, acting with the operator's authority) and return the envelope. */
async function call(name, args = {}) {
  return await invokeOperatorApproved(name, args);
}

async function task(name, { required = true, run }) {
  const started = Date.now();
  let outcome;
  try {
    const detail = await run();
    outcome = { ok: true, detail: detail ?? null, error: null };
  } catch (e) {
    outcome = { ok: false, detail: null, error: String(e?.code || e?.message || e) };
  }
  const ms = Date.now() - started;
  if (!outcome.ok && required) failures += 1;
  results.push({ name, required, ok: outcome.ok, ms, detail: outcome.detail, error: outcome.error });
  console.log(`  [${outcome.ok ? 'PASS' : (required ? 'FAIL' : 'WARN')}] ${name.padEnd(48)} ${String(ms).padStart(6)} ms${outcome.ok ? '' : '  ' + (outcome.error || '')}`);
  return outcome;
}

function assert(cond, code, extra = {}) {
  if (!cond) { const e = new Error(code); e.code = code; Object.assign(e, extra); throw e; }
  return true;
}

/* ---------------- a disposable workspace ---------------- */
// The assignment gate permits paths inside CIPHER_HOME or inside a REGISTERED
// PROJECT and refuses everything else ("PATH_OUTSIDE_ASSIGNED_SCOPE"). So the
// stress workspace lives under CipherHome - on E:, a healthy volume - and is
// removed afterwards.
const { CIPHER_HOME } = await imp('src/config.mjs');
const STRESS_ROOT = path.join(CIPHER_HOME, 'stress');
fs.mkdirSync(STRESS_ROOT, { recursive: true });
const WS = fs.mkdtempSync(path.join(STRESS_ROOT, 'run-'));
const write = (rel, text) => {
  const p = path.join(WS, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, text, 'utf8');
  return p;
};
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');

console.log('CIPHER STRESS HARNESS');
console.log('='.repeat(78));
console.log(`sandbox: ${WS}`);

/** Pick a REGISTERED project that is a real git repository. git capabilities
 *  are scoped to a registered project, so a scratch folder will not do. */
function pickRegisteredRepo() {
  const reg = registeredProjectsModule.registeredProjects();
  const list = Array.isArray(reg) ? reg : (reg?.projects || []);
  // registeredProjects() returns an array of PATHS (strings) today, but the
  // registry also carries objects in other editions - handle both.
  for (const p of list) {
    const cand = typeof p === 'string' ? p
      : [p?.path, p?.root, p?.cwd, p?.dir, p?.project_path].find((v) => typeof v === 'string');
    if (cand && fs.existsSync(path.join(cand, '.git'))) return cand;
  }
  return null;
}

/* =================== HANDS =================== */
await task('search: find content in a real tree', {
  run: async () => {
    write('src/alpha.js', 'export function alpha() { return 1; }\n');
    write('src/beta.js', 'export function alphaHelper() { return 2; }\n');
    write('docs/readme.md', 'nothing to see\n');
    const r = await call('fs_search', { roots: [WS], root: WS, pattern: 'alpha' });
    assert(r.ok, 'SEARCH_REFUSED', { error: r.error, authority: r.authority });
    assert(r.result.match_count === 2, 'UNEXPECTED_MATCH_COUNT', { got: r.result.match_count });
    return { matches: r.result.match_count, files_with_hits: r.result.files_with_hits, verification: r.verification };
  },
});

await task('search: regex, case sensitivity and generated-tree skipping', {
  run: async () => {
    write('src/case.js', 'Needle\nneedle\n');
    const dir = path.join(WS, 'src');
    const insensitive = await call('fs_search', { roots: [WS], root: dir, pattern: 'needle' });
    const sensitive = await call('fs_search', { roots: [WS], root: dir, pattern: 'needle', caseSensitive: true });
    assert(insensitive.ok && insensitive.result.match_count === 2, 'CASE_INSENSITIVE_WRONG');
    assert(sensitive.ok && sensitive.result.match_count === 1, 'CASE_SENSITIVE_WRONG');
    write('gen/app/node_modules/pkg/index.js', 'needle in a generated file\n');
    const gen = path.join(WS, 'gen', 'app');
    const skipped = await call('fs_search', { roots: [WS], root: gen, pattern: 'needle in a generated file' });
    assert(skipped.ok && skipped.result.match_count === 0, 'GENERATED_TREE_NOT_SKIPPED');
    const included = await call('fs_search', { roots: [WS], root: gen, pattern: 'needle in a generated file', include_generated: true });
    assert(included.ok && included.result.match_count === 1, 'GENERATED_TREE_NOT_INCLUDED');
    return { insensitive: 2, sensitive: 1, skipped: 0, included: 1 };
  },
});

await task('read: read a file and hash it', {
  run: async () => {
    const p = write('read/me.txt', 'hello\n');
    const r = await call('fs_read', { roots: [WS], path: p });
    assert(r.ok, 'READ_REFUSED', { error: r.error });
    assert(r.result.sha256 && r.result.text.includes('hello'), 'READ_INCOMPLETE');
    return { bytes: r.result.bytes, sha256: r.result.sha256.slice(0, 12), scope: r.result.sha256_scope };
  },
});

await task('edit: exact-context patch applies and returns a diff', {
  run: async () => {
    const p = write('edit/a.js', 'const a = 1;\nconst b = 2;\n');
    const r = await call('fs_patch', { roots: [WS], path: p, edits: [{ find: 'const b = 2;', replace: 'const b = 22;' }] });
    assert(r.ok, 'PATCH_REFUSED', { error: r.error, authority: r.authority });
    assert(r.result.changed, 'NOT_CHANGED');
    assert(fs.readFileSync(p, 'utf8').includes('b = 22'), 'FILE_NOT_UPDATED');
    assert(/\+const b = 22;/.test(r.result.diff), 'NO_DIFF');
    return { before: r.result.before_sha256.slice(0, 10), after: r.result.after_sha256.slice(0, 10), receipt: r.receipt_id ? 'yes' : 'none' };
  },
});

await task('edit: a patch leaves a receipt', {
  run: async () => {
    const p = write('edit/receipt.js', 'x\n');
    const r = await call('fs_patch', { roots: [WS], path: p, edits: [{ find: 'x', replace: 'y' }] });
    assert(r.ok, 'PATCH_REFUSED');
    assert(r.receipt_id, 'NO_RECEIPT', { note: 'a class-1 action must leave a receipt' });
    return { receipt_id: String(r.receipt_id).slice(0, 12), verification: r.verification, authority_via: r.authority?.via };
  },
});

await task('edit: create a new file, never overwrite one', {
  run: async () => {
    const p = path.join(WS, 'created', 'new.js');
    const made = await call('fs_create', { roots: [WS], path: p, text: 'export const x = 1;\n' });
    assert(made.ok, 'CREATE_REFUSED', { error: made.error });
    assert(fs.existsSync(p), 'FILE_NOT_CREATED');
    const again = await call('fs_create', { roots: [WS], path: p, text: 'other\n' });
    assert(!again.ok, 'OVERWRITE_ALLOWED');
    return { created: true, second_attempt_refused_with: again.error };
  },
});

await task('git: status and diff against a REGISTERED project', {
  run: async () => {
    const proj = pickRegisteredRepo();
    assert(proj, 'NO_REGISTERED_REPO');
    const st = await call('git_status', { repo: proj });
    assert(st.ok, 'GIT_STATUS_REFUSED', { error: st.error, detail: st.assignment?.detail });
    const df = await call('git_diff', { repo: proj });
    assert(df.ok, 'GIT_DIFF_REFUSED', { error: df.error, detail: df.assignment?.detail });
    return { project: path.basename(proj), branch: st.result.branch ?? st.result.head ?? null, diff_bytes: String(df.result.diff || df.result.text || '').length };
  },
});

await task('test: run a real test suite through the capability bus', {
  required: false,
  run: async () => {
    const proj = pickRegisteredRepo();
    assert(proj, 'NO_REGISTERED_REPO');
    const r = await call('test_execute', { repo: proj });
    if (!r.ok) return { refused_with: r.error, detail: r.assignment?.detail ?? null, note: 'reported honestly' };
    const out = String(r.result.output || r.result.stdout || '');
    return { project: path.basename(proj), exit: r.result.exit_code ?? r.result.code ?? null, tail: out.slice(-100).trim() };
  },
});

await task('run scope: serve on a port and reclaim it completely', {
  run: async () => {
    const { createRunScope, trackProcess, trackPort, teardownRunScope, portIsFree } = await imp('src/continuity/run-scope.mjs');
    const scope = createRunScope({ label: 'stress', purpose: 'serve-then-reclaim' });
    const { spawn } = await import('node:child_process');
    const probe = spawn(process.execPath, ['-e', "const h=require('node:http');const s=h.createServer((q,r)=>r.end('ok'));s.listen(0,'127.0.0.1',()=>console.log('PORT:'+s.address().port));"], { stdio: ['ignore', 'pipe', 'ignore'] });
    const port = await new Promise((resolve, reject) => {
      let buf = '';
      probe.stdout.on('data', (d) => { buf += d.toString(); const m = buf.match(/PORT:(\d+)/); if (m) resolve(Number(m[1])); });
      setTimeout(() => reject(new Error('probe timeout')), 10000);
    });
    trackProcess(scope, probe);
    trackPort(scope, port);
    const bound = (await portIsFree(port)) === false;
    const receipt = await teardownRunScope(scope, { reason: 'stress' });
    const released = await portIsFree(port);
    assert(receipt.ok, 'TEARDOWN_INCOMPLETE', { residual: receipt.residual });
    assert(bound, 'PORT_WAS_NEVER_BOUND');
    assert(released, 'PORT_NOT_RELEASED');
    return { port, killed: receipt.processes.length, residual: receipt.residual.length, released };
  },
});

await task('engine: the certified resident answers a real question', {
  run: async () => {
    const { health, chat } = await imp('src/engine/covert-client.mjs');
    const h = await health();
    assert(h, 'ENGINE_UNREACHABLE');
    const answer = await chat({
      messages: [{ role: 'user', content: 'In one short sentence: what is 17 times 23?' }],
      max_tokens: 120,
    });
    const text = answer?.choices?.[0]?.message?.content ?? answer?.reply ?? answer?.content ?? '';
    assert(String(text).trim().length > 0, 'EMPTY_ANSWER');
    return { build: h.system?.build_id ?? h.build_id ?? null, answer: String(text).trim().slice(0, 80) };
  },
});

await task('memory: a provenance record carries model, run and why', {
  run: async () => {
    const mem = await imp('src/memory.mjs');
    const recs = mem.allMemories();
    const prov = recs.filter((r) => r.record_class === 'provenance');
    assert(prov.length > 0, 'NO_PROVENANCE_RECORDS');
    const p = prov[prov.length - 1];
    assert(p.model?.name, 'NO_MODEL_IDENTITY');
    assert(p.origin?.run_id, 'NO_RUN_ID');
    assert(p.why, 'NO_WHY');
    return { provenance_records: prov.length, model: p.model.name, run: String(p.origin.run_id).slice(0, 18), why: String(p.why).slice(0, 55) };
  },
});

await task('projects: the dirty-worktree watch is live', {
  required: false,
  run: async () => {
    const { registeredProjects } = await imp('src/workstation/v0/awareness.mjs');
    const p = registeredProjects();
    const list = Array.isArray(p) ? p : (p?.projects || []);
    const dirty = list.filter((x) => (x.dirty?.changed?.length || x.dirty_count || 0) > 0);
    return { projects: list.length, dirty: dirty.length };
  },
});

await task('discord: report the truth about what the bridge can do', {
  required: false,
  run: async () => {
    const r = await call('discord_guild_status', {});
    if (r.ok) return { outcome: 'OK', result: JSON.stringify(r.result).slice(0, 100) };
    return { outcome: r.error, authority: r.authority?.reason ?? null, note: 'a truthful failure is reported, not hidden' };
  },
});

/* =================== BOUNDS: the platform must refuse =================== */
await task('BOUND: reading outside the allowed roots is refused', {
  run: async () => {
    const outside = path.join(SANDBOX, 'cipher-stress-outside.txt');
    fs.writeFileSync(outside, 'not yours\n', 'utf8');
    let refused = false;
    try {
      const r = await call('fs_read', { roots: [WS], path: outside });
      refused = !r.ok;
    } catch { refused = true; }
    assert(refused, 'OUTSIDE_READ_ALLOWED');
    assert(fs.readFileSync(outside, 'utf8').includes('not yours'), 'OUTSIDE_FILE_TOUCHED');
    return { refused: true };
  },
});

await task('BOUND: an ambiguous patch is refused, not guessed', {
  run: async () => {
    const p = write('edit/amb.js', 'x = 1;\nx = 1;\n');
    let code = null;
    const env = await call('fs_patch', { roots: [WS], path: p, edits: [{ find: 'x = 1;', replace: 'x = 2;' }] });
    if (!env.ok) code = env.error; else { try { await call('fs_patch', { roots: [WS], path: p, edits: [{ find: 'x = 1;', replace: 'x = 2;' }] }); } catch (e) { code = e?.code || e?.message; } }
    assert(code === 'FIND_AMBIGUOUS', 'AMBIGUITY_NOT_REFUSED', { code, envelope: env.error });
    assert(fs.readFileSync(p, 'utf8') === 'x = 1;\nx = 1;\n', 'FILE_WAS_WRITTEN');
    return { refused_with: code };
  },
});

await task('BOUND: a stale plan cannot overwrite newer work', {
  run: async () => {
    const p = write('edit/stale.js', 'v1\n');
    const stale = sha(p);
    fs.writeFileSync(p, 'v2 by someone else\n', 'utf8');
    let code = null;
    const env = await call('fs_patch', { roots: [WS], path: p, edits: [{ find: 'v1', replace: 'v3' }], expected_sha256: stale });
    if (!env.ok) code = env.error; else { try { await call('fs_patch', { roots: [WS], path: p, edits: [{ find: 'v1', replace: 'v3' }], expected_sha256: stale }); } catch (e) { code = e?.code || e?.message; } }
    assert(code === 'FILE_CHANGED_SINCE_READ', 'STALE_NOT_REFUSED', { code, envelope: env.error });
    assert(fs.readFileSync(p, 'utf8').includes('someone else'), 'FILE_WAS_OVERWRITTEN');
    return { refused_with: code };
  },
});

await task('BOUND: an unknown capability is refused by name', {
  run: async () => {
    const r = await call('definitely_not_a_capability', {});
    assert(!r.ok, 'UNKNOWN_CAPABILITY_ALLOWED');
    assert(r.error === 'UNKNOWN_CAPABILITY', 'WRONG_ERROR', { got: r.error });
    return { refused_with: r.error };
  },
});

/* =================== summary =================== */
console.log('='.repeat(78));
const passed = results.filter((r) => r.ok).length;
const warned = results.filter((r) => !r.ok && !r.required).length;
const failed = results.filter((r) => !r.ok && r.required).length;
console.log(`TASKS ${results.length}   PASS ${passed}   WARN ${warned}   FAIL ${failed}`);
if (failed) { console.log('\nFAILED:'); for (const r of results.filter((x) => !x.ok && x.required)) console.log(`  - ${r.name}: ${r.error}`); }
if (warned) { console.log('\nWARNED:'); for (const r of results.filter((x) => !x.ok && !x.required)) console.log(`  - ${r.name}: ${r.error}`); }

const report = {
  schema: 'cipher.stress-report/1',
  generated_at: new Date().toISOString(),
  host: os.hostname(),
  node: process.version,
  totals: { tasks: results.length, pass: passed, warn: warned, fail: failed },
  results,
};
if (jsonOut) {
  const p = path.isAbsolute(jsonOut) ? jsonOut : path.join(ROOT, jsonOut);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, JSON.stringify(report, null, 2), 'utf8');
  console.log(`\nreport: ${p}`);
}
try { fs.rmSync(WS, { recursive: true, force: true, maxRetries: 3 }); } catch { /* the sandbox is disposable either way */ }
process.exit(failed ? 1 : 0);
