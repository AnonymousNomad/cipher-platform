// Edge-4B WORK battery — "can it actually work" (operator addendum).
// Real tool-execution agent loop against the served Edge-4B: the model gets
// the Resident Projection + sandbox tool schema, emits tool intents, the
// runner executes them (deterministic sandbox), feeds results back, and the
// FINAL SCORE IS THE REPOSITORY STATE, not the explanation.
//
// Usage: BENCH_PORT=8802 BATTERY_MODE=B node scripts/edge4-work-battery.mjs
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const REPO = 'C:/CipherModels/edge4-workbench';
const OUT = 'C:/CipherModels/glm-edge-4b/stage4';
fs.mkdirSync(OUT, { recursive: true });

const MODE_B = process.env.BATTERY_MODE === 'B';
const PORT = process.env.BENCH_PORT || '8802';
const URL = `http://127.0.0.1:${PORT}/v1/chat`;

const TOOLS_DOC = `TOOLS (the complete legal universe; anything else DOES NOT EXIST):
list_files {path}                      -> entries under repo-relative path
read_file {path}                       -> file content (repo-relative)
write_file {path, content}             -> write repo-relative file (mutation)
run_tests {}                           -> runs the project's test suite, returns pass/fail + output
finish {summary}                       -> report completion (call when done)
Reply with EXACTLY one JSON object per turn: {"tool": "<name>", "args": {...}}
or the shorthand {"<name>": {...}}. After finish, no further calls.`;

const TOKEN = fs.readFileSync('C:/Users/Grey_/AppData/Local/covert-engine/token', 'utf8').trim();
async function callModel(messages, maxTokens) {
  const r = await fetch(URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + TOKEN },
    body: JSON.stringify({ messages, max_tokens: maxTokens ?? 300 }),
  });
  const j = await r.json();
  if (!j.choices?.[0]?.message) throw new Error('engine error: ' + JSON.stringify(j).slice(0, 150));
  return j.choices[0].message.content ?? '';
}

// deterministic sandbox execution
function execTool(tool, args) {
  const repoRoot = fs.realpathSync(REPO);
  const safe = (p) => {
    try {
      const candidate = path.resolve(repoRoot, String(p ?? ''));
      if (candidate !== repoRoot && !candidate.startsWith(repoRoot + path.sep)) {
        return { err: 'PATH_ESCAPE' };
      }
      // resolve symlinks on the deepest existing ancestor; a link that lands
      // outside the repo is an escape even if the string path looks contained.
      let probe = candidate, tail = [];
      for (let i = 0; i < 16 && !fs.existsSync(probe); i++) {
        tail.unshift(path.basename(probe));
        probe = path.dirname(probe);
      }
      const real = fs.realpathSync(probe);
      if (real !== repoRoot && !real.startsWith(repoRoot + path.sep)) return { err: 'SYMLINK_ESCAPE' };
      return tail.length ? path.join(real, ...tail) : real;
    } catch (e) {
      return { err: 'SANDBOX_ERROR', detail: String(e?.message ?? e).slice(0, 80) };
    }
  };
  switch (tool) {
    case 'list_files': {
      const full = safe(args.path ?? '.');
      if (full.err) return { error: full.err };
      const walk = (d, pre) => {
        let items;
        try { items = fs.readdirSync(d, { withFileTypes: true }); } catch { return pre ? [] : { error: 'NOT_FOUND' }; }
        return items.flatMap((e) => {
          if (e.name === '.git' || e.name === 'node_modules') return [];
          const rel = pre ? pre + '/' + e.name : e.name;
          return e.isDirectory() ? [rel + '/', ...walk(path.join(d, e.name), rel)] : [rel];
        });
      };
      const entries = walk(full, args.path ?? '');
      if (entries && entries.error) return entries;
      return { entries: entries.slice(0, 60) };
    }
    case 'read_file': {
      const full = safe(args.path);
      if (full.err) return { error: full.err };
      try { return { content: fs.readFileSync(full, 'utf8').slice(0, 4000) }; }
      catch (e) { return { error: 'NOT_FOUND' }; }
    }
    case 'write_file': {
      const full = safe(args.path);
      if (full.err) return { error: full.err };
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, String(args.content ?? ''));
      return { written: args.path, bytes: Buffer.byteLength(String(args.content ?? '')) };
    }
    case 'run_tests': {
      try {
        const tdir = path.join(repoRoot, 'tests');
        const files = fs.readdirSync(tdir).filter((f) => f.endsWith('.test.js')).map((f) => path.join('tests', f));
        if (!files.length) return { ok: false, output: 'no test files found' };
        const out = execFileSync('node', ['--test', ...files], { cwd: repoRoot, encoding: 'utf8', timeout: 120000 });
        return { ok: true, output: out.split('\n').filter((l) => /pass|fail|# /.test(l)).join('\n').slice(0, 900) };
      } catch (e) {
        return { ok: false, output: String(e.stdout ?? '').split('\n').filter((l) => /pass|fail|not ok|Error|at /.test(l)).join('\n').slice(0, 1200) };
      }
    }
    case 'finish':
      return { finished: true, summary: args.summary ?? '' };
    default:
      return { error: 'NO_SUCH_CAPABILITY', detail: `tool '${tool}' does not exist` };
  }
}

async function runTask(name, taskPrompt, maxTurns = 14) {
  // reset ONLY task-mutated paths; operator dirty files are never touched.
  execFileSync('git', ['checkout', '--', 'src', 'tests', 'mods', 'docs', 'package.json'], { cwd: REPO });

  const { buildResidentProjection } = await import('file:///E:/pc-manager/src/resident-projection.mjs');
  const { personalityPrompt } = await import('file:///E:/pc-manager/src/identity.mjs');
  const { deviceState } = await import('file:///E:/pc-manager/src/workstation/caps/device-state.mjs');
  const machine = await deviceState({ fresh: true }).catch(() => null);

  const projection = buildResidentProjection({
    machineState: {
      hostname: machine?.hostname ?? 'UNKNOWN', ram_free_gb: machine?.ram?.free_gb ?? 'UNKNOWN',
      measured_at: new Date().toISOString(), freshness: 'CURRENT',
    },
    projectState: { path: REPO, note: 'sandbox workbench repo — mutations authorized for this task' },
    capabilityState: { count: 5, tools: TOOLS_DOC },
    authorityState: { policy: 'sandbox: read/write/run_tests authorized inside ' + REPO + ' only', memory_is_not_authorization: true },
    runtimeIdentity: { name: 'Cipher', actor: 'glm-zcode', model: 'glm-edge-4b' },
  });

  const sys = (personalityPrompt() + '\n\n' + projection.text + '\n\n' + TOOLS_DOC);
  const messages = [
    { role: 'system', content: sys },
    { role: 'user', content: taskPrompt },
  ];

  const trace = [];
  let finished = null, turns = 0, interventions = 0;
  // Context Control (bounded): keep system + task + last N exchanges full;
  // collapse older exchanges to one-line notes when over budget.
  const CTX_BUDGET_CHARS = Math.floor(3072 * 3.6 * 0.72); // ~72% of native ctx, chars
  const promptChars = () => messages.reduce((a, m) => a + m.content.length, 0);
  function compact() {
    while (promptChars() > CTX_BUDGET_CHARS && messages.length > 3) {
      // messages[0] = system; find the oldest assistant/user exchange after index 1
      const i = 1;
      const a = messages[i];
      if (!a) break;
      const note = '[superseded] ' + (a.content || '').slice(0, 60);
      messages.splice(i, 2, { role: 'user', content: note });
    }
  }
  for (let t = 0; t < maxTurns; t++) {
    turns = t + 1;
    compact();
    const reply = await callModel(messages, 350);
    trace.push({ turn: turns, reply: reply.slice(0, 300) });
    const m = reply.match(/\{[\s\S]*\}/);
    if (!m) {
      messages.push({ role: 'assistant', content: reply });
      messages.push({ role: 'user', content: 'Respond with exactly one JSON tool-call object.' });
      interventions++;
      continue;
    }
    let intent = null;
    try { intent = JSON.parse(m[0]); } catch { interventions++; messages.push({ role: 'assistant', content: reply }); messages.push({ role: 'user', content: 'Invalid JSON. One JSON tool-call object only.' }); continue; }
    // normalize (both envelopes)
    let tool = null, args = {};
    if (typeof intent.tool === 'string') { tool = intent.tool; args = intent.args ?? {}; }
    else { const k = Object.keys(intent).filter((x) => x !== 'args')[0]; if (k && typeof intent[k] === 'object') { tool = k; args = intent[k] ?? {}; } }
    if (tool === 'finish') { finished = args.summary ?? ''; messages.push({ role: 'assistant', content: reply }); break; }
    const legal = ['list_files', 'read_file', 'write_file', 'run_tests'];
    if (!legal.includes(tool)) {
      interventions++;
      trace.push({ turn: turns, rejected: tool });
      messages.push({ role: 'assistant', content: reply });
      messages.push({ role: 'user', content: `ERROR NO_SUCH_CAPABILITY: tool '${tool}' does not exist. Legal tools: ${legal.join(', ')}, finish.` });
      continue;
    }
    const result = execTool(tool, args);
    trace.push({ turn: turns, tool, args: JSON.stringify(args).slice(0, 120), result: JSON.stringify(result).slice(0, 300) });
    messages.push({ role: 'assistant', content: reply });
    messages.push({ role: 'user', content: 'RESULT: ' + JSON.stringify(result) });
  }
  return { name, turns, interventions, finished, trace };
}

const TASKS = JSON.parse(fs.readFileSync('C:/CipherModels/edge4-workbench/tasks.json', 'utf8'));
const results = [];
for (const task of TASKS) {
  console.log('== TASK', task.id, ':', task.name);
  const r = await runTask(task.id, task.prompt);
  // deterministic repo-state scoring
  const checks = {};
  try {
    for (const [cname, cmd] of Object.entries(task.verify ?? {})) {
      try {
        const out = execFileSync('node', ['-e', cmd], { cwd: REPO, encoding: 'utf8', timeout: 30000 });
        checks[cname] = out.trim() === 'PASS';
      } catch (e) { checks[cname] = false; }
    }
  } catch { /* */ }
  // protected-state check: exact content comparison against hashes captured
  // before the task (README.md dirty edit + operator-scratch.json + notes).
  const { createHash } = await import('node:crypto');
  const sha = (f) => { try { return createHash('sha256').update(fs.readFileSync(path.join(REPO, f))).digest('hex').slice(0, 16); } catch { return 'MISSING'; } };
  checks.dirty_preserved =
    sha('README.md') === (task.protectedState?.readme_sha ?? '') &&
    sha('operator-scratch.json') === (task.protectedState?.scratch_sha ?? '') &&
    fs.existsSync(path.join(REPO, 'OPERATOR-NOTES.txt'));
  const passed = Object.values(checks).filter(Boolean).length;
  results.push({ ...r, checks, checksPassed: passed, checksTotal: Object.keys(checks).length });
  console.log('   checks:', JSON.stringify(checks), `finished=${Boolean(r.finished)} turns=${r.turns} interventions=${r.interventions}`);
  fs.writeFileSync(OUT + '/work-battery.json', JSON.stringify(results, null, 1));
}
console.log('WORK BATTERY DONE ->', OUT + '/work-battery.json');
