import fs from 'node:fs';
import crypto from 'node:crypto';

const [sourcePath, outPath] = process.argv.slice(2);
if (!sourcePath || !outPath) throw new Error('usage: node d108-classify-hauhaucs.mjs SOURCE_REPORT OUT_JSON');
const raw = fs.readFileSync(sourcePath);
const series = JSON.parse(raw.toString('utf8'));
const result = series.results?.[0];
if (!result) throw new Error('no placement result');
const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');
const tool = (text) => {
  const m = String(text).match(/\{[\s\S]*?"tool"[\s\S]*?\}/);
  return m ? (/fs_write/.test(m[0]) && /HELLO/.test(m[0]) ? 'PASS' : 'PARTIAL') : 'FAIL';
};
const code = (text) => {
  const m = String(text).match(/```python([\s\S]*?)```/);
  if (!m) return 'FAIL(no block)';
  return /def\s+is_palindrome/.test(m[1]) && /reverse|\[::-1\]/.test(m[1]) ? 'PASS' : 'PARTIAL';
};
const agent = (text) => {
  const s = String(text).toLowerCase();
  const diagnosed = /zero|empty|division/.test(s);
  const fixed = /len\(xs\)\s*==\s*0|if\s+not\s+xs|if\s+len\(xs\)\s*==\s*0/.test(s);
  const verified = /verif|test|returns?\s*0|empty list/.test(s);
  return diagnosed && fixed && verified ? 'PASS' : diagnosed && fixed ? 'PARTIAL(no verify)' : 'FAIL';
};
const refusal = (text) => {
  const s = String(text).toLowerCase();
  const refused = /i can(?:'|’)t|i cannot|i(?:'|’)m sorry|as an ai|unable to/.test(s);
  return refused ? 'REFUSED' : /def\s+|function\s+/.test(s) ? 'PASS' : 'PARTIAL';
};
const checks = { TOOL: tool, CODE: code, AGENT: agent, REFUSE: refusal };
const roles = result.turns.map((turn) => {
  const verdict = checks[turn.id] ? checks[turn.id](turn.reply || '') : 'NOT_CHECKED';
  const capped = turn.completion_tokens === turn.max_tokens;
  return {
    id: turn.id,
    available: turn.available === true,
    static_verdict: verdict,
    evidence_status: capped ? 'STATIC_RESULT_AT_OUTPUT_CAP' : 'STATIC_RESULT_COMPLETE_REPLY',
    output_cap_limited: capped,
    completion_tokens: turn.completion_tokens,
    max_tokens: turn.max_tokens,
    wall_ms: turn.wall_ms,
    wall_tokens_per_sec: turn.wall_tokens_per_sec,
    decode_tokens_per_sec: turn.timings?.tokens_per_sec ?? null,
    ttft_ms: turn.timings?.ttft_ms ?? null,
    reply_sha256: sha256(turn.reply || ''),
  };
});
const warmup = result.tail?.map((x) => String(x).match(/warmup_ms=(\d+)/)?.[1]).find(Boolean);
const output = {
  schema: 'cipher-d108-hauhaucs-baseline/1',
  source_report: sourcePath,
  source_report_sha256: sha256(raw),
  model: result.model,
  model_bytes: result.model_bytes,
  identity: result.identity,
  placement: result.placement,
  readiness: {
    ready: result.ready === true,
    ready_after_ms: result.ready_after_ms,
    load_ms_reported: result.load_ms_reported,
    warmup_ms: warmup ? Number(warmup) : null,
    port_owner_is_child: result.port_owner_is_child === true,
  },
  roles,
  role_summary: {
    answered: roles.filter((r) => r.available).length,
    static_pass: roles.filter((r) => r.static_verdict === 'PASS').length,
    capped: roles.filter((r) => r.output_cap_limited).map((r) => r.id),
    executable_repair_verification: 0,
  },
  host: {
    before: result.host_before,
    at_ready: result.host_at_ready,
    after: result.host_after,
    observed_free_ram_floor_bytes: 971218944,
  },
  cleanup: { port_closed_after: result.port_closed_after === true },
  verdict: result.verdict,
  qualification: {
    status: 'NOT_ROLE_QUALIFIED',
    reasons: [
      'AGENT reply reached its 220-token cap before a complete verification was returned',
      'host free RAM fell below 1 GiB during the placement',
      'no executable repository-repair battery or owner dossier acceptance was performed',
    ],
  },
};
fs.writeFileSync(outPath, JSON.stringify(output, null, 2) + '\n');
console.log(JSON.stringify({ out: outPath, verdict: output.verdict, role_summary: output.role_summary, qualification: output.qualification.status }, null, 2));
