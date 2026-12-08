// Read the phase-05 probe evidence and print the facts that decide what happened.
import fs from 'node:fs';

const file = process.argv[2] || 'E:/cipher-platform/evidence/phase-05-model-switch.json';
const j = JSON.parse(fs.readFileSync(file, 'utf8'));
const s = j.steps || {};
const slim = (id) => (s[id] ? {
  question: s[id].question,
  ms: s[id].ms,
  model: s[id].model,
  identity: s[id].identity ? { state: s[id].identity.state, version: s[id].identity.version, sha256: String(s[id].identity.sha256 || '').slice(0, 16), by: s[id].identity.by } : null,
  engine_gate: s[id].engine_gate,
  evidence: s[id].evidence,
  state: s[id].state,
  failure: s[id].failure,
  reply: s[id].reply,
} : null);
const out = {
  error: j.error ?? null,
  seed: s.seed?.entry ? { version: s.seed.entry.version, by: s.seed.entry.by, sha256: s.seed.entry.sha256.slice(0, 16), payload_bytes: JSON.stringify(s.seed.entry.payload).length } : s.seed,
  resident_ready: s.resident_ready,
  run1: slim('run1'),
  swap: s.swap ? { status: s.swap.status, ok: s.swap.body?.ok, terminated_pid: s.swap.body?.terminated_pid, binding: s.swap.body?.binding, error: s.swap.body?.error, detail: s.swap.body?.detail } : null,
  second_ready: s.second_ready,
  run2: slim('run2'),
  run3: slim('run3'),
  transcript: j.transcript ?? null,
  chain: j.chain ?? null,
  stop: j.stop,
};
console.log(JSON.stringify(out, null, 1));
