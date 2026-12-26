// m4-markdown-review.mjs - one bounded live MiniMax-M4 engineering review through
// Cipher's own gated /api/cloud/mission route (contest entry: a real M4 engineering
// task on the freshly pushed commit). Sends the PUBLIC renderer source
// (src/ui/desktop/markdown.js at commit 3e8c30d) to MiniMax M4, asks for concrete
// reproducible findings, and writes receipt evidence to evidence/m4-markdown-review-20261222.json.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execSync } from 'node:child_process';

const BASE = process.env.CIPHER_API || 'http://127.0.0.1:8741';
const token = fs.readFileSync('E:/CipherHome/state/http-auth/operator.token', 'utf8').trim();
const repo = 'E:/pc-manager';
const srcPath = path.join(repo, 'src/ui/desktop/markdown.js');
const code = fs.readFileSync(srcPath, 'utf8');
const commit = execSync('git -C E:/pc-manager rev-parse HEAD', { encoding: 'utf8' }).trim();

const objective = [
  'ENGINEERING REVIEW TASK (a real task on a real repository).',
  'Review the JavaScript file below for correctness and security defects. It is a DOM-only Markdown renderer for a chat transcript.',
  'Requirements it must satisfy:',
  '1. It must NEVER use innerHTML or eval; it builds DOM nodes and sets textContent only.',
  '2. It must only create links for http/https URLs (never javascript:, data:, file:).',
  '3. It must render headings, unordered and ordered lists, fenced code blocks, bold, italic, inline code and links.',
  '4. A reply with no markdown syntax must stay ONE plain text node (unchanged).',
  '5. It must not corrupt ordinary technical text (identifiers, arithmetic, paths, file names).',
  '',
  'Return up to 6 concrete findings, most severe first. For each finding use this exact shape:',
  'FINDING n | SEVERITY: high|medium|low | TITLE: <one line>',
  'INPUT: <the exact string that reproduces it, quoted>',
  'ACTUAL: <what the renderer produces>',
  'EXPECTED: <what it should produce>',
  'FIX: <one sentence>',
  'After the findings, one line: VERDICT: SHIP or FIX_FIRST.',
  'Do not call any tools. Answer in plain text only.',
  '',
  'Repo: github.com/AnonymousNomad/cipher-platform  commit: ' + commit,
  'File: src/ui/desktop/markdown.js',
  '```js',
  code,
  '```',
].join('\n');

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

const started = Date.now();
const m = await api('/api/cloud/mission', {
  method: 'POST',
  body: {
    provider: 'minimax',
    model: 'MiniMax-M4',
    objective,
    acceptance_criteria: [
      'Concrete reproducible findings with exact input strings',
      'A final VERDICT line (SHIP or FIX_FIRST)',
      'No tools are called',
    ],
  },
});
const j = m.json || {};
const text = j.run && j.run.text ? String(j.run.text) : '';
const receipt = Array.isArray(j.receipts) && j.receipts.length ? j.receipts[j.receipts.length - 1] : null;
const out = {
  schema: 'cipher-m4-engineering-review/1',
  at: new Date().toISOString(),
  task: 'review src/ui/desktop/markdown.js for correctness and security defects',
  repo_commit: commit,
  file_sha256: crypto.createHash('sha256').update(code).digest('hex'),
  file_bytes: Buffer.byteLength(code),
  slot: 'minimax',
  model: 'MiniMax-M4',
  elapsed_ms: Date.now() - started,
  http: m.status,
  ok: j.ok ?? null,
  error: j.error ?? null,
  run: j.run ? { run_id: j.run.run_id ?? null, status: j.run.status ?? null, steps: j.run.steps ?? null, text } : null,
  receipt_count: Array.isArray(j.receipts) ? j.receipts.length : null,
  receipt: receipt ? {
    kind: receipt.kind ?? null, status: receipt.status ?? null, model: receipt.model ?? null,
    provider: receipt.provider ?? null, model_result: receipt.model_result ?? null,
    real_model_gate: receipt.real_model_gate ?? null, network_egress: receipt.network_egress ?? null,
    egress_host: receipt.egress_host ?? null, usage: receipt.usage ?? null,
    cost_state: receipt.cost_state ?? null, calls: receipt.evidence ? receipt.evidence.summary ?? null : null,
    evidence_sha256: receipt.evidence_sha256 ?? null, result_sha256: receipt.result_sha256 ?? null,
    receipt_id: receipt.id ?? null,
  } : null,
  honesty: j.honesty ?? null,
};
fs.writeFileSync('E:/cipher-platform/evidence/m4-markdown-review-20261222.json', JSON.stringify(out, null, 2) + '\n', 'utf8');
console.log(JSON.stringify({ ok: out.ok, error: out.error, elapsed_ms: out.elapsed_ms, steps: out.run && out.run.steps, receipt: out.receipt, text_head: text.slice(0, 300) }, null, 1));
// Set the exit code and let Node exit on its own: process.exit() here trips a
// libuv assertion while fetch keep-alive sockets are still closing (Windows).
process.exitCode = out.ok === true ? 0 : 1;
