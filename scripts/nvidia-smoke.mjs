// nvidia-smoke.mjs — tiny NVIDIA qwen/qwen4-35b-a3b mission through the gated route
import fs from 'node:fs';
const BASE = 'http://127.0.0.1:8741';
const token = fs.readFileSync('E:/CipherHome/state/http-auth/operator.token', 'utf8').trim();
const started = Date.now();
const res = await fetch(BASE + '/api/cloud/mission', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
  body: JSON.stringify({ provider: 'nvidia', model: 'qwen/qwen4-35b-a3b', objective: 'Reply with the single word: ok', acceptance_criteria: ['A reply text is returned'] }),
  signal: AbortSignal.timeout(420000),
});
const text = await res.text();
let j = {}; try { j = JSON.parse(text); } catch {}
console.log(JSON.stringify({ status: res.status, ok: j.ok ?? null, error: j.error ?? null, elapsed_ms: Date.now() - started, text: j.run && j.run.text ? String(j.run.text).slice(0, 300) : null, usage: j.honesty && j.honesty.usage ? j.honesty.usage : (j.receipts && j.receipts.length ? j.receipts[j.receipts.length-1].usage : null), model_result: j.honesty && j.honesty.model_result }));
