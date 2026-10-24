import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Workshop recipes.
//
// A recipe is a multi-tool workflow expressed as ordered, verifiable steps.
// It is closer to how experienced developers actually work than a single
// tool call is.
//
// Every step declares:
//   - the tool it uses (which must be present in the registry to run)
//   - what evidence it produces
//   - whether it may MUTATE (and if so, under which authority tier)
//   - how a failure is diagnosed rather than guessed at
//
// A recipe RUNS. It is not a document. `runRecipe` executes the steps in
// order, stops at the first genuine failure, and returns the evidence.

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');

export const RECIPES = [
  {
    id: 'website_repair',
    name: 'Website repair',
    goal: 'A web change is only done when a real browser proves it.',
    triggers: /\b(website|web app|page|frontend|ui|css|layout|responsive|a11y)\b/i,
    stages: ['DISCOVERY', 'BUILD', 'VERIFY', 'REVIEW', 'SHIP'],
    steps: [
      { id: 'checkpoint', tool: 'git', action: 'checkpoint', mutates: true, tier: 2, evidence: 'commit sha or "clean tree"', why: 'Never debug on top of unknown changes.' },
      { id: 'build', tool: 'npm', action: 'build', mutates: true, tier: 2, evidence: 'exit code + build output tail', why: 'A build failure is the first real evidence, not a code read.' },
      { id: 'serve', tool: 'node', action: 'serve', mutates: false, tier: 1, evidence: 'listening port', why: 'The page must actually be served to be inspected.' },
      { id: 'render', tool: 'playwright', action: 'render', mutates: false, tier: 1, evidence: 'screenshot + console log + network log', why: 'A real browser is the only thing that knows how it looks.' },
      { id: 'assert', tool: 'playwright', action: 'assert', mutates: false, tier: 1, evidence: 'pass/fail per assertion', why: 'Beautiful is a claim; an assertion is a fact.' },
      { id: 'review', tool: 'git', action: 'diff', mutates: false, tier: 0, evidence: 'diff stat + patch', why: 'Review the actual change, not the intention.' },
      { id: 'receipt', tool: 'git', action: 'receipt', mutates: false, tier: 0, evidence: 'mission receipt', why: 'No claim without a receipt.' },
    ],
  },
  {
    id: 'bug_diagnosis',
    name: 'Bug diagnosis',
    goal: 'Find the smallest true cause, and prove it.',
    triggers: /\b(bug|crash|exception|fails|broken|regression|not working|error)\b/i,
    stages: ['DISCOVERY', 'RESEARCH', 'BUILD', 'VERIFY', 'REVIEW'],
    steps: [
      { id: 'reproduce', tool: 'npm', action: 'reproduce', mutates: false, tier: 1, evidence: 'failing command + exit code + output', why: 'A bug that cannot be reproduced cannot be fixed.' },
      { id: 'logs', tool: 'powershell', action: 'logs', mutates: false, tier: 0, evidence: 'recent events / process state', why: 'Logs beat recollection.' },
      { id: 'isolate', tool: 'git', action: 'diff', mutates: false, tier: 0, evidence: 'last-change delta', why: 'What changed before it broke?' },
      { id: 'fix', tool: 'node', action: 'edit', mutates: true, tier: 2, evidence: 'patch + checksum', why: 'The smallest fix that explains the evidence.' },
      { id: 'regress', tool: 'npm', action: 'test', mutates: false, tier: 1, evidence: 'test summary', why: 'The fix must not break what worked.' },
      { id: 'receipt', tool: 'git', action: 'receipt', mutates: false, tier: 0, evidence: 'mission receipt', why: 'The receipt carries the evidence, not the story.' },
    ],
  },
  {
    id: 'android_acceptance',
    name: 'Android acceptance',
    goal: 'The app is proven on a real device, not assumed from a build.',
    triggers: /\b(android|apk|device|tablet|logcat|gradle)\b/i,
    stages: ['DISCOVERY', 'BUILD', 'VERIFY', 'ACCEPT'],
    steps: [
      { id: 'devices', tool: 'adb', action: 'devices', mutates: false, tier: 0, evidence: 'device list + state', why: 'No device means no acceptance.' },
      { id: 'build', tool: 'sdkmanager', action: 'build', mutates: true, tier: 2, evidence: 'apk path + hash', why: 'A reproducible artifact with an identity.' },
      { id: 'install', tool: 'adb', action: 'install', mutates: true, tier: 2, evidence: 'install exit code', why: 'The artifact must reach the device.' },
      { id: 'launch', tool: 'adb', action: 'shell', mutates: true, tier: 2, evidence: 'activity start + pid', why: 'Proof of launch.' },
      { id: 'logcat', tool: 'adb', action: 'logcat', mutates: false, tier: 0, evidence: 'log tail + crash markers', why: 'The device tells you what actually happened.' },
      { id: 'screenshot', tool: 'adb', action: 'screenshot', mutates: false, tier: 0, evidence: 'image bytes + dimensions', why: 'Visual proof.' },
      { id: 'receipt', tool: 'adb', action: 'receipt', mutates: false, tier: 0, evidence: 'mission receipt', why: 'Acceptance is a record, not an impression.' },
    ],
  },
  {
    id: 'performance',
    name: 'Performance comparison',
    goal: 'One change, one measurement, one honest comparison.',
    triggers: /\b(slow|performance|latency|optimi[sz]e|throughput|faster|profil)\b/i,
    stages: ['DISCOVERY', 'RESEARCH', 'BUILD', 'VERIFY'],
    steps: [
      { id: 'baseline', tool: 'typeperf', action: 'baseline', mutates: false, tier: 0, evidence: 'counter samples', why: 'No baseline, no claim.' },
      { id: 'hypothesis', tool: 'git', action: 'inspect', mutates: false, tier: 0, evidence: 'one named hypothesis', why: 'Change one thing.' },
      { id: 'change', tool: 'node', action: 'edit', mutates: true, tier: 2, evidence: 'patch', why: 'The single change under test.' },
      { id: 'remeasure', tool: 'typeperf', action: 'baseline', mutates: false, tier: 0, evidence: 'counter samples', why: 'Identical workload, identical method.' },
      { id: 'compare', tool: 'node', action: 'compare', mutates: false, tier: 0, evidence: 'before/after table', why: 'Compare like with like.' },
    ],
  },
  {
    id: 'dependency_update',
    name: 'Dependency update',
    goal: 'One dependency, one boundary, verified or rolled back.',
    triggers: /\b(upgrad|dependenc|bump|update .*version|outdated|security advis)\b/i,
    stages: ['DISCOVERY', 'RESEARCH', 'BUILD', 'VERIFY', 'REVIEW'],
    steps: [
      { id: 'inventory', tool: 'npm', action: 'outdated', mutates: false, tier: 0, evidence: 'current vs latest table', why: 'Know what you are changing.' },
      { id: 'changelog', tool: 'curl', action: 'fetch', mutates: false, tier: 1, evidence: 'release notes excerpt', why: 'Read the changelog, not the semver bump.' },
      { id: 'update', tool: 'npm', action: 'update-one', mutates: true, tier: 2, evidence: 'lockfile diff', why: 'One boundary at a time.' },
      { id: 'build', tool: 'npm', action: 'build', mutates: true, tier: 2, evidence: 'exit code', why: 'It must still build.' },
      { id: 'test', tool: 'npm', action: 'test', mutates: false, tier: 1, evidence: 'test summary', why: 'It must still pass.' },
      { id: 'audit', tool: 'npm', action: 'audit', mutates: false, tier: 0, evidence: 'advisory list', why: 'The point of the update was safety.' },
      { id: 'rollback', tool: 'git', action: 'rollback-ready', mutates: false, tier: 0, evidence: 'restore target recorded', why: 'Have the way back before you need it.' },
    ],
  },
  {
    id: 'pc_troubleshoot',
    name: 'PC troubleshooting',
    goal: 'Diagnose from evidence, then apply the smallest reversible remedy.',
    triggers: /\b(laptop|slow|hot|fan|noise|crash|disk full|memory leak|high cpu|high gpu)\b/i,
    stages: ['DISCOVERY', 'RESEARCH', 'BUILD', 'VERIFY'],
    steps: [
      { id: 'telemetry', tool: 'typeperf', action: 'sample', mutates: false, tier: 0, evidence: 'counter samples', why: 'Measure before theorising.' },
      { id: 'top', tool: 'powershell', action: 'top-processes', mutates: false, tier: 0, evidence: 'top consumers', why: 'Name the actual consumer.' },
      { id: 'events', tool: 'wevtutil', action: 'recent', mutates: false, tier: 0, evidence: 'event tail', why: 'Crashes leave traces.' },
      { id: 'explain', tool: 'git', action: 'inspect', mutates: false, tier: 0, evidence: 'written cause', why: 'Say why before doing anything.' },
      { id: 'remedy', tool: 'powershell', action: 'reversible', mutates: true, tier: 2, evidence: 'action + rollback command', why: 'Reversible, or not at all.' },
      { id: 'verify', tool: 'typeperf', action: 'sample', mutates: false, tier: 0, evidence: 'after samples', why: 'The identical symptom must be gone.' },
    ],
  },
];

export function findRecipe(text, recipes = RECIPES) {
  const t = String(text || '');
  let best = null;
  for (const r of recipes) {
    if (r.triggers.test(t)) {
      if (!best) best = r;
    }
  }
  return best;
}

export function recipeSummary() {
  return RECIPES.map((r) => ({
    id: r.id,
    name: r.name,
    goal: r.goal,
    stages: r.stages,
    step_count: r.steps.length,
    tools: [...new Set(r.steps.map((s) => s.tool))],
    mutating_steps: r.steps.filter((s) => s.mutates).length,
  }));
}

// ---------------------------------------------------------------------------
// Execution. A step's `run` is supplied by the caller (the workstation layer
// knows how to actually run things); the engine's job is ordering, gating and
// evidence collection. A step that is not available is SKIPPED with a reason,
// never silently passed over.
export async function runRecipe(recipeId, { registry, run, dryRun = false } = {}) {
  const recipe = RECIPES.find((r) => r.id === recipeId);
  if (!recipe) return { ok: false, error: 'UNKNOWN_RECIPE', recipe_id: recipeId };

  const statusOf = (id) => registry?.entries?.find((e) => e.id === id)?.status || 'UNKNOWN';
  const results = [];
  let failed = false;

  for (const step of recipe.steps) {
    const status = statusOf(step.tool);
    if (status !== 'READY') {
      results.push({
        step: step.id,
        tool: step.tool,
        status: 'SKIPPED',
        reason: `tool ${step.tool} is ${status}`,
        evidence: null,
        why: step.why,
      });
      // A missing tool is a gap, not a failure of the whole recipe — but the
      // recipe cannot claim success either.
      continue;
    }
    if (failed) {
      results.push({ step: step.id, tool: step.tool, status: 'NOT_REACHED', reason: 'an earlier step failed', evidence: null, why: step.why });
      continue;
    }
    if (dryRun) {
      results.push({ step: step.id, tool: step.tool, status: 'PLANNED', evidence: null, why: step.why, mutates: step.mutates, tier: step.tier });
      continue;
    }
    let out;
    try {
      out = await run(step);
    } catch (err) {
      out = { ok: false, error: String(err?.message || err) };
    }
    const ok = out?.ok === true;
    results.push({
      step: step.id,
      tool: step.tool,
      status: ok ? 'OK' : 'FAILED',
      evidence: out?.evidence ?? null,
      error: out?.error ?? null,
      why: step.why,
      mutates: step.mutates,
      tier: step.tier,
    });
    if (!ok) failed = true;
  }

  const ran = results.filter((r) => r.status === 'OK').length;
  const skipped = results.filter((r) => r.status === 'SKIPPED').length;
  const failedSteps = results.filter((r) => r.status === 'FAILED');

  return {
    schema: 'cipher-workshop-recipe-run/1',
    recipe: recipe.id,
    goal: recipe.goal,
    stages: recipe.stages,
    dry_run: dryRun,
    ok: !failed && skipped === 0,
    complete: !failed && skipped === 0,
    partial: !failed && skipped > 0,
    summary: { total: results.length, ok: ran, skipped, failed: failedSteps.length },
    results,
  };
}

export function recipeDir() {
  return path.join(ROOT, 'skills', 'cipher-workshop');
}
