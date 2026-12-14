/**
 * MODEL CAPABILITY vs ORCHESTRATION — CONTROLLED PROBE
 *
 * The operator's instruction: do NOT assume LFM3-1.7B is incapable just because
 * the current harness fails. Separate the two with controlled evidence.
 *
 * The experiment has ONE variable: the harness.
 *
 *   Condition R (model only)  the certified engine is called DIRECTLY with the
 *                             operator's prompt and a minimal system prompt. No
 *                             projection, no tool protocol, no tool loop, no
 *                             Authority, no memory.
 *   Condition O (orchestrated) the same prompt through the resident — the number
 *                             measured by the task-completion acceptance suite.
 *
 * Both replies are graded by the SAME outcome classifier and the SAME case
 * predicate, so the only thing that can differ is the harness.
 *
 *   R on-task, O off-task  -> ORCHESTRATION_DEFECT   (the model can do it)
 *   R off-task, O off-task -> MODEL_LIMITATION       (the harness is not the cause)
 *   R on-task, O on-task   -> HARNESS_OK
 *
 * Delegation is NOT evaluated here; that is a separate decision.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const args = process.argv.slice(2);
const flag = (n, d = null) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };

const HERE = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const REPO_ROOT = path.resolve(HERE, '..', '..');
const TREE = path.resolve(flag('--tree', REPO_ROOT));
const ACCEPTANCE_REPORT = path.resolve(flag('--acceptance', path.join(process.cwd(), '..', 'task-completion-candidate.json')));
const OUT = path.resolve(flag('--out', path.join(process.cwd(), '..', 'capability-probe.json')));

const { TASK_CASES } = await import('./task-completion-cases.mjs');
const { classifyOutcome } = await import('./outcome.mjs');

const treeUrl = (p) => pathToFileURL(path.join(TREE, p)).href;
const { chatB5 } = await import(treeUrl('src/engine/covert-client.mjs'));

const acceptance = fs.existsSync(ACCEPTANCE_REPORT)
  ? JSON.parse(fs.readFileSync(ACCEPTANCE_REPORT, 'utf8'))
  : null;
if (!acceptance) {
  console.error(`acceptance report not found: ${ACCEPTANCE_REPORT}`);
  process.exit(2);
}

const PROBE_CASES = ['creative-novel', 'creative-poem', 'build-failing', 'chat-who-are-you'];

const rows = [];
for (const id of PROBE_CASES) {
  const c = TASK_CASES.find((x) => x.id === id);
  if (!c) continue;

  // ---- Condition R: the model alone -------------------------------------
  const r = await chatB5({
    messages: [
      { role: 'system', content: 'You are a helpful assistant. Answer the operator directly and completely.' },
      { role: 'user', content: c.prompt },
    ],
    maxTokens: 400,
    timeoutMs: 240000,
  });

  const rawReply = String(r?.reply || '');
  const rawOutcome = classifyOutcome({ reply: rawReply, toolCalls: [], toolResults: [] }, {});
  const rawCheck = c.check({ reply: rawReply, turn: {}, failure: null, toolCalls: [], toolResults: [], target: { exists: false, liveExists: false } });

  // ---- Condition O: the orchestrated harness (measured earlier) -----------
  const o = acceptance.results.find((x) => x.id === id);
  const orchOk = Boolean(o?.pass);
  const orchOutcome = o?.outcome ?? 'not-measured';
  const orchCheck = o?.check ?? 'not-measured';

  const modelOk = rawCheck.ok;
  let verdict;
  if (modelOk && !orchOk) verdict = 'ORCHESTRATION_DEFECT';
  else if (!modelOk && !orchOk) verdict = 'MODEL_LIMITATION';
  else if (modelOk && orchOk) verdict = 'HARNESS_OK';
  else verdict = 'MODEL_STRONG_ORCHESTRATION_WEAKER';

  rows.push({
    id,
    category: c.category,
    prompt: c.prompt,
    condition_R_model_only: {
      outcome: rawOutcome.outcome,
      check_ok: rawCheck.ok,
      check: rawCheck.detail,
      words: rawReply.trim().split(/\s+/).length,
      reply: rawReply.slice(0, 900),
    },
    condition_O_orchestrated: {
      outcome: orchOutcome,
      check_ok: orchOk,
      check: orchCheck,
      elapsed_ms: o?.elapsed_ms ?? null,
      reply: (o?.reply ?? '').slice(0, 900),
    },
    verdict,
  });

  console.log(`\n[${id}]`);
  console.log(`  R (model only)   : ${rawOutcome.outcome} | check=${rawCheck.ok} | ${rawCheck.detail}`);
  console.log(`  O (orchestrated) : ${orchOutcome} | check=${orchOk} | ${orchCheck}`);
  console.log(`  VERDICT          : ${verdict}`);
  console.log(`  R reply          : ${rawReply.replace(/\s+/g, ' ').slice(0, 260)}`);
}

const summary = {
  ts: new Date().toISOString(),
  tree: TREE,
  engine: 'http://127.0.0.1:8788 (certified in-process Covert Engine)',
  model: 'LFM3-1.7B-Q4_K_M.gguf',
  acceptance_report: ACCEPTANCE_REPORT,
  verdicts: rows.map((r) => ({ id: r.id, verdict: r.verdict })),
  rows,
};
fs.writeFileSync(OUT, JSON.stringify(summary, null, 2));

console.log('\n=== VERDICTS ===');
for (const r of rows) console.log(`  ${r.id.padEnd(20)} ${r.verdict}`);
console.log(`\nreport: ${OUT}`);
