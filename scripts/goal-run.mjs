// GOAL MODE - a real goal, driven end to end against the live resident.
//
// This is the proof that goal mode is not a store with a pretty API: it
// creates an objective, hands it to the governed turn path, and then keeps
// checking the acceptance criteria until they are actually satisfied.
//
//   node scripts/goal-run.mjs "Build a page" "file exists: out.html" "file contains: out.html :: DONE"
//   -> creates the goal and its DRAFT plan, then stops for operator approval.
//   node scripts/goal-run.mjs --run-approved <goal-id>
//   -> runs only after WORK (or another authenticated route) has approved it.
//
// It exits 0 only when the goal reached 'done' with every criterion VERIFIED.
// Anything else is a failure, reported honestly.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BASE = process.env.CIPHER_API || 'http://127.0.0.1:8741';
const TOKEN_FILE = process.env.CIPHER_OPERATOR_TOKEN
  || 'E:/CipherHome/state/http-auth/operator.token';
const MISSION_ROOT = process.env.CIPHER_MISSION_ROOT || 'C:/CipherMissions';

const argv = process.argv.slice(2);
const runApproved = argv[0] === '--run-approved';
const approvedGoalId = runApproved ? argv[1] : null;
if (runApproved && !approvedGoalId) throw new Error('--run-approved requires a goal id');
const objective = runApproved ? null : (argv[0] || 'Create a file named out.html in the workspace containing the text DONE');
const acceptance = argv.length > 1 ? argv.slice(1) : ['file exists: out.html', 'file contains: out.html :: DONE'];

async function session() {
  const token = fs.readFileSync(TOKEN_FILE, 'utf8').trim();
  const r = await fetch(`${BASE}/api/session/start`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: '{}',
  });
  if (!r.ok) throw new Error(`session/start failed: ${r.status} ${await r.text()}`);
  const cookie = (r.headers.getSetCookie?.() || []).map((c) => c.split(';')[0]).join('; ');
  const body = await r.json();
  return { cookie, csrf: body.csrf };
}

async function api(sess, method, p, payload) {
  const r = await fetch(`${BASE}${p}`, {
    method,
    headers: {
      Cookie: sess.cookie,
      'X-Cipher-CSRF': sess.csrf,
      'Content-Type': 'application/json',
    },
    body: payload === undefined ? undefined : JSON.stringify(payload),
  });
  const text = await r.text();
  let body = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = { raw: text }; }
  if (!r.ok) {
    const e = new Error(`${method} ${p} -> ${r.status}: ${JSON.stringify(body).slice(0, 400)}`);
    e.status = r.status; e.body = body;
    throw e;
  }
  return body;
}

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const workspace = runApproved ? null : path.join(MISSION_ROOT, `goal-${stamp}`);
if (workspace) fs.mkdirSync(workspace, { recursive: true });

const sess = await session();
let id = approvedGoalId;
if (!runApproved) {
  console.log(`\n=== GOAL + PLAN DRAFT ===`);
  console.log(`  workspace : ${workspace}`);
  console.log(`  objective : ${objective}`);
  console.log(`  met when  : ${acceptance.join('  AND  ')}`);
  const created = await api(sess, 'POST', '/api/goals', {
    objective,
    acceptance,
    workspace,
    budget: { max_steps: 6, max_tool_calls: 20, max_ms: 10 * 60 * 1000 },
  });
  id = created.goal.id;
  const drafted = await api(sess, 'POST', `/api/goals/${encodeURIComponent(id)}/plan/draft`, {
    instructions: 'Draft the smallest safe local plan for this goal.',
  });
  console.log(`  goal id   : ${id}`);
  console.log(`  plan      : ${drafted.plan.id} v${drafted.plan.version} (${drafted.plan.status})`);
  console.log('\nPLAN_APPROVAL_REQUIRED - review and approve this exact revision in WORK.');
  console.log(`Then run: node scripts/goal-run.mjs --run-approved ${id}`);
  process.exit(2);
}

const approvedGoal = await api(sess, 'GET', `/api/goals/${encodeURIComponent(id)}`);
console.log(`\n=== APPROVED GOAL MODE ===`);
console.log(`  goal id   : ${id}`);
console.log(`  plan      : ${approvedGoal.goal.plan_binding?.plan_id || 'NONE'} v${approvedGoal.goal.plan_binding?.plan_version || '-'}`);
await api(sess, 'POST', `/api/goals/${encodeURIComponent(id)}/run`, {});

let last = null;
const deadline = Date.now() + 11 * 60 * 1000;
let goal = null;
while (Date.now() < deadline) {
  await new Promise((r) => setTimeout(r, 4000));
  const g = await api(sess, 'GET', `/api/goals/${encodeURIComponent(id)}`);
  goal = g.goal;
  const n = goal.attempts.length;
  if (n !== last && n > 0) {
    last = n;
    const a = goal.attempts[n - 1];
    console.log(`\n  --- attempt ${a.n} : ${a.verdict} ---`);
    if (a.tool_calls?.length) console.log(`      tools: ${a.tool_calls.join(', ')}`);
    console.log(`      ${String(a.summary || '').slice(0, 300)}`);
    if (a.reply) console.log(`      reply: ${String(a.reply).replace(/\s+/g, ' ').slice(0, 240)}`);
  }
  if (['done', 'exhausted', 'stopped'].includes(goal.status)) break;
}

console.log(`\n=== RESULT ===`);
console.log(`  status   : ${goal.status}`);
console.log(`  attempts : ${goal.attempts.length}`);
console.log(`  duration : ${Math.round((goal.duration_ms || 0) / 1000)}s`);
if (goal.stopped_reason) console.log(`  reason   : ${goal.stopped_reason}`);
for (const c of goal.attempts.flatMap((a) => a.checks || [])) {
  console.log(`  [${c.status}] ${c.criterion}  (${c.detail})`);
}

// The workspace is the goal's own scope. It is left in place for inspection
// when the goal failed, and reported either way - never silently deleted.
const evidenceWorkspace = workspace || approvedGoal.goal.workspace;
console.log(`  workspace left at: ${evidenceWorkspace || '(none)'}`);
if (evidenceWorkspace && fs.existsSync(evidenceWorkspace)) {
  for (const f of fs.readdirSync(evidenceWorkspace)) {
    const p = path.join(evidenceWorkspace, f);
    const st = fs.statSync(p);
    console.log(`    ${f}  ${st.size} bytes`);
  }
}

// The goal is met when the goal itself says so AND its FINAL attempt was
// verified. Earlier attempts may legitimately have failed - that is what
// retries are for, and a failed attempt is evidence, not a verdict.
const finalAttempt = goal.attempts[goal.attempts.length - 1];
const met = goal.status === 'done'
  && finalAttempt?.verdict === 'MET'
  && (finalAttempt.checks || []).every((c) => c.status === 'VERIFIED');
console.log(met ? '\n  GOAL MET - verified against the filesystem.' : '\n  GOAL NOT MET.');
process.exit(met ? 0 : 1);
