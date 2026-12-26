import fs from 'node:fs';
const BASE = 'http://127.0.0.1:8741';
const TOKEN = fs.readFileSync('E:/CipherHome/state/http-auth/operator.token', 'utf8').trim();
const HEAD = { authorization: 'Bearer ' + TOKEN, 'content-type': 'application/json' };
const EV = 'E:/cipher-platform/evidence/r1-gate-stop-drain-20261218.json';
const SCRATCH = 'E:/CipherHome/workspace/r1-demo-20261218';
const out = { started_at: new Date().toISOString(), steps: {}, final: null };
function save() { fs.writeFileSync(EV, JSON.stringify(out, null, 2)); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function api(method, p, body, timeoutMs = 30000) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(BASE + p, { method, headers: HEAD, body: body === undefined ? undefined : JSON.stringify(body), signal: ctl.signal });
    const text = await res.text(); let json = null; try { json = JSON.parse(text); } catch {}
    return { status: res.status, json };
  } catch (e) { return { status: 0, json: null, error: String((e && e.message) || e) }; } finally { clearTimeout(t); }
}
async function waitEngine(maxMs) {
  const started = Date.now(); let view = null;
  while (Date.now() - started < maxMs) {
    const r = await api('GET', '/api/engine');
    if (r.status === 200 && r.json) {
      const phase = (r.json.supervisor && r.json.supervisor.phase) || r.json.phase || null;
      view = { phase }; if ((r.json.supervisor && phase === 'READY') || (!r.json.supervisor && r.json.ready === true)) return { ready: true, phase, waited_ms: Date.now() - started };
    }
    await sleep(2000);
  }
  return { ready: false, ...(view || {}), waited_ms: Date.now() - started };
}
try {
  out.steps.engine = await waitEngine(180000); save();
  if (!out.steps.engine.ready) { out.final = { ok: false, error: 'ENGINE_NOT_READY' }; save(); console.log(JSON.stringify(out.final)); process.exit(2); }
  fs.mkdirSync(SCRATCH, { recursive: true });
  fs.writeFileSync(SCRATCH + '/alpha.txt', 'ALPHA-CODE-7421\n', 'utf8');
  const sx = await api('POST', '/api/subagents/spawn', { role: 'explore', objective: 'Use the fs_read tool to read ' + SCRATCH + '/alpha.txt. Then write a detailed step-by-step account (at least 250 words) of how you read the file and what the contents mean.', acceptance_criteria: ['a detailed account'] });
  const xid = sx.json && sx.json.task ? sx.json.task.id : null;
  if (!xid) { out.final = { ok: false, error: 'SPAWN_FAILED' }; save(); console.log(JSON.stringify(out.final)); process.exit(3); }
  out.steps.spawn = { id: xid };
  // Wait until the task is RUNNING and its activity trail shows the turn started.
  const w0 = Date.now(); let mid = null;
  while (Date.now() - w0 < 60000) {
    const st = await api('GET', '/api/subagents/status?id=' + xid);
    const t = st.json && st.json.task ? st.json.task : null;
    if (t && t.status === 'RUNNING' && Array.isArray(t.activity) && t.activity.some((e) => e.event === 'turn.started')) { mid = t; break; }
    await sleep(300);
  }
  out.steps.mid_turn = mid ? { saw_turn_started: true, status: mid.status, activity: mid.activity, updated_at: mid.updated_at } : { saw_turn_started: false };
  save();
  if (!mid) { out.final = { ok: false, error: 'TURN_STARTED_NOT_OBSERVED' }; save(); console.log(JSON.stringify(out.final)); process.exit(4); }
  await sleep(2000);
  const mid2 = await api('GET', '/api/subagents/status?id=' + xid);
  const t2 = mid2.json && mid2.json.task ? mid2.json.task : null;
  out.steps.mid_turn_after_2s = t2 ? { status: t2.status, activity_len: (t2.activity || []).length, last_event: (t2.activity || []).slice(-1)[0] || null } : null;
  const stopAtMs = Date.now(); const stopIso = new Date(stopAtMs).toISOString();
  const stopRes = await api('POST', '/api/subagents/stop', { id: xid });
  const afterStop = await api('GET', '/api/subagents/status?id=' + xid);
  const a0 = afterStop.json && afterStop.json.task ? afterStop.json.task : null;
  out.steps.stop = { stop_at: stopIso, response: stopRes.json ? { ok: stopRes.json.ok, error: stopRes.json.error || null, status: stopRes.json.task && stopRes.json.task.status } : null, status_after_stop: a0 ? { status: a0.status, text: a0.text, receipt_present: a0.receipt ? true : false } : null };
  save();
  // Wait for the abandoned in-flight turn to drain: its own activity trail must show turn.finished / turn.failed.
  let drained = false; let drainMs = null; let finishedEntry = null; const timeline = [];
  for (;;) {
    const st = await api('GET', '/api/subagents/status?id=' + xid);
    const t = st.json && st.json.task ? st.json.task : null;
    const act = (t && Array.isArray(t.activity)) ? t.activity : [];
    const fin = act.find((e) => e.event === 'turn.finished' || e.event === 'turn.failed');
    if (timeline.length < 10 || fin) timeline.push({ ms: Date.now() - stopAtMs, status: t && t.status, act_len: act.length, last_event: act.length ? act[act.length - 1].event : null });
    if (fin) { drained = true; finishedEntry = fin; drainMs = Date.parse(fin.at) - stopAtMs; if (!Number.isFinite(drainMs) || drainMs < 0) drainMs = Date.now() - stopAtMs; break; }
    if (Date.now() - stopAtMs > 280000) break;
    await sleep(2000);
  }
  out.steps.drain = { drained, drain_ms: drainMs, turn_finished: finishedEntry, timeline };
  save();
  const snap1 = await api('GET', '/api/subagents/status?id=' + xid);
  const t1 = snap1.json && snap1.json.task ? snap1.json.task : null;
  await sleep(3000);
  const snap2 = await api('GET', '/api/subagents/status?id=' + xid);
  const t2x = snap2.json && snap2.json.task ? snap2.json.task : null;
  const list = await api('GET', '/api/subagents');
  const tasks = list.json && Array.isArray(list.json.tasks) ? list.json.tasks : [];
  const active = tasks.filter((t) => t.status === 'RUNNING' || t.status === 'QUEUED').map((t) => ({ id: t.id, status: t.status }));
  const act2 = (t2x && Array.isArray(t2x.activity)) ? t2x.activity : [];
  const afterEvents = act2.filter((e) => (e.at || '') >= stopIso);
  const toolCalledAfterStop = afterEvents.filter((e) => e.event === 'tool.called').length > 0;
  const toolRefusedAfterStop = afterEvents.filter((e) => e.event === 'tool.refused');
  out.steps.after = {
    final_status: t2x ? t2x.status : null, text: t2x ? t2x.text : null, receipt_present: t2x ? Boolean(t2x.receipt) : null, attempts: t2x ? t2x.attempts : null,
    activity_after_stop: afterEvents, tool_called_after_stop: toolCalledAfterStop, tool_refused_after_stop: toolRefusedAfterStop.length > 0, tool_refused_entries: toolRefusedAfterStop,
    active_tasks_after: active, updated_at_stable: !!(t1 && t2x && t1.updated_at === t2x.updated_at), updated_at: t2x ? t2x.updated_at : null,
  };
  const staysCancelled = !!(t2x && t2x.status === 'CANCELLED' && t2x.text == null && !t2x.receipt);
  const drainedOk = !!(drained && Number.isFinite(drainMs) && drainMs <= 300000);
  const ok = staysCancelled && drainedOk && !toolCalledAfterStop && active.length === 0 && out.steps.after.updated_at_stable;
  out.final = { ok, saw_turn_started: true, stay_cancelled: staysCancelled, drained: drainedOk, drain_ms: drainMs, tool_called_after_stop: toolCalledAfterStop, tool_refused_after_stop: out.steps.after.tool_refused_after_stop, active_tasks_after: active.length, updated_at_stable: out.steps.after.updated_at_stable };
  save();
  console.log(JSON.stringify(out.final));
  process.exit(ok ? 0 : 5);
} catch (e) {
  out.final = { ok: false, error: String((e && e.stack) || e) }; save();
  console.log(JSON.stringify({ ok: false, error: String((e && e.message) || e) }));
  process.exit(6);
}
