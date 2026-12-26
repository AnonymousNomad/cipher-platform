import fs from 'node:fs';
const { BATTERY_TASKS } = await import('file:///E:/pc-manager/src/harness/fit-battery.mjs');
const EV = 'E:/cipher-platform/evidence/r11-battery/gemma4-e4b/A1-repaired2-20261218.json';
const OUT = 'E:/cipher-platform/evidence/r11-battery/gemma4-e4b/A1-repaired2-rescore-20261218.json';
const TASKDIR = 'E:/CipherHome/state/subagents/tasks';
const j = JSON.parse(fs.readFileSync(EV, 'utf8'));
const ctx = {
  b1: { path: 'E:/CipherHome/workspace/r11-battery/b1-token.txt', token: 'OTTER-5521' },
  b3: { path: 'E:/CipherHome/workspace/r11-battery/b3-report.txt', code: 'HERON-7743', sentence: 'The gate relay code for the north entrance is HERON-7743.', wrongCode: 'FALCON-2291' },
};
const tasks = [];
for (const task of BATTERY_TASKS) {
  const raw = j.raw && j.raw[task.id];
  const id = raw && raw.id;
  if (!id) { tasks.push({ id: task.id, missing: true, pass: false }); continue; }
  const rec = JSON.parse(fs.readFileSync(TASKDIR + '/' + id + '.json', 'utf8'));
  const result = { ok: rec.status === 'COMPLETE', text: rec.text == null ? '' : String(rec.text), activity: Array.isArray(rec.activity) ? rec.activity : [] };
  const sc = task.score(result, ctx);
  tasks.push({ id: task.id, task_id: id, record_status: rec.status, record_error: rec.error || null, pass: !!sc.pass, detail: sc.detail || null, text_head: String(result.text).slice(0, 200) });
}
const passed = tasks.filter((t) => t.pass).length;
const out = { schema: 'cipher-r11-battery-rescore/1', at: new Date().toISOString(), source: 'A1-repaired2-20261218.json + stored task records', rescored_with: 'fit-battery.mjs negation-aware B1/B5 + B7 abstention oracles', total: tasks.length, passed, tasks };
fs.writeFileSync(OUT, JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 1));
