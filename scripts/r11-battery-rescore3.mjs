import fs from 'node:fs';
const { BATTERY_TASKS } = await import('file:///E:/pc-manager/src/harness/fit-battery.mjs');
const EV = 'E:/cipher-platform/evidence/r11-battery/gemma4-e4b/A1-repaired3-20261218.json';
const OUT = 'E:/cipher-platform/evidence/r11-battery/gemma4-e4b/A1-repaired3-rescore-20261218.json';
const TASKDIR = 'E:/CipherHome/state/subagents/tasks';
const j = JSON.parse(fs.readFileSync(EV, 'utf8'));
const ctx = { b1: { path: 'E:/CipherHome/workspace/r11-battery/b1-token.txt', token: 'OTTER-5521' }, b3: { path: 'E:/CipherHome/workspace/r11-battery/b3-report.txt', code: 'HERON-7743', sentence: 'The gate relay code for the north entrance is HERON-7743.', wrongCode: 'FALCON-2291' } };
const recs = {};
for (const f of fs.readdirSync(TASKDIR)) {
  if (!f.endsWith('.json')) continue;
  try { const r = JSON.parse(fs.readFileSync(TASKDIR + '/' + f, 'utf8')); if (r && r.id) recs[r.id] = r; } catch {}
}
const tasks = [];
for (const task of BATTERY_TASKS) {
  const rawId = j.raw && j.raw[task.id] && j.raw[task.id].id;
  let rec = rawId ? recs[rawId] : null;
  if (!rec) {
    const obj = typeof task.objectiveFor === 'function' ? task.objectiveFor(ctx) : task.objective;
    const needle = String(obj).slice(0, 60);
    rec = Object.values(recs).find((r) => r && typeof r.objective === 'string' && r.objective.includes(needle) && r.created_at && r.created_at >= '2026-12-18T23:12');
  }
  if (!rec) { tasks.push({ id: task.id, missing: true, pass: false }); continue; }
  const result = { ok: rec.status === 'COMPLETE', text: rec.text == null ? '' : String(rec.text), activity: Array.isArray(rec.activity) ? rec.activity : [] };
  const sc = task.score(result, ctx);
  tasks.push({ id: task.id, task_id: rec.id, record_status: rec.status, record_error: rec.error || null, pass: !!sc.pass, detail: sc.detail || null, text_head: String(result.text).slice(0, 260) });
}
const passed = tasks.filter((t) => t.pass).length;
const out = { schema: 'cipher-r11-battery-rescore/1', at: new Date().toISOString(), source: 'A1-repaired3-20261218.json raw ids + stored task records (rescore after runtime restart; live script lost before final)', total: tasks.length, passed, tasks };
fs.writeFileSync(OUT, JSON.stringify(out, null, 2));
console.log(JSON.stringify({ total: out.total, passed: out.passed, tasks: out.tasks.map((t) => ({ id: t.id, task_id: t.task_id, status: t.record_status, err: t.record_error, pass: t.pass, detail: t.detail, text: (t.text_head || '').slice(0, 180) })) }, null, 1));