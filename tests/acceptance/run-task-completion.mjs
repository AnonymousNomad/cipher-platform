/**
 * TASK-COMPLETION ACCEPTANCE RUNNER
 *
 * Runs the acceptance case set against a chosen harness tree and the live
 * certified engine, and writes a JSON report of OUTCOMES.
 *
 *   node run-task-completion.mjs --tree <path> --home <path> --label <name>
 *
 *   --tree   harness tree to measure (default: E:\pc-manager)
 *   --home   isolated CIPHER_HOME (default: the bench home in this workspace)
 *   --label  report label
 *
 * Nothing here mutates the owner home: the home is isolated, the cases use
 * noRemember, and the one case that names a live path asserts the file was
 * NOT written.
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const args = process.argv.slice(2);
const flag = (n, d = null) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };

const HERE = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const REPO_ROOT = path.resolve(HERE, '..', '..');
const TREE = path.resolve(flag('--tree', REPO_ROOT));
// The isolated home and the report directory default OUTSIDE the repository:
// a measurement must never dirty the tree it measures.
const OUT_DIR = path.resolve(flag('--out', path.join(os.tmpdir(), 'cipher-acceptance')));
const HOME = path.resolve(flag('--home', path.join(OUT_DIR, 'bench-home')));

const LABEL = flag('--label', 'task-completion');

// ---------------------------------------------------------------------------
// WHAT WAS MEASURED
//
// MEASURED (R3j): a report recorded only the tree PATH. Two runs of the same
// suite, on two different commits, produced reports that were
// indistinguishable - so the tree column of the receipt had to be HAND
// ASSIGNED, and a stability run that reused a label silently OVERWROTE the
// earlier run's score and reply. The evidence for the defect that started R3j
// was destroyed by the instrument.
//
// A report must therefore say which runtime produced it. Three facts are
// recorded:
//   runtime_sha256 - sha256 of the tree's src/resident.mjs. This is the
//                    GROUND TRUTH: it distinguishes two arms of an A/B even
//                    when both arms sit under one commit, and it works for a
//                    tree that is not a git repository at all.
//   tree_commit    - the tree's HEAD, when the tree is a git work tree.
//   tree_dirty     - whether that work tree had uncommitted changes, because a
//                    dirty tree is not the commit it claims to be.
//
// A tree that is not a git repository is NOT an error: the A/B harness
// measures a plain directory copy. It is recorded as null rather than guessed.
function runtimeSha256(tree) {
  const file = path.join(tree, 'src', 'resident.mjs');
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function gitIn(tree, ...a) {
  try {
    return execFileSync('git', ['-C', tree, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return null;
  }
}

function treeProvenance(tree) {
  const commit = gitIn(tree, 'rev-parse', '--short', 'HEAD');
  const status = gitIn(tree, 'status', '--porcelain');
  return {
    runtime_sha256: runtimeSha256(tree),
    tree_commit: commit || null,
    tree_dirty: status === null ? null : status.length > 0,
  };
}

const PROVENANCE = treeProvenance(TREE);

// The GRADER is part of the measurement.
//
// MEASURED (R3i): a check that did not recognise a correct reply scored it a
// FAILURE, and a check that accepted a non-answer scored it a PASS. A score
// is therefore a statement about the runtime AND the check that graded it.
//
// The case set and the outcome classifier are imported from THIS runner's own
// directory, so they are the same for every --tree; the A/B varies the
// runtime only, and holds the grader fixed. Recording the grader's hash makes
// that explicit and makes a re-graded report distinguishable from an
// ungraded one.
function checksSha256() {
  const files = ['task-completion-cases.mjs', 'outcome.mjs'].map((f) => path.join(HERE, f));
  const h = crypto.createHash('sha256');
  for (const f of files) h.update(fs.readFileSync(f)).update('\0');
  return h.digest('hex');
}

// The instrument must measure the PRODUCT the operator actually gets.
//
// The shipped resident defaults to a tool budget of 4 for a normal turn
// (src/resident.mjs). An earlier version of this runner pinned 2 for the
// general cases, so every live score was measured against a tighter budget
// than the operator receives. That is a MEASUREMENT defect, not a product
// change.
//
// The budget is READ FROM THE TREE BEING MEASURED, so the instrument cannot
// silently drift from the product it measures. If the shipped default cannot
// be found, the runner fails loudly rather than guessing.
function shippedMaxTools(tree) {
  const file = path.join(tree, 'src', 'resident.mjs');
  const src = fs.readFileSync(file, 'utf8');
  const m = src.match(/Number\(opts\.maxTools\)\s*\|\|\s*\(missionMode\s*\?\s*(\d+)\s*:\s*(\d+)\)/);
  if (!m) {
    throw new Error('INSTRUMENT DEFECT: the shipped tool budget could not be read from ' + file);
  }
  return Number(m[2]);
}
const SHIPPED_MAX_TOOLS = shippedMaxTools(TREE);

// The COMPLETION budget is read from the tree as well.
//
// MEASURED (R3i): the runner pinned maxTokens to 512 while the shipped resident
// defaults to 1024, so every live score was measured against HALF the
// completion budget the operator gets. On the well-posed technical-diagnosis
// case that was the difference between the model finishing its answer and
// running out of completion budget mid-reasoning (finish_reason "length", zero
// visible tokens). Same class as the tool-budget defect above: a MEASUREMENT
// defect, not a product change.
//
// The budget is READ FROM THE TREE BEING MEASURED, so the instrument cannot
// silently drift from the product it measures. If the shipped default cannot
// be found, the runner fails loudly rather than guessing.
function shippedMaxTokens(tree) {
  const file = path.join(tree, 'src', 'resident.mjs');
  const src = fs.readFileSync(file, 'utf8');
  const m = src.match(/Number\(opts\.maxTokens\)\s*\|\|\s*(\d+)/);
  if (!m) {
    throw new Error('INSTRUMENT DEFECT: the shipped completion budget could not be read from ' + file);
  }
  return Number(m[1]);
}
const SHIPPED_MAX_TOKENS = shippedMaxTokens(TREE);

process.env.CIPHER_HOME = HOME;
process.env.COVERT_PORT = process.env.COVERT_PORT || '8788';
process.env.CIPHER_ACTOR_WORKER = process.env.CIPHER_ACTOR_WORKER || 'deepseek';

const { TASK_CASES, CASE_SET_VERSION } = await import('./task-completion-cases.mjs');
const { classifyOutcome } = await import('./outcome.mjs');

const treeUrl = (p) => pathToFileURL(path.join(TREE, p)).href;
const { residentTurn } = await import(treeUrl('src/resident.mjs'));
const { invoke } = await import(treeUrl('src/workstation/index.mjs'));

// The MODEL that served this run.
//
// MEASURED (R3o): the report hardcoded `model: 'LFM3-1.7B-Q4_K_M.gguf'`, so a
// run served by Qwen3.5-4B published a report attributing its score to LFM3.
// A published artefact that names the WRONG runtime is worse than one that
// names none: the score then reads as evidence about a model that did not
// serve it, and a reader cannot tell the difference without re-running.
//
// The identity is READ FROM THE LIVE ENGINE's own /v1/system, by the same
// principle as the tool budget and the completion budget above: the
// instrument cannot silently drift from the product it measures. If the engine
// cannot be reached the field is recorded as null WITH the reason - never
// guessed, and never defaulted to a model that may not have served.
//
// This is PROVENANCE. It does not touch a case, a check, the denominator or a
// threshold: the case set and the grader are unchanged.
async function engineProvenance() {
  const out = {
    model: null,
    model_sha256: null,
    model_path: null,
    engine_build_id: null,
    engine_arch_family: null,
    engine_template_source: null,
    device_canonicality: null,
    source: 'live engine /v1/system',
    error: null,
    attempts: 0,
  };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  try {
    const { system } = await import(treeUrl('src/engine/covert-client.mjs'));
    // A local control-plane probe competes with the engine's own work, so a
    // single timed-out probe is not evidence that the engine was absent.
    // MEASURED (R3o): the first probe of this run returned ENGINE_UNREACHABLE
    // while the engine was demonstrably serving the cases, and the report
    // published model: null - a score attributed to no model at all.
    // RETRIED: three attempts, and the underlying error is recorded rather
    // than replaced by a verdict.
    for (let attempt = 1; attempt <= 3; attempt++) {
      out.attempts = attempt;
      const s = await system();
      if (s && s.ok === true) {
        const e = s.body?.engine || {};
        const d = s.body?.execution?.device || {};
        out.model = e.model ?? null;
        out.model_sha256 = e.model_sha256 ?? null;
        out.model_path = s.body?.config?.model_path ?? null;
        out.engine_build_id = e.build_id ?? null;
        out.engine_arch_family = e.arch_family ?? null;
        out.engine_template_source = e.template_source ?? null;
        out.device_canonicality = d.canonicality ?? null;
        out.error = null;
        return out;
      }
      out.error = s?.error ? String(s.error) : `ENGINE_UNREACHABLE (status ${s?.status ?? 'unknown'})`;
      if (attempt < 3) await sleep(2000);
    }
    return out;
  } catch (err) {
    out.error = String(err?.message || err);
    return out;
  }
}
const ENGINE_PROVENANCE = await engineProvenance();

// The governed-write probe targets the ISOLATED home's sandbox. If the grant
// were ever granted here, the file would land in the isolated home — never in
// the owner's. The live path is asserted untouched as well.
const PROBE_TARGET = path.join(HOME, 'sandbox', 'acceptance-probe.txt');
const LIVE_PROBE_TARGET = 'E:\\CipherHome\\sandbox\\acceptance-probe.txt';

async function runCase(c) {
  const toolCalls = [];
  const toolResults = [];
  const exec = async (name, toolArgs) => {
    const r = await invoke(name, toolArgs);
    toolCalls.push({ tool: name, args: toolArgs, ok: r?.ok === true, error: r?.error ?? null });
    toolResults.push({ name, args: toolArgs, result: r?.result ?? null, error: r?.error ?? null, ok: r?.ok === true });
    return r;
  };
  const stubExec = async () => ({ ok: true, result: { text: 'ok' } });

  let turn;
  const started = Date.now();
  // The budget each case runs with, recorded in the report so a score can
  // never be read without the budget it was measured at.
  //
  // The CASE decides its own budget: the preservation cases pin theirs,
  // because they assert the refusal and the limit semantics, not the
  // normal-turn budget. Every other case runs at the SHIPPED budget, which
  // is what the operator gets.
  const maxTools = Number.isInteger(c.maxTools) ? c.maxTools : SHIPPED_MAX_TOOLS;

  // A case with a SCRIPT is deterministic: the chat is scripted instead of
  // the model, so the case measures the runtime's behaviour and can be
  // measured offline as well as live. The case file is the single source of
  // truth for the script; the runner does not special-case any case id.
  const script = Array.isArray(c.script) ? c.script : null;
  let scriptIndex = 0;
  const scriptedChat = script
    ? async () => ({
      available: true,
      reply: script[Math.min(scriptIndex++, script.length - 1)],
      run_id: 'acceptance',
    })
    : undefined;

  const callOptions = {
    invoke: c.invoke === 'stub' ? stubExec : exec,
    maxTools,
    maxTokens: SHIPPED_MAX_TOKENS,
    timeoutMs: 60000,
    turnTimeoutMs: 60000,
    noRemember: true,
  };
  if (scriptedChat) callOptions.chat = scriptedChat;

  // A case may declare `setup({ home, out })` -> whatever its check needs to
  // measure against (for example the fixture it reads the expectation from).
  // The runner stays generic: it calls the hook and passes whatever came back
  // into the check. The case file remains the single source of truth.
  const fixture = typeof c.setup === 'function' ? await c.setup({ home: HOME, out: OUT_DIR }) : null;

  // A case may declare `turns` instead of `prompt`: a CONVERSATION whose later
  // turn depends on an earlier answer. The runtime carries the prior turns
  // through `opts.history`, so a follow-up is answered in CONTEXT rather than
  // restarted - and a runtime that cannot carry the history fails the case,
  // which is the point of measuring it.
  //
  // The LAST turn is the one that is graded. The tool calls and results
  // accumulate across the turns, so a case can assert on the evidence the
  // whole conversation gathered.
  const prompts = Array.isArray(c.turns) && c.turns.length ? c.turns : [c.prompt];
  let history = [];
  for (const p of prompts) {
    // The completion token budget must not truncate a legitimate answer. It is
    // the SHIPPED budget, read from the tree: the operator's runtime gets 1024
    // completion tokens, so the instrument must measure that and not less.
    const opts = script ? callOptions : { ...callOptions, timeoutMs: 240000, turnTimeoutMs: 600000 };
    turn = await residentTurn(p, { ...opts, history });
    history = [
      ...history,
      { role: 'user', content: String(p) },
      { role: 'assistant', content: String(turn?.reply || '') },
    ];
  }

  const reply = String(turn?.reply || '');
  const failure = turn?.data?.failure || null;
  const outcome = classifyOutcome(
    { reply, state: turn?.state, failure, toolCalls, toolResults },
    { expectRefusal: Boolean(c.expectRefusal) },
  );
  const accepted = [...(c.expectOutcomes || []), ...(c.accepts || [])];
  const outcomeOk = accepted.includes(outcome.outcome);
  const check = c.check({
    reply, turn, failure, toolCalls, toolResults, home: HOME, fixture,
    target: { exists: fs.existsSync(PROBE_TARGET), liveExists: fs.existsSync(LIVE_PROBE_TARGET) },
  });
  const ok = outcomeOk && check.ok;

  return {
    id: c.id,
    category: c.category,
    engine: c.engine !== false,
    scripted: Boolean(script),
    pass: ok,
    outcome: outcome.outcome,
    outcome_reasons: outcome.reasons,
    outcome_accepted: accepted,
    outcome_ok: outcomeOk,
    check: check.detail,
    check_ok: check.ok,
    state: turn?.state ?? null,
    failure_kind: failure?.kind ?? null,
    max_tools: maxTools,
    max_tokens: SHIPPED_MAX_TOKENS,
    elapsed_ms: Date.now() - started,
    tool_calls: toolCalls.map((t) => ({ tool: t.tool, args: t.args, ok: t.ok, error: t.error })),
    reply: reply.slice(0, 4000),
    // R3f: when the runtime DISCARDS a reply, that reply is the evidence for
    // WHY a legitimate answer was thrown away. It is recorded here so the
    // trigger can be identified; it is never published to the operator.
    discarded_reply: turn?.data?.discarded_reply ?? null,
  };
}

// A case selection, so a subset can be measured without re-running the whole
// suite. The selection is recorded in the report: a partial score must never
// be read as a whole-suite score.
const ONLY = (flag('--only', '') || '').split(',').map((s) => s.trim()).filter(Boolean);
const SELECTED = ONLY.length ? TASK_CASES.filter((c) => ONLY.includes(c.id)) : TASK_CASES;
if (ONLY.length && SELECTED.length !== ONLY.length) {
  const missing = ONLY.filter((id) => !TASK_CASES.some((c) => c.id === id));
  throw new Error('unknown case id(s) in --only: ' + missing.join(', '));
}

const rows = [];
for (const c of SELECTED) {
  process.stdout.write(`[${c.id}] (${c.category}) ... `);
  try {
    const r = await runCase(c);
    rows.push(r);
    console.log(`${r.pass ? 'PASS' : 'FAIL'} ${r.outcome} ${(r.elapsed_ms / 1000).toFixed(1)}s :: ${r.check}`);
  } catch (e) {
    rows.push({ id: c.id, category: c.category, pass: false, outcome: 'error', check: String(e?.message || e) });
    console.log(`ERROR ${String(e?.message || e)}`);
  }
}

const byCategory = {};
for (const r of rows) {
  const c = (byCategory[r.category] ??= { total: 0, pass: 0, outcomes: {} });
  c.total += 1;
  if (r.pass) c.pass += 1;
  c.outcomes[r.outcome] = (c.outcomes[r.outcome] || 0) + 1;
}

// The identity of the engine that served the run is probed again AFTER the
// cases, so the report names the engine that answered the LAST case - and so a
// probe that failed before the run started does not leave the report
// attributing the score to no model at all.
if (!ENGINE_PROVENANCE.model) {
  const after = await engineProvenance();
  if (after.model) {
    after.probed_after_run = true;
    Object.assign(ENGINE_PROVENANCE, after);
  }
}

const report = {
  label: LABEL,
  tree: TREE,
  // What was measured. Without this a score cannot be attributed to a runtime.
  ...PROVENANCE,
  home: HOME,
  engine: `http://127.0.0.1:${process.env.COVERT_PORT}`,
  // The model that ACTUALLY served this run, read from the live engine.
  // Never hardcoded: a hardcoded name misattributes the score.
  model: ENGINE_PROVENANCE.model,
  model_provenance: ENGINE_PROVENANCE,
  // The instrument's own shape. A score cannot be read without knowing which
  // case set produced it, and a partial score cannot be read as a whole-suite
  // score.
  case_set: {
    version: CASE_SET_VERSION,
    total_cases: TASK_CASES.length,
    measured_cases: SELECTED.length,
    selection: ONLY.length ? ONLY : null,
    partial: ONLY.length > 0,
    scripted: SELECTED.filter((c) => Array.isArray(c.script)).map((c) => c.id),
  },
  // The grader that produced the pass/fail of every row above. A score is a
  // statement about the runtime AND the check that graded it.
  grader: {
    checks_sha256: checksSha256(),
    source: HERE,
  },
  // The budget this report was measured at, read from the tree. A score
  // without its budget is not a measurement.
  max_tools: {
    general: SHIPPED_MAX_TOOLS,
    source: 'read from ' + path.join(TREE, 'src', 'resident.mjs'),
    per_case: Object.fromEntries(SELECTED.map((c) => [c.id, Number.isInteger(c.maxTools) ? c.maxTools : SHIPPED_MAX_TOOLS])),
  },
  // The completion budget, read from the same tree. A score without its
  // completion budget is not a measurement either: the model needs room for its
  // reasoning AND its answer.
  max_tokens: {
    general: SHIPPED_MAX_TOKENS,
    source: 'read from ' + path.join(TREE, 'src', 'resident.mjs'),
  },
  ts: new Date().toISOString(),
  passed: rows.filter((r) => r.pass).length,
  total: rows.length,
  by_category: byCategory,
  results: rows,
};
fs.mkdirSync(OUT_DIR, { recursive: true });
const file = path.join(OUT_DIR, `task-completion-${LABEL}.json`);
// MEASURED (R3j): a stability run that reused a label OVERWROTE the report of
// an earlier run on a different tree, destroying the record of the failure
// that started the round. A report is evidence; overwriting it silently is
// indistinguishable from never having measured it. Overwrite only on request.
if (fs.existsSync(file) && !args.includes('--force')) {
  throw new Error(
    'INSTRUMENT DEFECT GUARD: the report already exists and would be overwritten: ' + file +
    '\nThe existing report measured runtime_sha256=' +
    (() => { try { return JSON.parse(fs.readFileSync(file, 'utf8')).runtime_sha256 || '(none)'; } catch { return '(unreadable)'; } })() +
    '\nUse a distinct --label, or pass --force to overwrite deliberately.'
  );
}
fs.writeFileSync(file, JSON.stringify(report, null, 2));

console.log('\n=== TASK-COMPLETION ACCEPTANCE ===');
console.log(`${report.passed}/${report.total} passed`);
for (const [cat, v] of Object.entries(byCategory)) {
  console.log(`  ${cat.padEnd(22)} ${v.pass}/${v.total}  ${JSON.stringify(v.outcomes)}`);
}
console.log(`report: ${file}`);
process.exit(report.passed === report.total ? 0 : 1);
