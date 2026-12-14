// No-engine WORK visual acceptance. Real plan store, real goal execution and
// real files, with a scripted resident response. This is NOT a live-model proof.
// Usage: node scripts/verify-plan-mode-browser.mjs <E:\CipherScratch\plan-mode-live-browser-*>

import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { assertScratchPath } from './plan-live-contract.mjs';
import { assertPortFree } from './start-plan-mode-isolated.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const scratch = path.resolve(process.argv[2] || '');
assertScratchPath(scratch);
const home = path.join(scratch, 'home');
const missions = path.join(scratch, 'missions');
process.env.CIPHER_HOME = home;
process.env.CIPHER_MISSION_ROOT = missions;
process.env.COVERT_PORT = '1';
fs.mkdirSync(home, { recursive: true });
fs.mkdirSync(missions, { recursive: true });

const { createServer } = await import('../src/server.mjs?plan-browser-fixture');
const { HttpAccess } = await import('../src/http-access.mjs');
const goals = await import('../src/goals.mjs');
const store = await import('../src/plan/store.mjs');
const binding = await import('../src/plan/goal-binding.mjs');
const authority = await import('../src/authority.mjs');

const base = 'http://127.0.0.1:8799';
const artifactDir = path.join(ROOT, 'artifacts', path.basename(scratch));
fs.mkdirSync(artifactDir, { recursive: true });
const report = { scratch, model_execution: false, fixture: 'scripted-resident', captures: [], errors: [] };
const access = new HttpAccess();
const server = createServer({ access, port: 8799 });

async function capture(label, extra = []) {
  if (process.env.PLAN_BROWSER_HOLD === '1') {
    report.captures.push({ label, status: 0, skipped_for_mcp: true });
    return true;
  }
  const result = await new Promise((resolve) => {
    const child = spawn(process.execPath, [
      path.join(ROOT, 'scripts', 'capture-plan-mode-ui.mjs'), base, artifactDir, label, ...extra,
    ], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    let stderr = '';
    child.stderr.on('data', (chunk) => { stderr += String(chunk); });
    const timer = setTimeout(() => {
      child.kill();
      resolve({ status: 124, error: 'CAPTURE_TIMEOUT' });
    }, 120000);
    child.on('error', (error) => {
      clearTimeout(timer);
      resolve({ status: 1, error: error.message });
    });
    child.on('exit', (code) => {
      clearTimeout(timer);
      resolve({ status: code ?? 1, error: stderr.slice(-500) || null });
    });
  });
  report.captures.push({ label, status: result.status, error: result.error || null });
  return result.status === 0;
}

function step(id, file, text) {
  return {
    id, objective: `ACTIVE PLAN STEP ${id}: write ${file}`,
    depends_on: id === 'S1' ? [] : ['S1'],
    tools: [{ name: 'fs_write', args_summary: `only ${file}` }],
    verify: [`file contains: ${file} :: ${text}`],
    risks: ['wrong workspace'], rollback: 'retain prior bytes and the failure record',
  };
}

function reply(file, text) {
  return {
    available: true,
    reply: JSON.stringify({ tool: 'fs_write', args: { path: file, text } }),
    usage: { prompt_tokens: 10, completion_tokens: 4 },
    timings: { tokens_per_sec: 10, ttft_ms: 1, decode_ms: 10 },
    engine: { run_id: 'browser-fixture', build_id: 'scripted-resident', model: 'scripted-resident' },
  };
}

try {
  await assertPortFree(8799);
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(8799, '127.0.0.1', resolve);
  });
  const workspace = path.join(missions, 'browser-proof');
  fs.mkdirSync(workspace, { recursive: true });
  const goal = goals.createGoal({
    objective: 'Create two browser evidence files in order',
    acceptance: ['file contains: first.txt :: CIPHER_PLAN_S1', 'file contains: second.txt :: CIPHER_PLAN_S2'],
    workspace,
    operator_requested: true,
    budget: { max_steps: 4, max_tool_calls: 8, max_defers: 0 },
  });
  const plan = store.createRevision({
    goal,
    steps: [step('S1', 'first.txt', 'CIPHER_PLAN_S1'), step('S2', 'second.txt', 'CIPHER_PLAN_S2')],
    capabilities: [{ name: 'fs_write', class: 1, desc: 'Write a file' }, { name: 'fs_read', class: 0, desc: 'Read a file' }],
  });
  report.goal_id = goal.id;
  report.plan_id = plan.id;
  await capture('awaiting');
  await capture('modify', ['--modify']);

  binding.bindApprovedPlan({ goalId: goal.id, id: plan.id, expectedVersion: 1, by: 'operator' });
  authority.grant('fs_write', { scope: 'standing', by: 'operator', note: 'browser fixture scratch only' });
  let calls = 0;
  const chat = async () => {
    calls += 1;
    if (calls === 1) return reply(path.join(workspace, 'first.txt'), 'CIPHER_PLAN_S1');
    if (calls === 2) return { available: true, reply: 'First file written.' };
    if (calls === 3) return reply(path.join(workspace, 'second.txt'), 'CIPHER_PLAN_S2');
    return { available: true, reply: 'Second file written.' };
  };
  const result = await goals.runGoal(goal.id, { chat });
  report.goal = result;
  if (result.status !== 'done') throw new Error(`FIXTURE_EXECUTION_FAILED: ${result.stopped_reason}`);
  await capture('verified');
  await capture('verified-narrow', ['--narrow']);
  await capture('unavailable', ['--unavailable']);
  if (process.env.PLAN_BROWSER_HOLD === '1') {
    console.log(JSON.stringify({ ready: 'PLAN_BROWSER_FIXTURE_READY', base, scratch, goal_id: goal.id, plan_id: plan.id }));
    await new Promise(() => {});
  }
} catch (error) {
  report.errors.push(String(error?.stack || error?.message || error));
} finally {
  if (server.listening) await new Promise((resolve) => server.close(resolve));
  report.verdict = report.errors.length === 0 && report.captures.length === 5 && report.captures.every((entry) => entry.status === 0)
    ? 'PASS_WORK_BROWSER_FIXTURE' : 'FAIL_WORK_BROWSER_FIXTURE';
  fs.writeFileSync(path.join(artifactDir, 'report.json'), JSON.stringify(report, null, 2), 'utf8');
  console.log(JSON.stringify({ verdict: report.verdict, captures: report.captures, errors: report.errors, report: path.join(artifactDir, 'report.json') }, null, 2));
  process.exitCode = report.verdict.startsWith('PASS') ? 0 : 1;
}
