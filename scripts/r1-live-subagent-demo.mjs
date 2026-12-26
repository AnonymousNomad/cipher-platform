import fs from 'node:fs';
import path from 'node:path';

const BASE = 'http://127.0.0.1:8741';
const TOKEN = fs.readFileSync('E:/CipherHome/state/http-auth/operator.token', 'utf8').trim();
const HEAD = { authorization: 'Bearer ' + TOKEN, 'content-type': 'application/json' };
const EV = 'E:/cipher-platform/evidence/r1-live-subagents-20261218.json';
const SCRATCH = 'E:/CipherHome/workspace/r1-demo-20261218';
const out = { started_at: new Date().toISOString(), base: BASE, steps: {}, final: null };
function save() { fs.writeFileSync(EV, JSON.stringify(out, null, 2)); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function api(method, p, body, timeoutMs = 30000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(BASE + p, { method, headers: HEAD, body: body === undefined ? undefined : JSON.stringify(body), signal: ctl.signal });
    const text = await res.text();
    let json = null; try { json = JSON.parse(text); } catch {}
    return { status: res.status, json, text: text.slice(0, 300) };
  } catch (e) { return { status: 0, json: null, error: String(e && e.message || e) }; }
  finally { clearTimeout(t); }
}
function briefTask(t) {
  if (!t) return null;
  return { id: t.id, role: t.role, status: t.status, objective: String(t.objective || '').slice(0, 140), text: t.text == null ? null : String(t.text).slice(0, 500), error: t.error || null, receipt_sha256: t.receipt ? t.receipt.sha256 : null, attempts: t.attempts };
}
function briefList(r) { return (r.json && Array.isArray(r.json.tasks) ? r.json.tasks : []).map(briefTask); }
async function waitEngine(maxMs) {
  const started = Date.now(); let lastPhase = null;
  while (Date.now() - started < maxMs) {
    const r = await api('GET', '/api/engine');
    if (r.status === 200 && r.json) {
      const phase = (r.json.supervisor && r.json.supervisor.phase) || r.json.phase || null;
      const ready = r.json.ready === true || phase === 'READY';
      lastPhase = phase;
      if (ready) return { ready: true, phase, waited_ms: Date.now() - started };
    }
    await sleep(2000);
  }
  return { ready: false, phase: lastPhase, waited_ms: Date.now() - started };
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
  out.steps.engine = await waitEngine(150000);
  save();
  if (!out.steps.engine.ready) { out.final = { ok: false, error: 'ENGINE_NOT_READY' }; save(); console.log(JSON.stringify({ ok: false, error: 'ENGINE_NOT_READY', engine: out.steps.engine })); process.exit(2); }
  fs.mkdirSync(SCRATCH, { recursive: true });
  fs.writeFileSync(path.join(SCRATCH, 'alpha.txt'), 'ALPHA-CODE-7421\n', 'utf8');
  fs.writeFileSync(path.join(SCRATCH, 'beta.txt'), 'BETA-CODE-3358\n', 'utf8');
  const pA = SCRATCH.replace(/\\/g, '/') + '/alpha.txt';
  const pB = SCRATCH.replace(/\\/g, '/') + '/beta.txt';
  const sA = await api('POST', '/api/subagents/spawn', { role: 'explore', objective: 'Use the fs_read tool to read ' + pA + ' and report its exact contents.', acceptance_criteria: ['reports the exact contents of alpha.txt'], scope: { paths: [pA] } });
  const sB = await api('POST', '/api/subagents/spawn', { role: 'explore', objective: 'Use the fs_read tool to read ' + pB + ' and report its exact contents.', acceptance_criteria: ['reports the exact contents of beta.txt'], scope: { paths: [pB] } });
  const idA = sA.json && sA.json.task ? sA.json.task.id : null;
  const idB = sB.json && sB.json.task ? sB.json.task.id : null;
  out.steps.spawn = { a: { status: sA.status, task: briefTask(sA.json && sA.json.task), error: (sA.json && sA.json.error) || null }, b: { status: sB.status, task: briefTask(sB.json && sB.json.task), error: (sB.json && sB.json.error) || null } };
  save();
  const t0 = Date.now();
  const statusWhile = await api('GET', '/api/status');
  const listWhile = await api('GET', '/api/subagents');
  out.steps.parent_unblocked = { status_http: statusWhile.status, status_ms: Date.now() - t0, tasks_while: briefList(listWhile) };
  save();
  if (!idA || !idB) { out.final = { ok: false, error: 'SPAWN_FAILED' }; save(); console.log(JSON.stringify({ ok: false, error: 'SPAWN_FAILED' })); process.exit(3); }
  out.steps.explore_wait = await waitTasks([idA, idB], 280000);
  save();
  const v = await api('POST', '/api/subagents/spawn', { role: 'verifier', objective: 'Use subagent_output with id ' + idA + ' to read that task status and output. If its status is COMPLETE and its output text contains ALPHA-CODE-7421, reply exactly: VERDICT: PASS. Otherwise reply exactly: VERDICT: FAIL.', acceptance_criteria: ['a clear VERDICT: PASS or VERDICT: FAIL naming the observed status and text'] });
  const idV = v.json && v.json.task ? v.json.task.id : null;
  out.steps.verifier_spawn = { status: v.status, task: briefTask(v.json && v.json.task), error: (v.json && v.json.error) || null };
  save();
  if (idV) out.steps.verifier_wait = await waitTasks([idV], 150000);
  save();
  const c1 = await api('POST', '/api/subagents/spawn', { role: 'explore', objective: 'Reply with the single word PONG.', acceptance_criteria: ['replies PONG'] });
  const c2 = await api('POST', '/api/subagents/spawn', { role: 'explore', objective: 'Reply with the single word PONG.', acceptance_criteria: ['replies PONG'] });
  const c3 = await api('POST', '/api/subagents/spawn', { role: 'explore', objective: 'Reply with the single word PONG.', acceptance_criteria: ['replies PONG'] });
  const id3 = c3.json && c3.json.task ? c3.json.task.id : null;
  const beforeStop = await api('GET', '/api/subagents');
  const stop3 = id3 ? await api('POST', '/api/subagents/stop', { id: id3 }) : null;
  out.steps.queue_stop = { ids: [c1, c2, c3].map((r) => (r.json && r.json.task ? r.json.task.id : null)), before_stop: briefList(beforeStop), stop: stop3 ? { status: stop3.status, json: stop3.json ? { ok: stop3.json.ok, error: stop3.json.error || null, task: briefTask(stop3.json.task) } : null } : null };
  save();
  const ids12 = [c1, c2].map((r) => (r.json && r.json.task ? r.json.task.id : null)).filter(Boolean);
  if (ids12.length) out.steps.pong_wait = await waitTasks(ids12, 150000);
  save();
  const finalList = await api('GET', '/api/subagents');
  out.final = { ok: true, tasks: briefList(finalList) };
  save();
  console.log(JSON.stringify({ ok: true, engine: out.steps.engine, explore: out.steps.explore_wait && out.steps.explore_wait.tasks.map((t) => ({ status: t.status, text: t.text, receipt: t.receipt_sha256 })), verifier: out.steps.verifier_wait && out.steps.verifier_wait.tasks.map((t) => ({ status: t.status, text: t.text })), queue_stop: out.steps.queue_stop && { before: out.steps.queue_stop.before_stop.map((t) => t.status), stop: out.steps.queue_stop.stop && out.steps.queue_stop.stop.json, after: out.steps.pong_wait && out.steps.pong_wait.tasks.map((t) => ({ status: t.status, text: t.text })) }, parent_http: out.steps.parent_unblocked && out.steps.parent_unblocked.status_http }));
} catch (e) {
  out.final = { ok: false, error: String((e && e.stack) || e) };
  save();
  console.log(JSON.stringify({ ok: false, error: String((e && e.message) || e) }));
  process.exit(4);
}
