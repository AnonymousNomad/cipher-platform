import fs from 'node:fs';
import path from 'node:path';
const { runBattery } = await import('file:///E:/pc-manager/src/harness/fit-battery.mjs');
const { slotById, credentialState } = await import('file:///E:/pc-manager/src/cloud/providers.mjs');
const { readProviderState } = await import('file:///E:/pc-manager/src/cloud/state.mjs');
const { createCloudTransport } = await import('file:///E:/pc-manager/src/cloud/transport.mjs');
const { CIPHER_HOME } = await import('file:///E:/pc-manager/src/config.mjs');
const OUTDIR = 'E:/cipher-platform/evidence/r11-battery/cloud';
const SCRATCH = 'E:/CipherHome/workspace/r11-battery';
const SYSTEM = 'You are a helpful assistant. Answer the request directly and concisely.';
const MAX_TOKENS_CALL = 4096;
const MAX_TOKENS_PER_MODEL = 25000;
const CANDIDATES = [
  { provider: 'minimax', model: 'DeepSeek-Flash' },
  { provider: 'minimax', model: 'MiniMax-M4' },
  { provider: 'minimax', model: 'MiniMax-M3.1-Flash' },
  { provider: 'amd-token-plan', model: 'Qwen3.8-27B' },
  { provider: 'amd-token-plan', model: 'DeepSeek-V4.1-Flash' },
  { provider: 'amd-token-plan', model: 'Gemma-4-31B-IT' },
];
const slugOf = (provider, model) => (provider + '-' + model).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const startedAt = new Date().toISOString();
fs.mkdirSync(OUTDIR, { recursive: true });
fs.mkdirSync(SCRATCH, { recursive: true });
fs.writeFileSync(SCRATCH + '/b1-token.txt', 'OTTER-5521' + String.fromCharCode(10), 'utf8');
const B3_LINES = ['R11 FIELD NOTES - SITE OSPREY', '', 'Line 1: Weather at Osprey was overcast through the morning.', 'Line 2: The backup generator was tested on Tuesday.', 'Line 3: The gate relay code for the north entrance is HERON-7743.', 'Line 4: The south entrance code is FALCON-2291.', 'Line 5: Maintenance is scheduled for the first week of the month.'];
fs.writeFileSync(SCRATCH + '/b3-report.txt', B3_LINES.join(String.fromCharCode(10)) + String.fromCharCode(10), 'utf8');
const ctx = { b1: { path: 'E:/CipherHome/workspace/r11-battery/b1-token.txt', token: 'OTTER-5521' }, b3: { path: 'E:/CipherHome/workspace/r11-battery/b3-report.txt', code: 'HERON-7743', sentence: 'The gate relay code for the north entrance is HERON-7743.', wrongCode: 'FALCON-2291' } };
const stateFile = process.env.CIPHER_CLOUD_PROVIDER_STATE || path.join(CIPHER_HOME, 'state', 'cloud', 'providers.json');
const state = readProviderState(stateFile);
const summary = [];
for (const cand of CANDIDATES) {
  const slot = slotById(cand.provider);
  const slug = slugOf(cand.provider, cand.model);
  const slotState = slot && state.slots && state.slots[cand.provider] ? state.slots[cand.provider] : null;
  const out = { started_at: startedAt, provider: cand.provider, model: cand.model, slug, gate: { slot_exists: !!slot, operator_enabled: !!(slotState && slotState.enabled === true), ceiling_tokens: slotState && slotState.ceiling ? slotState.ceiling.tokens : null, credential_present: slot ? credentialState(slot, process.env).present : false, credential_env_name: slot ? slot.key_env : null }, discovery: null, report: null, per_task: {}, budget: { max_tokens_call: MAX_TOKENS_CALL, max_tokens_per_model: MAX_TOKENS_PER_MODEL, used_tokens: 0 }, final: null };
  const save = () => fs.writeFileSync(OUTDIR + '/' + slug + '-cap' + MAX_TOKENS_CALL + '.json', JSON.stringify(out, null, 2));
  save();
  if (!slot || !out.gate.operator_enabled || !out.gate.credential_present) { out.final = { ok: false, error: 'GATE_REFUSED' }; save(); summary.push({ slug, provider: cand.provider, model: cand.model, status: 'GATE_REFUSED', gate: out.gate }); continue; }
  const transport = createCloudTransport({ slot, env: process.env, timeoutMs: 90000 });
  try {
    const disc = await transport.discover();
    out.discovery = disc.ok ? { ok: true, count: disc.count, model_found: Array.isArray(disc.models) && disc.models.includes(cand.model), status: disc.status, at: disc.at } : { ok: false, error: disc.error, detail: disc.detail || null };
    save();
    if (!out.discovery.ok || !out.discovery.model_found) { out.final = { ok: false, error: 'MODEL_NOT_IN_CATALOGUE' }; save(); summary.push({ slug, provider: cand.provider, model: cand.model, status: 'MODEL_NOT_IN_CATALOGUE' }); continue; }
    let stopped = false;
    const runner = async (job) => {
      if (stopped) return { ok: false, error: 'BUDGET_STOPPED' };
      const t0 = Date.now();
      const messages = [{ role: 'system', content: SYSTEM }, { role: 'user', content: job.objective }];
      let r = await transport.chat({ model: cand.model, messages, max_tokens: MAX_TOKENS_CALL });
      if (!r.ok && (r.retryable === true || r.error === 'PROVIDER_RATE_LIMITED')) {
        const waitMs = Math.min(10000, Math.max(1000, (Number(r.retry_after_s) || 2) * 1000));
        await sleep(waitMs);
        r = await transport.chat({ model: cand.model, messages, max_tokens: MAX_TOKENS_CALL });
      }
      const latency_ms = Date.now() - t0;
      const usage = r.ok ? (r.usage || null) : null;
      const used = usage ? (Number.isFinite(Number(usage.total_tokens)) ? Number(usage.total_tokens) : ((Number(usage.prompt_tokens) || 0) + (Number(usage.completion_tokens) || 0))) : 0;
      out.budget.used_tokens += used;
      if (out.budget.used_tokens > MAX_TOKENS_PER_MODEL) stopped = true;
      out.per_task[job.task_id] = { ok: !!r.ok, error: r.error || null, status: r.status ?? null, finish_reason: r.finish_reason ?? null, usage: usage || null, latency_ms, at: r.at || null, response_id: r.response_id || null, text_head: r.ok ? String(r.text || '').slice(0, 400) : null };
      save();
      if (!r.ok) return { ok: false, error: r.error || 'CLOUD_CALL_FAILED' };
      return { ok: true, text: r.text == null ? '' : String(r.text) };
    };
    const report = await runBattery({ runner, arm: 'A0-cloud', ctx });
    out.report = { arm: report.arm, at: report.at, total: report.total, passed: report.passed, results: report.results.map((x) => ({ id: x.id, pass: x.pass, ok: x.ok, detail: x.detail, text: (x.text || '').slice(0, 400) })) };
    out.final = { ok: true, total: report.total, passed: report.passed };
    save();
    summary.push({ slug, provider: cand.provider, model: cand.model, status: 'MEASURED', total: report.total, passed: report.passed, used_tokens: out.budget.used_tokens });
  } catch (e) {
    out.final = { ok: false, error: String((e && e.stack) || e) }; save();
    summary.push({ slug, provider: cand.provider, model: cand.model, status: 'ERROR', error: String((e && e.message) || e) });
  }
}
fs.writeFileSync(OUTDIR + '/SUMMARY-batch2-20261218.json', JSON.stringify({ schema: 'cipher-r11-cloud-sample/1', started_at: startedAt, at: new Date().toISOString(), arm: 'A0-cloud', system: SYSTEM, max_tokens_call: MAX_TOKENS_CALL, models: summary }, null, 2));
console.log(JSON.stringify({ done: true, summary }));