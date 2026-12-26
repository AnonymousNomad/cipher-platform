import fs from 'node:fs';
const BASE = 'http://127.0.0.1:8741';
const TOKEN = fs.readFileSync('E:/CipherHome/state/http-auth/operator.token', 'utf8').trim();
const HEAD = { authorization: 'Bearer ' + TOKEN, 'content-type': 'application/json' };
const EV = 'E:/cipher-platform/evidence/r1-gate-20261218.json';
const SCRATCH = 'E:/CipherHome/workspace/r1-demo-20261218';
const out = { started_at: new Date().toISOString(), steps: {}, final: null };
function save() { fs.writeFileSync(EV, JSON.stringify(out, null, 2)); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function api(method, p, body, timeoutMs = 30000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(BASE + p, { method, headers: HEAD, body: body === undefined ? undefined : JSON.stringify(body), signal: ctl.signal });
    const text = await res.text();
    let json = null; try { json = JSON.parse(text); } catch {}
    return { status: res.status, json };
  } catch (e) { return { status: 0, json: null, error: String((e && e.message) || e) }; }
  finally { clearTimeout(t); }
}
function brief(t) {
  if (!t) return null;
  return { id: t.id, role: t.role, status: t.status, attempts: t.attempts, busy_retries: t.busy_retries || 0, error: t.error || null, text: t.text == null ? null : String(t.text).slice(0, 500), receipt_sha256: t.receipt ? t.receipt.sha256 : null, summary: t.summary || null };
}
function briefList(r) { return (r.json && Array.isArray(r.json.tasks) ? r.json.tasks : []).map(brief); }
async function waitEngine(maxMs) {
  const started = Date.now(); let view = null;
  while (Date.now() - started < maxMs) {
    const r = await api('GET', '/api/engine');
    if (r.status === 200 && r.json) {
      const phase = (r.json.supervisor && r.json.supervisor.phase) || r.json.phase || null;
      view = { phase, ready: r.json.ready === true };
      if ((r.json.supervisor && phase === 'READY') || (!r.json.supervisor && r.json.ready === true)) return { ready: true, phase, waited_ms: Date.now() - started };
    }
    await sleep(2000);
  }
  return { ready: false, ...(view || {}), waited_ms: Date.now() - started };
}
async function waitTasks(ids, maxMs) {
  const started = Date.now(); let last = [];
  const terminal = ['COMPLETE', 'FAILED', 'CANCELLED'];
  while (Date.now() - started < maxMs) {
    const r = await api('GET', '/api/subagents');
    const tasks = briefList(r);
    last = tasks;
    const mine = ids.map((id) => tasks.find((t) => t.id === id)).filter(Boolean);
    if (mine.length === ids.length && mine.every((t) => terminal.includes(t.status))) return { timed_out: false, tasks: mine, waited_ms: Date.now() - started };
    await sleep(1500);
  }
  return { timed_out: true, tasks: last.filter((t) => ids.includes(t.id)), waited_ms: Date.now() - started };
}
try {
  out.steps.engine = await waitEngine(180000);
  save();
  if (!out.steps.engine.ready) { out.final = { ok: false, error: 'ENGINE_NOT_READY' }; save(); console.log(JSON.stringify({ ok: false, error: 'ENGINE_NOT_READY', engine: out.steps.engine })); process.exit(2); }
  fs.mkdirSync(SCRATCH, { recursive: true });
  fs.writeFileSync(SCRATCH + '/alpha.txt', 'ALPHA-CODE-7421\n', 'utf8');
  fs.writeFileSync(SCRATCH + '/beta.txt', 'BETA-CODE-3358\n', 'utf8');
  const pA = SCRATCH + '/alpha.txt';
  const pB = SCRATCH + '/beta.txt';
  const sA = await api('POST', '/api/subagents/spawn', { role: 'explore', objective: 'Use the fs_read tool to read ' + pA + '. Then reply with FOUND and the file size in bytes.', acceptance_criteria: ['reports that alpha.txt was read'], scope: { paths: [pA] } });
  const sB = await api('POST', '/api/subagents/spawn', { role: 'explore', objective: 'Use the fs_read tool to read ' + pB + '. Then reply with FOUND and the file size in bytes.', acceptance_criteria: ['reports that beta.txt was read'], scope: { paths: [pB] } });
  const idA = sA.json && sA.json.task ? sA.json.task.id : null;
  const idB = sB.json && sB.json.task ? sB.json.task.id : null;
  out.steps.spawn = { a: brief(sA.json && sA.json.task), b: brief(sB.json && sB.json.task) };
  save();
  if (!idA || !idB) { out.final = { ok: false, error: 'SPAWN_FAILED' }; save(); process.exit(3); }
  out.steps.explore = await waitTasks([idA, idB], 300000);
  save();
  // Stored record check for the artefact under verification: the task record itself.
  const stA = await api('GET', '/api/subagents/status?id=' + idA);
  const recA = stA.json && stA.json.task ? stA.json.task : null;
  const recordOk = !!(recA && recA.status === 'COMPLETE' && recA.receipt && recA.receipt.sha256);
  const expected = recordOk ? 'PASS' : 'FAIL';
  out.steps.record = { id: idA, status: recA && recA.status, receipt_sha256: recA && recA.receipt && recA.receipt.sha256, expected_verdict: expected };
  save();
  const v1 = await api('POST', '/api/subagents/spawn', { role: 'verifier', objective: 'Use subagent_output with id ' + idA + ' to read that task status and output. If its status is COMPLETE and a receipt is present, reply with PLAIN TEXT only: VERDICT: PASS - status COMPLETE, receipt present. Otherwise reply with PLAIN TEXT only: VERDICT: FAIL - status not complete. Your final reply must begin with VERDICT: PASS or VERDICT: FAIL. Never end with a tool call.', acceptance_criteria: ['a stated VERDICT: PASS or VERDICT: FAIL matching the stored record'] });
  const idV = v1.json && v1.json.task ? v1.json.task.id : null;
  out.steps.verifier_spawn = brief(v1.json && v1.json.task);
  save();
  let verWait = idV ? await waitTasks([idV], 150000) : null;
  out.steps.verifier_wait = verWait;
  save();
  let vTask = verWait && verWait.tasks && verWait.tasks[0] ? verWait.tasks[0] : null;
  let retried = false;
  if (idV && vTask && (vTask.status !== 'COMPLETE' || !(vTask.summary && vTask.summary.verdict))) {
    const sent = await api('POST', '/api/subagents/send', { id: idV, message: 'Your previous reply was not a verdict. Reply now in PLAIN TEXT only, starting exactly with VERDICT: PASS or VERDICT: FAIL. Do not call any tool.' });
    retried = true;
    out.steps.verifier_resend = { ok: sent.json && sent.json.ok, error: sent.json && sent.json.error || null };
    save();
    verWait = await waitTasks([idV], 150000);
    out.steps.verifier_wait2 = verWait;
    save();
    vTask = verWait && verWait.tasks && verWait.tasks[0] ? verWait.tasks[0] : null;
  }
  const verdict = vTask && vTask.summary && vTask.summary.verdict ? vTask.summary.verdict : null;
  out.steps.verifier = { id: idV, retried, final: vTask, verdict };
  const ok = !!(out.steps.explore && !out.steps.explore.timed_out && out.steps.explore.tasks.length === 2 && out.steps.explore.tasks.every((t) => t.status === 'COMPLETE' && t.receipt_sha256) && recordOk && verdict === expected);
  out.final = { ok, expected, verdict, verdict_matches_record: verdict === expected, explore_statuses: (out.steps.explore && out.steps.explore.tasks || []).map((t) => t.status), verifier_status: vTask && vTask.status, verifier_error: vTask && vTask.error };
  save();
  console.log(JSON.stringify(out.final));
  process.exit(ok ? 0 : 5);
} catch (e) {
  out.final = { ok: false, error: String((e && e.stack) || e) };
  save();
  console.log(JSON.stringify({ ok: false, error: String((e && e.message) || e) }));
  process.exit(4);
}
