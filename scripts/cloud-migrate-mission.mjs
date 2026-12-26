// cloud-migrate-mission.mjs - one bounded live cloud mission through the product's
// own /api/cloud/mission route (operator directive 2026-12-18 migration proof).
// Usage: node cloud-migrate-mission.mjs <slot> <model> [objective]
import fs from 'node:fs';

const [slot, model, objectiveArg] = process.argv.slice(2);
if (!slot || !model) { console.error('usage: node cloud-migrate-mission.mjs <slot> <model>'); process.exit(2); }
const BASE = process.env.CIPHER_API || 'http://127.0.0.1:8741';
const token = fs.readFileSync('E:/CipherHome/state/http-auth/operator.token', 'utf8').trim();
async function api(pathname, { method = 'GET', body, timeout = 480000 } = {}) {
  const res = await fetch(BASE + pathname, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(timeout),
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { json = { raw: text.slice(0, 400) }; }
  return { status: res.status, json };
}
const engine = await api('/api/engine');
const e = engine.json || {};
const summary = {
  engine_http: engine.status,
  provider: e.provider ?? null,
  supervisor: e.supervisor ? { state: e.supervisor.state ?? null, phase: e.supervisor.phase ?? null, model: e.supervisor.model ?? null } : null,
  dossier: e.dossier ? { state: e.dossier.state ?? null } : null,
};
const started = Date.now();
const m = await api('/api/cloud/mission', {
  method: 'POST',
  body: {
    provider: slot,
    model,
    objective: objectiveArg || 'In one short sentence, say what a durable ledger is for.',
    acceptance_criteria: ['the reply names a record that survives', 'the reply is under 40 words'],
  },
});
const j = m.json || {};
const out = {
  schema: 'cipher-cloud-migration-mission/1',
  at: new Date().toISOString(),
  slot, model,
  elapsed_ms: Date.now() - started,
  engine: summary,
  http: m.status,
  ok: j.ok ?? null,
  error: j.error ?? null,
  run: j.run ? { run_id: j.run.run_id ?? null, status: j.run.status ?? null, text: String(j.run.text ?? '').slice(0, 500) } : null,
  receipt_count: Array.isArray(j.receipts) ? j.receipts.length : null,
  receipts: Array.isArray(j.receipts) ? j.receipts.slice(0, 4).map((r) => ({ kind: r.kind ?? null, status: r.status ?? null, model: r.model ?? null, provider: r.provider ?? null, usage: r.usage ?? null, cost: r.cost ?? null, egress: r.egress ?? null })) : null,
  honesty: j.honesty ?? null,
};
console.log(JSON.stringify(out, null, 1));
fs.writeFileSync('E:/cipher-platform/evidence/cloud-migration-mission-' + slot + '-' + String(model).replace(/[^a-zA-Z0-9._-]/g, '_') + '-20261218.json', JSON.stringify(out, null, 2) + '\n', 'utf8');
process.exit(out.ok === true ? 0 : 1);
