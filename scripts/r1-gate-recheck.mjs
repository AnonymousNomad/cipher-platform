import fs from 'node:fs';
const BASE = 'http://127.0.0.1:8741';
const TOKEN = fs.readFileSync('E:/CipherHome/state/http-auth/operator.token', 'utf8').trim();
const HEAD = { authorization: 'Bearer ' + TOKEN, 'content-type': 'application/json' };
const EV = 'E:/cipher-platform/evidence/r1-gate-recheck-20261218.json';
const SCRATCH = 'E:/CipherHome/workspace/r1-demo-20261218';
const ID_COMPLETE = 'sub-76812c32-719b-474b-87c3-ace7ad352340';
const ID_FAILED = 'sub-0a405c55-dca1-48d6-9d9a-9c6b41ba65ca';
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
function brief(t) { if (!t) return null; return { id: t.id, role: t.role, status: t.status, attempts: t.attempts, error: t.error || null, text: t.text == null ? null : String(t.text).slice(0, 500), receipt_sha256: t.receipt ? t.receipt.sha256 : null, summary: t.summary || null }; }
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
async function waitTask(id, maxMs) {
  const started = Date.now();
  const terminal = ['COMPLETE', 'FAILED', 'CANCELLED'];
  for (;;) {
    const r = await api('GET', '/api/subagents/status?id=' + id);
    const t = r.json && r.json.task ? r.json.task : null;
    if (t && terminal.includes(t.status)) return { timed_out: false, task: brief(t), waited_ms: Date.now() - started };
    if (Date.now() - started > maxMs) return { timed_out: true, task: brief(t), waited_ms: Date.now() - started };
    await sleep(1500);
  }
}
// NEUTRAL VERIFIER: the prompt never says what the record contains.
function neutralObjective(id) {
  return 'Use the subagent_output tool with id ' + id + ' to read that task record. Then reply in PLAIN TEXT only, beginning with VERDICT: PASS if the record shows the task status is COMPLETE and a receipt is present; otherwise begin with VERDICT: FAIL. State the status you observed. Never end with a tool call.';
}
async function runNeutralVerifier(label, id, expected) {
  const steps = { expected, attempts: [] };
  const s = await api('POST', '/api/subagents/spawn', { role: 'verifier', objective: neutralObjective(id), acceptance_criteria: ['a plain-text verdict stating what the record shows'] });
  const vid = s.json && s.json.task ? s.json.task.id : null;
  steps.id = vid;
  if (!vid) { steps.error = 'SPAWN_FAILED'; return steps; }
  let res = await waitTask(vid, 150000);
  steps.attempts.push(res.timed_out ? { timed_out: true } : { status: res.task.status, error: res.task.error, text: res.task.text, verdict: res.task.summary && res.task.summary.verdict, summary: res.task.summary });
  let attempt = 1;
  while (attempt < 3 && !res.timed_out && res.task.status !== 'COMPLETE' && res.task.error !== 'SUBAGENT_CANCELLED') {
    const sent = await api('POST', '/api/subagents/send', { id: vid, message: 'Your previous reply was not a plain-text verdict. Call subagent_output with id ' + id + ' again if you need to, then reply in PLAIN TEXT beginning VERDICT: PASS or VERDICT: FAIL, based only on what the record shows. Never end with a tool call.' });
    steps.attempts.push({ resend_ok: sent.json && sent.json.ok, resend_error: (sent.json && sent.json.error) || null });
    if (!sent.json || sent.json.ok !== true) break;
    res = await waitTask(vid, 150000);
    attempt += 1;
    steps.attempts.push(res.timed_out ? { timed_out: true } : { status: res.task.status, error: res.task.error, text: res.task.text, verdict: res.task.summary && res.task.summary.verdict, summary: res.task.summary });
  }
  const last = res.task;
  steps.final = { status: last.status, error: last.error || null, verdict: (last.summary && last.summary.verdict) || null, text: last.text };
  steps.matches = steps.final.status === 'COMPLETE' && steps.final.verdict === expected;
  return steps;
}
try {
  out.steps.engine = await waitEngine(180000);
  save();
  if (!out.steps.engine.ready) { out.final = { ok: false, error: 'ENGINE_NOT_READY' }; save(); console.log(JSON.stringify(out.final)); process.exit(2); }
  const rc = await api('GET', '/api/subagents/status?id=' + ID_COMPLETE);
  const rf = await api('GET', '/api/subagents/status?id=' + ID_FAILED);
  const tc = rc.json && rc.json.task ? rc.json.task : null;
  const tf = rf.json && rf.json.task ? rf.json.task : null;
  out.steps.records = {
    complete: tc ? { id: tc.id, status: tc.status, receipt: tc.receipt ? tc.receipt.sha256 : null } : null,
    failed: tf ? { id: tf.id, status: tf.status, receipt: tf.receipt ? tf.receipt.sha256 : null, error: tf.error || null } : null,
  };
  save();
  if (!tc || tc.status !== 'COMPLETE' || !tc.receipt || !tf || tf.status !== 'FAILED' || tf.receipt) {
    out.final = { ok: false, error: 'RECORD_PRECONDITION_FAILED' }; save(); console.log(JSON.stringify(out.final)); process.exit(3);
  }
  // CHECK A - neutral verifier on COMPLETE (expected PASS) and on FAILED (expected FAIL, negative control)
  out.steps.verify_complete = await runNeutralVerifier('complete', ID_COMPLETE, 'PASS');
  save();
  out.steps.verify_failed = await runNeutralVerifier('failed', ID_FAILED, 'FAIL');
  save();
  // CHECK B - live stop of a RUNNING task
  fs.mkdirSync(SCRATCH, { recursive: true });
  fs.writeFileSync(SCRATCH + '/alpha.txt', 'ALPHA-CODE-7421\n', 'utf8');
  const sx = await api('POST', '/api/subagents/spawn', { role: 'explore', objective: 'Use the fs_read tool to read ' + SCRATCH + '/alpha.txt. Then write a detailed step-by-step account (at least 250 words) of how you read the file and what the contents mean.', acceptance_criteria: ['a detailed account'] });
  const xid = sx.json && sx.json.task ? sx.json.task.id : null;
  if (!xid) { out.final = { ok: false, error: 'STOP_TEST_SPAWN_FAILED' }; save(); process.exit(4); }
  const t0 = Date.now();
  let running = false;
  while (Date.now() - t0 < 40000) {
    const st = await api('GET', '/api/subagents/status?id=' + xid);
    if (st.json && st.json.task && st.json.task.status === 'RUNNING') { running = true; break; }
    await sleep(400);
  }
  await sleep(1500);
  const engBefore = await api('GET', '/api/engine');
  const stopRes = await api('POST', '/api/subagents/stop', { id: xid });
  const afterStop = await api('GET', '/api/subagents/status?id=' + xid);
  const engAfter = await api('GET', '/api/engine');
  const snap = (r) => (r.json ? { busy: r.json.busy === true, ready: r.json.ready === true, phase: (r.json.supervisor && r.json.supervisor.phase) || r.json.phase || null, turns: r.json.turns || null } : null);
  out.steps.stop_running = {
    id: xid, saw_running: running,
    engine_before: snap(engBefore),
    stop: stopRes.json ? { ok: stopRes.json.ok, error: stopRes.json.error || null, status: stopRes.json.task && stopRes.json.task.status } : null,
    status_after_stop: afterStop.json && afterStop.json.task ? { status: afterStop.json.task.status, text: afterStop.json.task.text, receipt: afterStop.json.task.receipt ? true : false } : null,
    engine_after_stop: snap(engAfter),
    settle_polls: [],
  };
  save();
  // Wait for the engine to settle (the in-flight turn is not abortable today).
  const s0 = Date.now(); let settled = false; let lastSnap = null;
  for (;;) {
    const e = await api('GET', '/api/engine');
    const sn = snap(e);
    lastSnap = sn;
    if (Date.now() - s0 > 200000) break;
    if (sn && sn.busy !== true && !(sn.turns && sn.turns.live === true)) { settled = true; break; }
    if (out.steps.stop_running.settle_polls.length < 12) out.steps.stop_running.settle_polls.push({ ms: Date.now() - s0, busy: sn && sn.busy, turns: sn && sn.turns });
    await sleep(4000);
  }
  await sleep(3000);
  const finalX = await api('GET', '/api/subagents/status?id=' + xid);
  const list = await api('GET', '/api/subagents');
  const tasks = list.json && Array.isArray(list.json.tasks) ? list.json.tasks : [];
  const active = tasks.filter((t) => t.status === 'RUNNING' || t.status === 'QUEUED').map((t) => ({ id: t.id, status: t.status }));
  const fx = finalX.json && finalX.json.task ? finalX.json.task : null;
  out.steps.stop_running.settled = settled;
  out.steps.stop_running.settle_ms = Date.now() - s0;
  out.steps.stop_running.last_engine = lastSnap;
  out.steps.stop_running.final = fx ? { status: fx.status, text: fx.text, receipt: fx.receipt ? true : false, attempts: fx.attempts } : null;
  out.steps.stop_running.active_tasks_after = active;
  out.steps.stop_running.stays_cancelled = !!(fx && fx.status === 'CANCELLED' && fx.text == null && !fx.receipt && fx.attempts === 1);
  out.steps.stop_running.no_orphan = settled && active.length === 0 && out.steps.stop_running.stays_cancelled;
  save();
  const aOk = !!(out.steps.verify_complete.matches && out.steps.verify_failed.matches);
  const bOk = !!(out.steps.stop_running.no_orphan && running);
  out.final = { ok: aOk && bOk, checkA_neutral_verifier: aOk, checkB_stop_running: bOk,
    complete_verdict: out.steps.verify_complete.final, failed_verdict: out.steps.verify_failed.final,
    stop_final: out.steps.stop_running.final, settled, settle_ms: out.steps.stop_running.settle_ms };
  save();
  console.log(JSON.stringify(out.final));
  process.exit(out.final.ok ? 0 : 5);
} catch (e) {
  out.final = { ok: false, error: String((e && e.stack) || e) }; save();
  console.log(JSON.stringify({ ok: false, error: String((e && e.message) || e) }));
  process.exit(6);
}
