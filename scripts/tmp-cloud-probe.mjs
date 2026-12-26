import { createClient } from 'file:///E:/pc-manager/src/tui/client.mjs';
const c = createClient();
const t0 = Date.now();
const r = await c.post('/api/cloud/mission', { provider: 'nvidia', model: 'nvidia/nemotron-3.5-bolt-e4b', objective: 'Reply with exactly one word: pong', acceptance_criteria: ['reply is the word pong'] }, { timeoutMs: 900000 });
const d = r.data || {};
const run = d.run || {};
console.log(JSON.stringify({ ms: Date.now() - t0, ok: d.ok, err: r.error || null, mission_error: (d.mission && d.mission.error) || null, run_text: (run.text || '').slice(0, 300), model_result: run.model_result || null, calls: run.summary || null, refusal: (d.honesty && d.honesty.provider_refusal) || null }).slice(0, 1800));
