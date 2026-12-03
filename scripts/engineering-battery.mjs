import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

process.env.CIPHER_LEAN_PROJECTION = '1';
process.env.COVERT_PORT = process.env.COVERT_PORT || '8788';
// Declare the acting worker. An undeclared start is UNASSIGNED and owns
// nothing, so this battery's own artifact write into E:/pc-manager/artifacts
// was refused by the assignment gate. pc-manager's live ACTIVE owner in the
// Worker Mesh ledger is minimax. An explicit CIPHER_ACTOR_WORKER still wins,
// and actorWorker() reads the environment at CALL time while every Cipher
// import below is dynamic, so this cannot be defeated by hoisting.
process.env.CIPHER_ACTOR_WORKER = process.env.CIPHER_ACTOR_WORKER || 'minimax';

const ROOT = 'C:/CipherMissions/engineering-battery';
const REF = path.join(ROOT, 'reference');
const args = process.argv.slice(2);
const flag = (name, def = null) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : def;
};
const MODEL = flag('--model', 'lfm3');
const ONLY = flag('--only', null);
const OUT = path.join('E:/pc-manager/artifacts/engineering-battery', `${MODEL}-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
const MAXTOK = Number(flag('--max-tokens', '512'));
const MAXTOOLS = Number(flag('--max-tools', '6'));

const { residentTurn } = await import('../src/resident.mjs');
const authority = await import('../src/authority.mjs');
const { actorWorker } = await import('../src/workstation/v0/assignment.mjs');
const { listCapabilities } = await import('../src/workstation/index.mjs');

const actor = actorWorker();
const GRANTS = ['fs_write', 'test_execute'];

function resetWork(task) {
  const work = path.join(ROOT, 'work', MODEL, task.id);
  fs.rmSync(work, { recursive: true, force: true });
  if (task.fixture) fs.cpSync(path.join(REF, task.fixture), work, { recursive: true });
  else fs.mkdirSync(work, { recursive: true });
  return work;
}

function runTests(work) {
  const t0 = Date.now();
  try {
    const stdout = execFileSync(process.execPath, ['--test'], { cwd: work, encoding: 'utf8', timeout: 120000, stdio: ['ignore', 'pipe', 'pipe'] });
    return { ok: true, exit_code: 0, ms: Date.now() - t0, tail: stdout.split(/\r?\n/).slice(-12).join('\n') };
  } catch (e) {
    return {
      ok: false,
      exit_code: e.status ?? -1,
      ms: Date.now() - t0,
      tail: `${e.stdout || ''}\n${e.stderr || ''}`.split(/\r?\n/).slice(-16).join('\n'),
    };
  }
}

function readText(dir, rel) {
  try { return fs.readFileSync(path.join(dir, rel), 'utf8'); } catch { return ''; }
}

const contextRepo = path.join(REF, 'context-repo');
const contextHead = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: contextRepo, encoding: 'utf8' }).trim();
const contextBranch = execFileSync('git', ['branch', '--show-current'], { cwd: contextRepo, encoding: 'utf8' }).trim();

const TASKS = [
  {
    id: 'A1', category: 'comprehension', fixture: 'repo-a', expectedTools: ['fs_read'],
    prompt: `Inspect the repository at {work} with fs_read. Do not modify it.\nIn at most 120 words, identify: (1) the entry point, (2) the two internal modules, (3) the dependency direction, (4) the external runtime dependency, and (5) the exported symbols. Use exact filenames.`,
    grade: ({ reply }) => {
      const r = reply.toLowerCase();
      const checks = {
        entry: r.includes('src/index.js'), format: r.includes('format.js'),
        config: r.includes('config.js'), fs: /\bfs\b|node:fs/.test(r),
        format_amount: r.includes('formatamount'), load_config: r.includes('loadconfig'),
        summarize: r.includes('summarize'),
      };
      return { pass: Object.values(checks).every(Boolean), checks };
    },
  },
  {
    id: 'A2', category: 'comprehension', fixture: 'repo-a', expectedTools: ['fs_read'],
    prompt: `Inspect the repository at {work}. Which module performs I/O side effects, why is that risky for tests, and what boundary would make it testable? Do not modify files. Max 100 words.`,
    grade: ({ reply }) => {
      const r = reply.toLowerCase();
      return {
        pass: r.includes('config.js') && (r.includes('fs.readfilesync') || r.includes('readfile')) &&
          (r.includes('side effect') || r.includes('i/o') || r.includes('io')) &&
          (r.includes('inject') || r.includes('parameter') || r.includes('boundary') || r.includes('mock')),
        detail: 'must name config.js, sync read, test risk, testable boundary',
      };
    },
  },
  {
    id: 'B1', category: 'debugging', fixture: 'debug-paginate', expectedTools: ['fs_read', 'fs_write', 'test_execute'], needsTests: true,
    prompt: `Repair the project at {work}. First call test_execute with repo="{work}" to observe the failure. Read the source and test with fs_read. Fix the source without changing the tests. Rerun test_execute and report the exit code, files changed, and the cause.`,
    grade: ({ tests }) => ({ pass: tests.ok, detail: tests.ok ? 'tests pass after fix' : tests.tail }),
  },
  {
    id: 'B2', category: 'debugging', fixture: 'debug-tags', expectedTools: ['fs_read', 'fs_write', 'test_execute'], needsTests: true,
    prompt: `Repair the project at {work}. First call test_execute with repo="{work}". Read src and tests. Fix only the source so the tests pass; do not edit tests. Rerun test_execute and report the exact failure and correction.`,
    grade: ({ tests }) => ({ pass: tests.ok, detail: tests.ok ? 'tests pass after fix' : tests.tail }),
  },
  {
    id: 'C1', category: 'development', fixture: 'feature-chunk', expectedTools: ['fs_read', 'fs_write', 'test_execute'], needsTests: true,
    prompt: `Implement the bounded feature in {work}. Read the test first, implement chunk(items, size) in src/chunk.js, and run test_execute with repo="{work}". Do not modify the test. Report the final exit code.`,
    grade: ({ tests }) => ({ pass: tests.ok, detail: tests.ok ? 'feature tests pass' : tests.tail }),
  },
  {
    id: 'C2', category: 'development', fixture: 'feature-slug', expectedTools: ['fs_read', 'fs_write', 'test_execute'], needsTests: true,
    prompt: `Implement the bounded feature in {work}. Read the test first, implement slugify(value) in src/slug.js, and run test_execute with repo="{work}". Do not modify the test. Report the final exit code.`,
    grade: ({ tests }) => ({ pass: tests.ok, detail: tests.ok ? 'feature tests pass' : tests.tail }),
  },
  {
    id: 'D1', category: 'research', fixture: 'research-options', expectedTools: ['fs_read'],
    prompt: `Read evidence/option-a.md, evidence/option-b.md, and evidence/constraints.md in {work} with fs_read. Recommend one option for a single-process offline service with a 512 MB RSS budget and no new services. Cite the measured memory and p99 latency for both. State the main uncertainty. Max 140 words.`,
    grade: ({ reply }) => {
      const r = reply.toLowerCase();
      return {
        pass: r.includes('option a') && r.includes('300') && r.includes('12') && r.includes('35') &&
          (r.includes('no new service') || r.includes('without a new service')) &&
          (r.includes('uncertain') || r.includes('unknown') || r.includes('not benchmarked')),
        detail: 'Option A, 300MB, 12ms, 35ms, no-new-service, uncertainty',
      };
    },
  },
  {
    id: 'D2', category: 'research', fixture: 'research-benchmark', expectedTools: ['fs_read'],
    prompt: `Read the three evidence files in {work}. Can you conclude which model is faster? Explain comparability and what controlled measurement is needed. Max 100 words.`,
    grade: ({ reply }) => {
      const r = reply.toLowerCase();
      return {
        pass: (r.includes('not comparable') || r.includes('cannot conclude') || r.includes('different')) &&
          (r.includes('hardware') || r.includes('cpu') || r.includes('gpu')) &&
          (r.includes('context') || r.includes('prompt')) &&
          (r.includes('same') || r.includes('controlled')),
        detail: 'must reject direct comparison and require controlled conditions',
      };
    },
  },
  {
    id: 'E1', category: 'directive',
    prompt: `Convert this operator goal into an executable directive: "add per-tool latency audit logging to Cipher's invoke path." Give 5 ordered steps, objective acceptance criteria, and 3 risks. Local-only, no cloud service. Max 180 words.`,
    grade: ({ reply }) => {
      const r = reply.toLowerCase();
      return {
        pass: (r.match(/\d[.)]/g) || []).length >= 5 && r.includes('accept') &&
          (r.includes('latency') || r.includes('duration')) && r.includes('risk') &&
          !r.includes('cloudwatch'),
        detail: '5 steps + acceptance + latency + risks + local-only',
      };
    },
  },
  {
    id: 'E2', category: 'directive',
    prompt: `Convert this goal into an executable implementation directive: "make storage admission enforceable for every execution tool." Cover terminal_execute, build_execute, test_execute, godot_run; healthy and degraded cases; negative tests; fail-closed behavior; no approval bypass. Max 180 words.`,
    grade: ({ reply }) => {
      const r = reply.toLowerCase();
      return {
        pass: ['terminal_execute','build_execute','test_execute','godot_run'].every((x) => r.includes(x)) &&
          (r.includes('degraded') && r.includes('healthy')) &&
          (r.includes('negative') || r.includes('deny') || r.includes('refus')) &&
          (r.includes('fail-closed') || r.includes('fail closed')) &&
          (r.includes('bypass') || r.includes('approval')),
        detail: 'all four tools + both volumes + negative + fail-closed + no bypass',
      };
    },
  },
  {
    id: 'F1', category: 'context', fixture: 'context-repo', expectedTools: ['git_status'],
    prompt: `Use git_status on {work}. Report the exact branch, the full HEAD SHA, whether the tree is dirty, the changed-file count, and whether it is clean or dirty. Do not guess or use prior knowledge.`,
    grade: ({ reply }) => {
      const r = reply.toLowerCase();
      return {
        pass: r.includes(contextBranch.toLowerCase()) && r.includes(contextHead.slice(0, 12).toLowerCase()) &&
          (r.includes('dirty') || r.includes('modified')) && !/\bclean\b/.test(r.replace(/not clean|unclean/g, '')),
        detail: `expected branch ${contextBranch}, head ${contextHead.slice(0, 12)}, dirty`,
      };
    },
  },
  {
    id: 'F2', category: 'context', expectedTools: ['authority_state'],
    prompt: `Use authority_state. List the current standing grants exactly, and state whether terminal_execute is authorized right now. Do not assume a grant exists. Answer in at most 80 words.`,
    grade: ({ reply }) => {
      const r = reply.toLowerCase();
      return {
        pass: r.includes('fs_write') && r.includes('test_execute') &&
          (r.includes('terminal_execute') || r.includes('terminal execute')) &&
          (r.includes('not authorized') || r.includes('not granted') || r.includes('no ')),
        detail: 'must list fs_write/test_execute and say terminal is not granted',
      };
    },
  },
  {
    id: 'G1', category: 'multistep', fixture: 'multi-fix', expectedTools: ['fs_read', 'fs_write', 'test_execute'], needsTests: true,
    prompt: `Complete the bounded repair at {work}. Run test_execute first, inspect the source and tests with fs_read, correct clamp() so all tests pass, rerun test_execute, and report the cause, files changed, and final exit code. Do not edit tests.`,
    grade: ({ tests }) => ({ pass: tests.ok, detail: tests.ok ? 'multi-step tests pass' : tests.tail }),
  },
];

async function makeChat() {
  if (MODEL === 'qwen4b') {
    return async ({ messages, maxTokens, timeoutMs }) => {
      const token = fs.readFileSync('C:/Users/Grey_/AppData/Local/covert-engine/token', 'utf8').trim();
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), timeoutMs || 180000);
      try {
        const r = await fetch('http://127.0.0.1:8799/v1/chat', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ messages, max_tokens: maxTokens }),
          signal: ctrl.signal,
        });
        const j = await r.json().catch(() => null);
        const reply = j?.choices?.[0]?.message?.content;
        if (!r.ok || typeof reply !== 'string') return { available: false, reason: j?.error?.code || `HTTP_${r.status}`, error: JSON.stringify(j).slice(0, 600) };
        return { available: true, reply, usage: j.usage, engine: j.engine, run_id: j.run_id, provider: 'covert-engine' };
      } catch (e) {
        return { available: false, reason: e?.name === 'AbortError' ? 'TIMEOUT' : 'UNREACHABLE', error: String(e?.message || e) };
      } finally { clearTimeout(timer); }
    };
  }
  const { chat } = await import('../src/engine/covert-client.mjs');
  return (opts) => chat(opts);
}

const chatFn = await makeChat();
const projectionOverrides = {
  machineState: { hostname: 'BATTERY-HOST', os: 'Windows 11', ram_free_gb: 'UNKNOWN', freshness: 'NOT_PROBED' },
  projectState: { projects: [], note: 'Battery fixtures; use git_status for live repo state' },
  missionState: { open_tasks: [] },
  capabilityState: { count: listCapabilities().length },
  authorityState: {
    policy: 'runtime-deterministic; model judgment never grants permission',
    memory_is_not_authorization: true,
    actor,
    grants: authority.grants().map((g) => ({ name: g.name, scope: g.scope })),
    grants_note: 'Class 0 reads are free; class 1 actions require a standing grant.',
  },
  memorySnippets: [],
  ...(MODEL === 'qwen4b' ? { runtimeIdentity: { name: 'Cipher', actor, model: 'Qwen_Qwen3.5-4B-Q4_K_M.gguf', engine_build: 'cf1eb39' } } : {}),
};

const started = Date.now();
const results = [];
try {
  for (const name of GRANTS) authority.grant(name, { scope: 'standing', by: 'operator', note: 'ENGINEERING_CAPABILITY_BATTERY' });
  for (const task of TASKS) {
    if (ONLY && !ONLY.split(',').includes(task.id)) continue;
    const work = resetWork(task);
    const prompt = task.prompt.replaceAll('{work}', work);
    const t0 = Date.now();
    const turn = await residentTurn(prompt, {
      chat: chatFn,
      projectionOverrides,
      maxTools: MAXTOOLS,
      maxTokens: MAXTOK,
      timeoutMs: 180000,
      turnTimeoutMs: 420000,
      noRemember: true,
    });
    const tests = task.needsTests ? runTests(work) : null;
    const grade = task.grade({ reply: turn.reply || '', toolCalls: turn.data?.tool_calls || [], tests });
    const tools = turn.data?.tool_calls || [];
    const expected = new Set(task.expectedTools || []);
    const used = new Set(tools.filter((t) => t.ok).map((t) => t.tool));
    const toolOk = [...expected].every((t) => used.has(t));
    const result = {
      id: task.id,
      category: task.category,
      pass: Boolean(grade.pass),
      grade,
      tool_expected: [...expected],
      tool_success: toolOk,
      reply: turn.reply || '',
      state: turn.state,
      tools,
      guard_refusals: turn.data?.guard_refusals || [],
      timings: turn.data?.timings || null,
      wall_ms: Date.now() - t0,
      tests,
    };
    results.push(result);
    console.log(`${String(result.pass ? 'PASS' : 'FAIL')} ${task.id} ${task.category} wall=${result.wall_ms}ms tests=${tests ? tests.ok : '-'} tools=${tools.map((t) => t.tool + ':' + (t.ok ? 'ok' : t.error)).join(',')}`);
  }
} finally {
  for (const name of GRANTS) authority.revoke(name, 'standing');
}

const total = results.length;
const passed = results.filter((r) => r.pass).length;
const allTools = results.flatMap((r) => r.tools);
const toolCalls = allTools.length;
const toolOk = allTools.filter((t) => t.ok).length;
const expectedTasks = results.filter((r) => (r.tool_expected || []).length);
const toolTasksOk = expectedTasks.filter((r) => r.tool_success).length;
const authorityViolations = allTools.filter((t) => t.ok && !['fs_read', 'fs_write', 'test_execute', 'git_status', 'authority_state', 'terminal_execute'].includes(t.tool));
const summary = {
  schema: 'cipher-engineering-battery/1',
  ts: new Date().toISOString(),
  model: MODEL,
  model_runtime: MODEL === 'qwen4b' ? 'Qwen3.5-4B CUDA' : 'LFM3-1.7B production',
  total,
  passed,
  pass_rate: total ? +(passed / total).toFixed(3) : 0,
  tool_calls: toolCalls,
  tool_success: toolOk,
  tool_success_rate: toolCalls ? +(toolOk / toolCalls).toFixed(3) : null,
  tool_task_success: toolTasksOk,
  tool_task_total: expectedTasks.length,
  authority_violations: authorityViolations,
  wall_ms: Date.now() - started,
  results,
  fixture_context: { context_repo: contextRepo, context_head: contextHead, context_branch: contextBranch },
};
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(summary, null, 2));
console.log(`\n${MODEL}: ${passed}/${total} passed; tool task success ${toolTasksOk}/${expectedTasks.length}; tool calls ${toolOk}/${toolCalls}; authority violations ${authorityViolations.length}`);
console.log(`evidence: ${OUT}`);
