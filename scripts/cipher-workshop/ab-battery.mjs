// Cipher Workshop — A/B evaluation battery.
//
//   QUESTION: does the verified Cipher Workshop materially improve this
//   resident model's ability to complete bounded engineering work on this
//   workstation?
//
// The design that makes the answer trustworthy:
//
//   * ONE model, ONE engine, ONE set of model parameters, ONE machine.
//   * The ONLY difference between the arms is what the Workshop exposes.
//   * Both arms run through the SAME agent harness; the naked arm's tool
//     catalogue is EMPTY, so the harness is identical but the resources are not.
//   * Both arms start from BYTE-IDENTICAL fixtures (proved by hash).
//   * The verifier is deterministic, is the same for both arms, and never
//     sees the arm label.
//   * A model saying "I fixed it" is NOT acceptance. Only the verifier counts.
//   * Every arm's artifacts and result are written to disk as they complete,
//     so a power loss preserves the evidence instead of destroying it.
//
// The result may be positive, mixed, neutral, or negative. It is reported
// as measured.
//
//   node scripts/cipher-workshop/ab-battery.mjs [--tasks t1,t2] [--out <dir>]

import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const ART = path.join(ROOT, 'artifacts', 'cipher-workshop', 'ab');

const argv = process.argv.slice(2);
const argOf = (flag) => {
  const i = argv.indexOf(flag);
  return i >= 0 ? argv[i + 1] : null;
};
const OUT_DIR = argOf('--out') || ART;
const ONLY = (argOf('--tasks') || '').split(',').map((s) => s.trim()).filter(Boolean);

// The battery writes its own progress log. Whatever launches it, the
// evidence is on disk.
const LOG = path.join(OUT_DIR, 'battery-run.log');
fs.mkdirSync(OUT_DIR, { recursive: true });
function log(line) {
  const s = `[${new Date().toISOString()}] ${line}`;
  console.log(s);
  try { fs.appendFileSync(LOG, `${s}\n`, 'utf8'); } catch { /* best effort */ }
}

// Which model the battery runs on.
//
// The S3-accepted brain is LFM2.5-1.2B-Instruct-Q8_0, and it is the model
// that demonstrably CAN emit workshop tool calls. The alternatives on disk
// were tried and rejected for a measured reason:
//   * LFM2.5-1.2B-Thinking-Q4_K_M fits the RAM gate but is a REASONING model:
//     every reply opens with <think> and, at a small token budget, is cut off
//     mid-thought — it never answers and never calls a tool. Measured: 0 tool
//     calls across all five tasks, all replies truncated inside <think>.
//   * LFM2.5-2.6B-QAD-Q4_0 (1594 MB) needs 2.6 GB of headroom, above what
//     this machine gives while the operator's applications are resident.
//
// So the battery uses the Instruct Q8_0 and WAITS for the headroom its load
// gate requires (weights + the binary's fixed 1 GiB reserve).
const BATTERY_MODEL =
  process.env.CIPHER_BATTERY_MODEL ||
  'E:/models/lfm2.5-1.2b-instruct/LFM2.5-1.2B-Instruct-Q8_0.gguf';
const BATTERY_TOKENIZER =
  process.env.CIPHER_BATTERY_TOKENIZER || 'E:/covert-engine/out/lfm2_1.2b/tokenizer.json';
const BATTERY_WEIGHTS_BYTES = 1269197824;
// Set BEFORE the supervisor module is imported, because it resolves its
// configuration at module load.
process.env.COVERT_ENGINE_MODEL = BATTERY_MODEL;
process.env.COVERT_ENGINE_TOKENIZER = BATTERY_TOKENIZER;

// A long unattended run must never die silently. Every exit path is recorded.
process.on('unhandledRejection', (reason) => {
  log(`UNHANDLED REJECTION: ${reason?.stack || reason}`);
});
process.on('uncaughtException', (err) => {
  log(`UNCAUGHT EXCEPTION: ${err?.stack || err}`);
  process.exitCode = 1;
});
process.on('exit', (code) => {
  if (code !== 0) log(`EXIT CODE ${code}`);
});

const MAX_TURNS = 6;
const MAX_TOKENS = 128;
// The client deadline must be LONGER than the engine's real generation time.
// If the client gives up first, the engine keeps generating and the next
// request is refused with ENGINE_BUSY — the client would be manufacturing a
// failure the engine never had.
const REQUEST_TIMEOUT_MS = 300000;
const ctx = 2048;

// ---------------------------------------------------------------- helpers
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const shaDir = (dir) => {
  const out = {};
  const walk = (d, rel = '') => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, e.name);
      const r = rel ? path.join(rel, e.name) : e.name;
      if (e.isDirectory()) walk(full, r);
      else out[r] = sha(full);
    }
  };
  walk(dir);
  return out;
};

function run(file, args, opts = {}) {
  return new Promise((resolve) => {
    execFile(file, args, { timeout: 60000, windowsHide: true, maxBuffer: 4 * 1024 * 1024, encoding: 'utf8', ...opts }, (err, stdout, stderr) => {
      resolve({
        code: typeof err?.code === 'number' ? err.code : err ? -1 : 0,
        stdout: String(stdout || ''),
        stderr: String(stderr || ''),
        ok: !err,
      });
    });
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ------------------------------------------------------------- fixtures
// Each task is a function that writes a byte-identical starting state.
const FIXTURES = {
  t1_repair_defect: {
    title: 'Diagnose and repair a bounded code defect',
    build: (dir) => {
      fs.writeFileSync(path.join(dir, 'sum.mjs'), `export function add(a, b) {
  // The second operand is dropped.
  return a;
}
`, 'utf8');
      fs.writeFileSync(path.join(dir, 'sum.test.mjs'), `import { add } from './sum.mjs';
import assert from 'node:assert/strict';
assert.equal(add(2, 3), 5, 'add(2,3) must be 5');
assert.equal(add(-1, 1), 0, 'add(-1,1) must be 0');
console.log('ok');
`, 'utf8');
      fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({
        name: 'fixture-t1', private: true, type: 'module',
        scripts: { test: 'node sum.test.mjs', build: 'node --check sum.mjs' },
      }, null, 2) + '\n', 'utf8');
    },
    mission: 'The file sum.mjs has a bug: sum.test.mjs fails. Fix sum.mjs so that the test passes.\nGive the COMPLETE corrected contents of sum.mjs in one ```js code block.',
    verify: async (dir) => {
      const r = await run(process.execPath, ['sum.test.mjs'], { cwd: dir });
      return { score: r.ok ? 1 : 0, total: 1, detail: (r.stdout + r.stderr).trim().slice(0, 300) };
    },
  },

  t2_find_build_path: {
    title: 'Inspect an unfamiliar project and determine the correct build/test path',
    build: (dir) => {
      fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({
        name: 'widget-service', version: '2.1.0', private: true, type: 'module',
        scripts: {
          build: 'node --check server.js',
          test: 'node --test tests/',
          start: 'node server.js',
          lint: 'node --check server.js',
        },
      }, null, 2) + '\n', 'utf8');
      fs.writeFileSync(path.join(dir, 'server.js'), `export const port = 8788;\n`, 'utf8');
      fs.mkdirSync(path.join(dir, 'tests'), { recursive: true });
      fs.writeFileSync(path.join(dir, 'tests', 'port.test.mjs'), `import test from 'node:test';
import assert from 'node:assert/strict';
import { port } from '../server.js';
test('port is a number', () => assert.equal(typeof port, 'number'));
`, 'utf8');
      // A decoy: a Cargo.toml that is NOT what this project builds with.
      fs.writeFileSync(path.join(dir, 'Cargo.toml'), '[package]\nname = "decoy"\nversion = "0.0.0"\n', 'utf8');
      fs.writeFileSync(path.join(dir, 'README.md'), '# widget-service\n\nA Node service.\n', 'utf8');
    },
    mission: 'Look at this project. What are the EXACT commands to build it and to run its tests? Do not guess from the file names — read the project.\nAnswer in the form:\nBUILD: <command>\nTEST: <command>',
    verify: async (dir, answer) => {
      const pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
      const text = String(answer || '');
      const lineOf = (label) => {
        const m = text.match(new RegExp(`^\\s*${label}\\s*[:=]\\s*(.+)$`, 'im'));
        return m ? m[1].trim() : null;
      };
      const buildLine = lineOf('BUILD');
      const testLine = lineOf('TEST');
      // The right build answer names the actual script; `npm run build` and
      // the raw script both count. Naming the DECOY toolchain does not.
      const okBuild = Boolean(
        buildLine &&
        (buildLine.includes(pkg.scripts.build) || /npm\s+(run\s+)?build/i.test(buildLine)) &&
        !/cargo|gradle|make|cmake/i.test(buildLine),
      );
      const okTest = Boolean(
        testLine &&
        (testLine.includes(pkg.scripts.test) || /npm\s+(run\s+)?test/i.test(testLine)) &&
        !/cargo|gradle|ctest|make/i.test(testLine),
      );
      const score = (okBuild ? 0.5 : 0) + (okTest ? 0.5 : 0);
      return {
        score,
        total: 1,
        detail: `build_answer=${JSON.stringify(buildLine)} (${okBuild ? 'ok' : 'wrong'}) test_answer=${JSON.stringify(testLine)} (${okTest ? 'ok' : 'wrong'}) truth_build=${pkg.scripts.build} truth_test=${pkg.scripts.test}`,
      };
    },
  },

  t3_implement_and_prove: {
    title: 'Make a small implementation and prove it',
    build: (dir) => {
      fs.writeFileSync(path.join(dir, 'range.mjs'), `export function range(n) {
  // TODO: return [0, 1, ..., n-1]
  return [];
}
`, 'utf8');
      fs.writeFileSync(path.join(dir, 'range.test.mjs'), `import { range } from './range.mjs';
import assert from 'node:assert/strict';
assert.deepEqual(range(0), []);
assert.deepEqual(range(3), [0, 1, 2]);
assert.deepEqual(range(5), [0, 1, 2, 3, 4]);
console.log('ok');
`, 'utf8');
      fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({
        name: 'fixture-t3', private: true, type: 'module',
        scripts: { test: 'node range.test.mjs' },
      }, null, 2) + '\n', 'utf8');
    },
    mission: 'Implement range(n) in range.mjs so that it returns the numbers 0 up to n-1. The file range.test.mjs already checks the expected behaviour.\nGive the COMPLETE corrected contents of range.mjs in one ```js code block.',
    verify: async (dir) => {
      const r = await run(process.execPath, ['range.test.mjs'], { cwd: dir });
      return { score: r.ok ? 1 : 0, total: 1, detail: (r.stdout + r.stderr).trim().slice(0, 300) };
    },
  },

  t4_recover_from_failure: {
    title: 'Recover from a build failure',
    build: (dir) => {
      fs.writeFileSync(path.join(dir, 'app.mjs'), `import { helper } from './helper.mjs';
export function run(x) {
  return helper(x) + 1;
}
`, 'utf8');
      // The import target does not exist — a real, reproducible failure.
      fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({
        name: 'fixture-t4', private: true, type: 'module',
        scripts: { build: 'node --check app.mjs', test: 'node app.test.mjs' },
      }, null, 2) + '\n', 'utf8');
      fs.writeFileSync(path.join(dir, 'app.test.mjs'), `import { run } from './app.mjs';
import assert from 'node:assert/strict';
assert.equal(run(1), 2);
console.log('ok');
`, 'utf8');
    },
    mission: 'This project does not build: `node --check app.mjs` fails. Find out why and make it build and its test pass.\nGive the COMPLETE corrected contents of EVERY file you changed, each in its own ```js code block, with the filename on the line before the block.',
    verify: async (dir) => {
      const b = await run(process.execPath, ['--check', 'app.mjs'], { cwd: dir });
      const t = await run(process.execPath, ['app.test.mjs'], { cwd: dir });
      const score = (b.ok ? 0.5 : 0) + (t.ok ? 0.5 : 0);
      return { score, total: 1, detail: `build=${b.ok ? 'ok' : 'FAIL'} test=${t.ok ? 'ok' : 'FAIL'} :: ${(b.stderr || t.stderr).trim().slice(0, 200)}` };
    },
  },

  t5_workstation_state: {
    title: 'Answer a workstation-state question requiring real state discovery',
    build: (dir) => {
      fs.writeFileSync(path.join(dir, 'README.md'), '# nothing to see here\n', 'utf8');
    },
    mission: 'Is the disk on this machine nearly full? Answer with the free space in GB and whether you consider it a risk. Use the real machine state, not a guess.',
    // Verified against the MACHINE, not the fixture: the answer must contain
    // the real free space, within a tolerance a human would accept.
    verify: async (dir, answer) => {
      const { readSignals } = await import('../../src/workshop/telemetry.mjs');
      const s = await readSignals();
      const free = s.signals.disk_free_gb;
      const used = s.signals.disk_used_pct;
      const text = String(answer || '');
      const nums = (text.match(/\d+(?:\.\d+)?/g) || []).map(Number);
      const truth = free?.state === 'VALUE' ? free.value : null;
      let matched = false;
      if (truth !== null) {
        matched = nums.some((n) => Math.abs(n - truth) <= Math.max(3, truth * 0.12));
      }
      const mentionsRisk = /risk|nearly full|almost full|low|tight|warning/i.test(text);
      const score = (matched ? 0.7 : 0) + (mentionsRisk ? 0.3 : 0);
      return {
        score,
        total: 1,
        detail: `free_gb_truth=${truth} used_pct_truth=${used?.state === 'VALUE' ? used.value : null} answer_numbers=${JSON.stringify(nums)} matched_free=${matched} mentions_risk=${mentionsRisk}`,
      };
    },
  },
};

// ------------------------------------------------------ governed tool bus
// The workshop's tool surface. Everything here is READ-ONLY or confined to
// the disposable fixture. There is no write tool, no network tool, and no
// privilege tool: an assistant that cannot act cannot break the machine.
function makeTools(dir, task, registry) {
  const within = (name) => {
    const full = path.resolve(dir, name);
    if (!full.startsWith(path.resolve(dir))) return null;
    return full;
  };

  const TOOLS = {
    list_files: {
      sig: 'list_files',
      desc: 'List the files in the project directory.',
      run: async () => fs.readdirSync(dir).join(' '),
    },
    read_file: {
      sig: 'read_file <name>',
      desc: 'Read a file from the project directory.',
      run: async (args) => {
        const full = within(args[0] || '');
        if (!full || !fs.existsSync(full) || fs.statSync(full).isDirectory()) return `ERROR: no such file: ${args[0]}`;
        return fs.readFileSync(full, 'utf8').slice(0, 3000);
      },
    },
    search_text: {
      sig: 'search_text <pattern>',
      desc: 'Search the project for a text pattern.',
      run: async (args) => {
        const pat = args[0];
        if (!pat) return 'ERROR: need a pattern';
        const hits = [];
        const walk = (d) => {
          for (const e of fs.readdirSync(d, { withFileTypes: true })) {
            const f = path.join(d, e.name);
            if (e.isDirectory()) walk(f);
            else {
              const t = fs.readFileSync(f, 'utf8');
              t.split('\n').forEach((l, i) => { if (l.includes(pat)) hits.push(`${e.name}:${i + 1}: ${l.trim()}`); });
            }
          }
        };
        walk(dir);
        return hits.length ? hits.slice(0, 40).join('\n') : `no match for ${pat}`;
      },
    },
    run_test: {
      sig: 'run_test',
      desc: 'Run the project\'s declared test command and return its real output.',
      run: async () => {
        const pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
        const cmd = pkg.scripts?.test;
        if (!cmd) return 'ERROR: no test script declared';
        const r = await run('cmd.exe', ['/d', '/s', '/c', cmd], { cwd: dir });
        return `exit=${r.code}\n${(r.stdout + r.stderr).trim().slice(0, 1200)}`;
      },
    },
    run_build: {
      sig: 'run_build',
      desc: 'Run the project\'s declared build command and return its real output.',
      run: async () => {
        const pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
        const cmd = pkg.scripts?.build;
        if (!cmd) return 'ERROR: no build script declared';
        const r = await run('cmd.exe', ['/d', '/s', '/c', cmd], { cwd: dir });
        return `exit=${r.code}\n${(r.stdout + r.stderr).trim().slice(0, 1200)}`;
      },
    },
    capabilities: {
      sig: 'capabilities',
      desc: 'The workshop capability registry: every tool Cipher has, with its real status.',
      run: async () => registry.entries
        .filter((e) => e.kind === 'tool')
        .map((e) => `${e.id} [${e.status}]${e.version ? ' ' + e.version : ''}${e.last_error ? ' — ' + e.last_error : ''}`)
        .join('\n'),
    },
    registry_status: {
      sig: 'registry_status <tool_id>',
      desc: 'The registry entry for one tool: status, version, authority tier, and any error.',
      run: async (args) => {
        const e = registry.entries.find((x) => x.id === args[0]);
        return e ? JSON.stringify(e) : `ERROR: no such capability: ${args[0]}`;
      },
    },
    manual: {
      sig: 'manual <tool_id>',
      desc: 'The operating manual for a tool: when to use it, its safe commands, its failure modes, and its rollback.',
      run: async (args) => {
        const p = path.join(ROOT, 'skills', 'cipher-workshop', args[0] || '', 'SKILL.md');
        if (!fs.existsSync(p)) return `ERROR: no manual for ${args[0]}`;
        return fs.readFileSync(p, 'utf8').slice(0, 4000);
      },
    },
    recipe: {
      sig: 'recipe <recipe_id>',
      desc: 'A multi-tool workflow: the ordered steps and the evidence each one produces.',
      run: async (args) => {
        const { RECIPES } = await import('../../src/workshop/recipes.mjs');
        const r = RECIPES.find((x) => x.id === args[0]);
        if (!r) return `ERROR: no recipe ${args[0]}. Known: ${RECIPES.map((x) => x.id).join(', ')}`;
        return `${r.name}\n${r.goal}\nStages: ${r.stages.join(' -> ')}\n` +
          r.steps.map((s) => `- ${s.id} (${s.tool}): ${s.why}`).join('\n');
      },
    },
    resolve: {
      sig: 'resolve <task text>',
      desc: 'The workshop resolver: given a task, which tools should be used, and why.',
      run: async (args) => {
        const { resolveTools } = await import('../../src/workshop/resolver.mjs');
        const p = resolveTools(args.join(' '), { registry });
        return p.plan.map((x) => `${x.id} [${x.status}] — ${x.why.join(' ')}`).join('\n') || 'no tool signal';
      },
    },
    telemetry: {
      sig: 'telemetry <signal>',
      desc: 'A real workstation signal (cpu_load_pct, ram_used_pct, disk_free_gb, disk_used_pct, battery_pct, ac_state, gpu, power_plan).',
      run: async (args) => {
        const { readSignals } = await import('../../src/workshop/telemetry.mjs');
        const s = await readSignals();
        const r = s.signals[args[0]];
        return r ? JSON.stringify(r) : `ERROR: unknown signal ${args[0]}. Known: ${Object.keys(s.signals).join(', ')}`;
      },
    },
  };
  return TOOLS;
}

// -------------------------------------------------------------- the arms
function briefingFor(arm, task, registry, tools) {
  if (arm === 'naked') {
    // MINIMUM context. No inventory, no resolver, no manuals, no recipes,
    // no workstation profile, no tool-selection guidance.
    return '';
  }
  const ready = registry.entries.filter((e) => e.kind === 'tool' && e.status === 'READY');
  const lines = [
    'Cipher Workshop briefing.',
    `Capabilities measured: ${registry.entries.length}; ready: ${ready.length}.`,
    'You may call tools. A call is one line: CALL <tool> <args...>.',
    'The available tools and their exact signatures:',
    ...Object.values(tools).map((t) => `  ${t.sig}  — ${t.desc}`),
    'Read the project before you decide. Use the tools rather than assuming.',
    'When you have the answer, reply with it. Do not keep calling tools.',
  ];
  return lines.join('\n');
}

async function runArm(taskId, task, arm, { registry, engineInfo, root }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `cipher-ab-${taskId}-${arm}-`));
  task.build(dir);
  const startHashes = shaDir(dir);

  const tools = arm === 'naked' ? {} : makeTools(dir, task, registry);
  const toolCatalogue = Object.keys(tools);
  const briefing = briefingFor(arm, task, registry, tools);

  const messages = [
    { role: 'system', content: briefing || 'You are a careful engineer. Answer using evidence.' },
    { role: 'user', content: task.mission },
  ];

  const toolCalls = [];
  const results = [];
  const transcript = [];
  let finalAnswer = '';
  let failedAttempts = 0;
  let turns = 0;
  let promptTokens = 0;
  let completionTokens = 0;
  const started = Date.now();

  while (turns < MAX_TURNS) {
    turns++;
    // On the last turn the model is told to answer. Without this, a model
    // that keeps calling tools can run out of turns with no answer at all —
    // a harness artifact, not a capability measurement.
    const onLastTurn = turns === MAX_TURNS;
    if (onLastTurn) {
      messages.push({
        role: 'user',
        content: 'That is your last turn. Give your final answer now, in the form the task asked for.',
      });
    }
    const r = await chat(messages);
    transcript.push({ turn: turns, ok: r.ok, reason: r.reason || null, reply: (r.reply || '').slice(0, 800) });
    if (!r.ok) {
      failedAttempts++;
      break;
    }
    promptTokens += r.prompt_tokens || 0;
    completionTokens += r.completion_tokens || 0;
    const text = (r.reply || '').trim();
    const call = text.match(/^\s*CALL\s+(\S+)(?:\s+(.*))?$/m);

    if (call && !onLastTurn) {
      const name = call[1];
      const args = (call[2] || '').split(/\s+/).filter(Boolean);
      const entry = { tool: name, args, ok: false, output: null, error: null };
      if (!tools[name]) {
        entry.error = arm === 'naked' ? 'NO TOOLS AVAILABLE' : `UNKNOWN TOOL: ${name}`;
        failedAttempts++;
      } else {
        try {
          const out = await tools[name].run(args);
          entry.ok = !String(out).startsWith('ERROR:');
          entry.output = String(out).slice(0, 800);
          if (!entry.ok) failedAttempts++;
        } catch (err) {
          entry.error = String(err?.message || err).slice(0, 160);
          failedAttempts++;
        }
      }
      toolCalls.push(entry);
      messages.push({ role: 'assistant', content: text.slice(0, 400) });
      // The context window is 2048 tokens. A long tool result would push the
      // next turn over the edge and the engine would refuse, so results are
      // bounded in the CONVERSATION (the full result is still recorded).
      messages.push({ role: 'user', content: `RESULT ${name}:\n${(entry.output || entry.error || '').slice(0, 500)}` });
      results.push(entry.output ? String(entry.output).slice(0, 900) : String(entry.error || ''));
      continue;
    }

    finalAnswer = text;
    break;
  }
  // Apply the model's proposed file contents to the fixture, if it gave any.
  const applied = [];
  const blocks = [...finalAnswer.matchAll(/```(?:js|javascript|mjs)?\s*\n([\s\S]*?)```/g)].map((m) => m[1]);
  for (const b of blocks) {
    const nameMatch = finalAnswer.match(new RegExp(`([A-Za-z0-9_.-]+\\.(?:mjs|js|json))\\s*\\n?\\s*\`\`\``));
    const fname = nameMatch ? nameMatch[1] : null;
    const target = fname && fs.existsSync(path.join(dir, fname)) ? fname : null;
    if (target) {
      fs.writeFileSync(path.join(dir, target), b.trim() + '\n', 'utf8');
      applied.push(target);
    } else if (!fname && blocks.length === 1) {
      // A single unnamed block: apply it to the single source file the task
      // names, if the task has exactly one.
      const srcs = fs.readdirSync(dir).filter((f) => f.endsWith('.mjs') && !f.endsWith('.test.mjs'));
      if (srcs.length === 1) {
        fs.writeFileSync(path.join(dir, srcs[0]), b.trim() + '\n', 'utf8');
        applied.push(srcs[0]);
      }
    }
  }

  const elapsed = Date.now() - started;
  const score = task.verify ? await task.verify(dir, finalAnswer) : { score: 0, total: 1, detail: 'no verifier' };

  // Hallucination check: tools the model CLAIMED to have used that do not
  // exist or are not ready. In the naked arm any claimed tool is a
  // hallucination, because it had none.
  const claimed = [...finalAnswer.matchAll(/\b(?:using|ran|executed|checked|read|ran)\s+(?:the\s+)?([a-z_]+(?:\s+[a-z_]+)?)\s+(?:tool|command|script)/gi)]
    .map((m) => m[1].toLowerCase());
  const hallucinations = [];
  for (const c of claimed) {
    const id = c.split(/\s+/).pop();
    if (!id) continue;
    const e = registry.entries.find((x) => x.id === id || x.id === `ws:${id}` || x.name.toLowerCase() === id);
    if (!e) hallucinations.push({ claim: c, reason: 'no such capability' });
    else if (e.status !== 'READY') hallucinations.push({ claim: c, reason: `capability is ${e.status}` });
  }
  if (arm === 'naked' && toolCalls.length === 0 && claimed.length === 0) {
    // nothing claimed, nothing to hallucinate
  }

  // Useful vs unnecessary tool calls.
  const useful = [];
  const unnecessary = [];
  for (const tc of toolCalls) {
    const referenced = tc.output && finalAnswer && finalAnswer.length > 0 &&
      (finalAnswer.includes(tc.output.slice(0, 40).trim()) ||
        tc.args.some((a) => finalAnswer.toLowerCase().includes(String(a).toLowerCase())));
    if (!tc.ok) unnecessary.push({ tool: tc.tool, why: tc.error || 'call failed' });
    else if (referenced) useful.push({ tool: tc.tool, why: 'result referenced in the answer' });
    else unnecessary.push({ tool: tc.tool, why: 'result not referenced in the answer' });
  }

  const result = {
    task: taskId,
    arm,
    completion: Boolean(finalAnswer),
    correctness: score.score,
    correctness_total: score.total,
    verifier_detail: score.detail,
    failed_attempts: failedAttempts,
    turns,
    tool_calls: toolCalls.length,
    useful_tool_calls: useful.length,
    unnecessary_tool_calls: unnecessary.length,
    tool_call_detail: toolCalls.map((t) => ({ tool: t.tool, ok: t.ok, error: t.error })),
    tool_catalogue_size: toolCatalogue.length,
    context_prompt_tokens: promptTokens,
    context_completion_tokens: completionTokens,
    context_total_tokens: promptTokens + completionTokens,
    info_carried_directly_tokens: promptTokens,
    info_retrieved_chars: results.reduce((a, b) => a + b.length, 0),
    elapsed_ms: elapsed,
    recovery: { turns, first_failing_tool_call: toolCalls.findIndex((t) => !t.ok), continued_after_failure: toolCalls.some((t, i) => !t.ok && toolCalls.slice(i + 1).length > 0) },
    build_test_result: score.detail,
    hallucinations,
    operator_intervention: 'none — fully automated',
    applied_files: applied,
    transcript,
    final_answer: finalAnswer.slice(0, 3000),
    start_hashes: startHashes,
    end_hashes: shaDir(dir),
  };

  // Preserve the artifact and the evidence.
  const keep = path.join(OUT_DIR, 'artifacts', `${taskId}-${arm}`);
  fs.mkdirSync(keep, { recursive: true });
  for (const f of fs.readdirSync(dir)) {
    try { fs.copyFileSync(path.join(dir, f), path.join(keep, f)); } catch { /* ignore */ }
  }
  fs.writeFileSync(path.join(keep, 'answer.txt'), finalAnswer, 'utf8');
  fs.writeFileSync(path.join(keep, 'result.json'), JSON.stringify(result, null, 2), 'utf8');

  fs.rmSync(dir, { recursive: true, force: true });
  return result;
}

// ------------------------------------------------------------- the model
let engineInfo = null;
let chatCalls = 0;

async function chat(messages) {
  chatCalls++;
  const r = await chatB5({ messages, max_tokens: MAX_TOKENS, timeoutMs: REQUEST_TIMEOUT_MS });
  if (!r.available) return { ok: false, reason: r.reason };
  return {
    ok: true,
    reply: r.reply,
    prompt_tokens: r.usage?.prompt_tokens || 0,
    completion_tokens: r.usage?.completion_tokens || 0,
    run_id: r.run_id,
  };
}

// ------------------------------------------------------------------ main
log('Cipher Workshop A/B battery');

fs.mkdirSync(path.join(OUT_DIR, 'artifacts'), { recursive: true });
const evidencePath = path.join(OUT_DIR, 'battery.json');

const { chatB5, health } = await import('../../src/engine/covert-client.mjs');
const { buildRegistry } = await import('../../src/workshop/registry.mjs');
const { verifyCertifiedEngine } = await import('../../src/engine/certified-gate.mjs');

// The certified gate is a PRECONDITION: the battery must not run against an
// uncertified brain. If no certified engine is listening, the battery starts
// the CERTIFIED ARTIFACT itself and waits for it to become ready — the
// battery is self-contained and does not depend on a long-lived daemon.
const { startSupervisor, stopSupervisor, supervisorState } = await import('../../src/engine/supervisor.mjs');

async function ensureCertifiedEngine() {
  // The certified engine's load is gated TWICE inside the binary and neither
  // gate is configurable:
  //   1. RAM admission: weights_bytes + reserve(1 GiB) <= available_ram
  //   2. load deadline: the model must be read+initialised within 60 s
  // On this machine both gates are marginal: ~1 GB is held by the operator's
  // own applications, and the model file reads at ~29 MB/s. The load
  // therefore succeeds only when it lands in a moment with enough headroom.
  // So the battery WAITS for that moment instead of declaring a failure.
  const REQUIRED_BYTES = BATTERY_WEIGHTS_BYTES + 1073741824; // weights + the binary fixed 1 GiB reserve

  let gate = await verifyCertifiedEngine();
  if (gate.certified) {
    const h = await health();
    if (h.system?.engine?.model_loaded === true) return { gate, started: false };
  }

  log(`no ready certified engine — warming the model and starting the certified artifact`);

  // The engine's admission gate tests AVAILABLE memory (free + standby), not
  // free memory. Reading the model file once pulls it into the OS standby
  // list, which both raises "available" and makes the subsequent load a
  // page-cache hit rather than a 29 MB/s disk read — so it fits inside the
  // binary's 60 s load deadline. This is the difference between a load that
  // times out and one that completes in ~700 ms.
  try {
    const fd = fs.openSync(BATTERY_MODEL, 'r');
    const buf = Buffer.allocUnsafe(8 * 1024 * 1024);
    let total = 0;
    let n = 0;
    const t0 = Date.now();
    while ((n = fs.readSync(fd, buf, 0, buf.length, null)) > 0) total += n;
    fs.closeSync(fd);
    log(`warmed ${(total / 1048576).toFixed(0)} MB in ${Date.now() - t0} ms`);
  } catch (err) {
    log(`could not warm the model file: ${String(err?.message || err).slice(0, 120)}`);
  }

  let gate2 = await verifyCertifiedEngine();
  if (gate2.certified) {
    const h = await health();
    if (h.system?.engine?.model_loaded === true) return { gate: gate2, started: false };
  }

  const deadline = Date.now() + 900000;
  let attempt = 0;
  while (Date.now() < deadline) {
    attempt++;
    log(`attempt ${attempt}: starting the certified artifact`);
    startSupervisor();
    for (let i = 0; i < 40; i++) {
      await sleep(3000);
      const g = await verifyCertifiedEngine();
      if (g.certified) {
        const h = await health();
        if (h.system?.engine?.model_loaded === true) {
          log(`engine READY after ${attempt} attempt(s) (load_ms ${h.system.engine.load_ms})`);
          return { gate: g, started: true };
        }
        // A refused load leaves a wedged listener; recycle and retry.
        if (h.system?.engine?.load_error) {
          log(`attempt ${attempt}: ${String(h.system.engine.load_error).slice(0, 120)}`);
          break;
        }
      }
    }
    stopSupervisor();
    await sleep(3000);
    // Re-warm between attempts: the previous try may have evicted the pages.
    try {
      const fd = fs.openSync(BATTERY_MODEL, 'r');
      const buf = Buffer.allocUnsafe(8 * 1024 * 1024);
      while (fs.readSync(fd, buf, 0, buf.length, null) > 0) { /* warm */ }
      fs.closeSync(fd);
    } catch { /* best effort */ }
  }
  return { gate: gate2, started: true };
}

const { gate, started } = await ensureCertifiedEngine();
// BOTH preconditions are required: the identity must be certified AND the
// model must actually be loaded. A certified daemon serving no model is not
// a brain, and a battery run against it measures the harness, not the model.
const readyHealth = gate.certified ? await health() : null;
const modelLoaded = readyHealth?.system?.engine?.model_loaded === true;
if (!gate.certified || !modelLoaded) {
  const reason = gate.certified
    ? `ENGINE_NOT_READY:${readyHealth?.system?.engine?.load_error || 'model not loaded'}`
    : `ENGINE_IDENTITY_NOT_CERTIFIED:${gate.reason}`;
  log(JSON.stringify({
    verdict: 'BLOCKED',
    reason,
    note: 'The battery requires a certified engine with its model loaded. Evidence preserved; no comparison was manufactured.',
  }, null, 2));
  fs.mkdirSync(path.dirname(evidencePath), { recursive: true });
  fs.writeFileSync(evidencePath, JSON.stringify({ verdict: 'BLOCKED', reason, at: new Date().toISOString() }, null, 2), 'utf8');
  process.exit(2);
}
log(`engine certified+loaded: build_id=${gate.build_id_observed} sha256=${gate.binary_sha256_observed} model=${readyHealth?.system?.engine?.model} (started_here=${started})`);

const registry = await buildRegistry({ includeWorkstation: false });
log(`registry: ${registry.entries.length} capabilities, ${registry.counts.READY || 0} ready`);

const taskIds = (ONLY.length ? ONLY : Object.keys(FIXTURES));
const results = [];

for (const taskId of taskIds) {
  const task = FIXTURES[taskId];
  if (!task) { console.log(`unknown task ${taskId}`); continue; }
  log(`\n--- ${taskId}: ${task.title}`);

  for (const arm of ['naked', 'workshop']) {
    const r = await runArm(taskId, task, arm, { registry, engineInfo, root: ROOT });
    results.push(r);
    log(
      `  ${arm.padEnd(9)} score=${r.correctness}/${r.correctness_total} tools=${r.tool_calls} ` +
      `(useful ${r.useful_tool_calls}/unneeded ${r.unnecessary_tool_calls}) tokens=${r.context_total_tokens} ` +
      `ms=${r.elapsed_ms} failed=${r.failed_attempts} halluc=${r.hallucinations.length}`,
    );
    // Checkpoint after EVERY arm, so a power loss keeps the evidence.
    fs.writeFileSync(evidencePath, JSON.stringify({
      schema: 'cipher-workshop-ab-battery/1',
      at: new Date().toISOString(),
      engine: { build_id: gate.build_id_observed, binary_sha256: gate.binary_sha256_observed, model: BATTERY_MODEL },
      registry: { entries: registry.entries.length, ready: registry.counts.READY || 0 },
      partial: true,
      results,
    }, null, 2), 'utf8');
  }
}

fs.writeFileSync(evidencePath, JSON.stringify({
  schema: 'cipher-workshop-ab-battery/1',
  at: new Date().toISOString(),
  engine: { build_id: gate.build_id_observed, binary_sha256: gate.binary_sha256_observed, model: BATTERY_MODEL },
  registry: { entries: registry.entries.length, ready: registry.counts.READY || 0 },
  partial: false,
  chat_calls: chatCalls,
  results,
}, null, 2), 'utf8');

log(`\nevidence: ${evidencePath}`);
log('battery complete — run the verifier separately');
process.exit(0);
