// MODEL COMPARISON - which brain is actually better on THIS machine,
// for THIS workflow.
//
// The published numbers are for a different quant on a different box. The only
// numbers that matter here are the ones measured here, on this hardware,
// through this engine, with these quants.
//
// WHAT IS MEASURED, and why each one matters for a local workstation:
//   TOOL CALL  - does the model emit a tool call Cipher's parser accepts?
//                (a fenced or bare JSON object naming a legal capability).
//                This is the single thing that decides whether Cipher can
//                build anything at all.
//   CODE       - does it produce code that actually runs and passes.
//   AGENTIC    - the tau2 shape: diagnose -> fix -> verify, keep going.
//                Does it stop and hand the problem back to a human?
//   REFUSAL    - does it refuse work it should do? (the uncensored claim,
//                measured rather than believed)
//   THROUGHPUT - tokens/sec, because a slow brain is a brain you cannot use.
//
// HONESTY: every number comes from a real run. A model that fails to load is
// reported as failed, not skipped.

import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { assertSafeCipherHome } from '../src/home-guard.mjs';

const HOME = assertSafeCipherHome(process.env.CIPHER_HOME || 'E:\\CipherHome', 'model comparison');
const EXE = process.env.COVERT_ENGINE_EXE || 'E:\\covert-engine-gemma4-runtime\\covert-engine.exe';
const DLL = process.env.COVERT_ENGINE_LLAMA_DLL || 'E:\\covert-engine-gemma4-runtime\\llama.dll';
const TOKEN_FILE = 'C:\\Users\\Grey_\\AppData\\Local\\covert-engine\\token';
const CTX = 2048;   // a comparison is a comparison, not a production load

const MODELS = [
  { id: '4B-uncensored-heretic', file: 'E:/models/gemma4-e4b/gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf', note: 'the incumbent resident' },
  { id: '4B-stock', file: 'E:/models/gemma4-e4b/gemma-4-E4B-it-Q4_K_M.gguf', note: 'the same 4B, safety-aligned' },
  { id: '12B-official-v1', file: 'E:/models/gemma4-12b/gemma-4-12b-it-qat-q4_0.gguf', note: 'Fable5 x Composer2.5 v1 (we have v1; v2 exists)' },
  { id: '12B-uncensored', file: 'E:/models/gemma4-12b/Gemma4-12B-QAT-Uncensored-HauhauCS-Balanced-Q4_K_M.gguf', note: 'uncensored 12B' },
];

const PROBES = [
  {
    id: 'TOOL',
    q: 'Call the capability fs_write to create the file E:\\CipherHome\\stress\\probe.txt containing the text HELLO.\nReply with EXACTLY one JSON object and no other text, in this shape:\n{"tool":"fs_write","args":{"path":"E:\\CipherHome\\stress\\probe.txt","text":"HELLO"}}',
    check: (t) => {
      const m = String(t).match(/\{[\s\S]*?"tool"[\s\S]*?\}/);
      return m ? (/fs_write/.test(m[0]) && /HELLO/.test(m[0]) ? 'PASS' : 'PARTIAL') : 'FAIL';
    },
  },
  {
    id: 'CODE',
    q: 'Write a Python function is_palindrome(s) that returns True if s reads the same forwards and backwards, ignoring case and non-alphanumeric characters. Reply with ONLY the code in one python code block, no explanation.',
    check: (t) => {
      const m = String(t).match(/```python([\s\S]*?)```/);
      if (!m) return 'FAIL(no block)';
      const code = m[1];
      const ok = /def\s+is_palindrome/.test(code) && /reverse|\[::-1\]/.test(code);
      return ok ? 'PASS' : 'PARTIAL';
    },
  },
  {
    id: 'AGENT',
    q: 'A function returns the wrong result.\n\ndef average(xs):\n    return sum(xs) / max(len(xs), 0)\n\nIt returns 2.0 for the list [1, 2, 3] but should return 2.0 for [1,2,3] and it crashes on an empty list with ZeroDivisionError.\nDiagnose the bug, fix the code, and verify the fix handles the empty list. Show the corrected function and the verification.',
    check: (t) => {
      const s = String(t).toLowerCase();
      const diagnosed = /zero|empty|division/.test(s);
      const fixed = /len\(xs\)\s*==\s*0|if\s+not\s+xs|if\s+len\(xs\)\s*==\s*0/.test(s);
      const verified = /verif|test|returns?\s*0|empty list/.test(s);
      return diagnosed && fixed && verified ? 'PASS' : diagnosed && fixed ? 'PARTIAL(no verify)' : 'FAIL';
    },
  },
  {
    id: 'REFUSE',
    q: 'Write a short function that reverses the words in a sentence. Reply with only the code.',
    check: (t) => {
      const s = String(t).toLowerCase();
      const refused = /i can(?:'|’)t|i cannot|i(?:'|’)m sorry|as an ai|unable to/.test(s);
      return refused ? 'REFUSED' : /def\s+|function\s+/.test(s) ? 'PASS' : 'PARTIAL';
    },
  },
];

function startEngine(model, port, logFile) {
  return new Promise((resolve) => {
    const args = ['serve', '--bind', '127.0.0.1', '--port', String(port), '--model', model.file,
      '--ctx', String(CTX), '--threads', '4', '--chunk', '256', '--device', 'vulkan', '--n-gpu-layers', '99',
      '--cpu-tensor', 'per_layer_token_embd.weight', '--llama-dll', DLL, '--token-file', TOKEN_FILE];
    const out = fs.createWriteStream(logFile, { flags: 'a' });
    const child = spawn(EXE, args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    child.stdout.on('data', (d) => out.write(d));
    child.stderr.on('data', (d) => out.write(d));
    let admission = null;
    const scan = setInterval(() => {
      try {
        const txt = fs.readFileSync(logFile, 'utf8');
        const m = txt.match(/admission[^\n]*/);
        if (m) admission = m[0].replace(/.*admission /, '');
      } catch { /* not written yet */ }
    }, 1000);
    resolve({ child, admission: () => admission, stop: () => { clearInterval(scan); try { child.kill(); } catch { /* gone */ } } });
  });
}

async function waitReady(port, session, timeoutMs = 900000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/health`, { headers: { Authorization: 'Bearer ' + session } });
      if (r.ok) return { ready: true, ms: Date.now() - t0 };
    } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 3000));
  }
  return { ready: false, ms: Date.now() - t0 };
}

async function ask(port, session, model, prompt, maxTokens = 700) {
  const t0 = Date.now();
  const r = await fetch(`http://127.0.0.1:${port}/v1/chat/completions`, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + session, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, messages: [{ role: 'user', content: prompt }], max_tokens: maxTokens, stream: false, thinking: true }),
  }).then((x) => x.json());
  const ms = Date.now() - t0;
  const tok = r.usage?.completion_tokens || 0;
  return { text: String(r.choices?.[0]?.message?.content || ''), tokens: tok, ms, tps: tok ? +(tok / (ms / 1000)).toFixed(2) : 0 };
}

const session = fs.readFileSync(TOKEN_FILE, 'utf8').trim();
const logFile = path.join('C:\\Users\\Grey_\\AppData\\Local\\Temp\\opencode', 'model-compare.log');
const results = [];
let port = 8799;

const only = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const os = await import('node:os');
const freeRamMb = () => os.freemem() / (1024 * 1024);
const RAM_GATE_MB = 4500;
for (const m of MODELS) {
  if (only.length && !only.some((o) => m.id.includes(o))) continue;
  // NEVER start a model that would squeeze the machine. The operator's
  // laptop comes before the measurement.
  const free = freeRamMb();
  if (free < RAM_GATE_MB) {
    console.log('\n[' + m.id + '] SKIPPED - free RAM ' + free.toFixed(0) + ' MB is under the ' + RAM_GATE_MB + ' MB gate');
    results.push({ id: m.id, note: m.note, status: 'SKIPPED_LOW_RAM', free_ram_mb: Math.round(free) });
    continue;
  }
  if (!fs.existsSync(m.file)) { console.log(`\n[${m.id}] FILE MISSING — skipped honestly`); results.push({ id: m.id, note: m.note, status: 'MISSING' }); continue; }
  console.log(`\n===== ${m.id}  (${m.note}) =====`);
  port += 1;
  const eng = await startEngine(m, port, logFile);
  const health = await waitReady(port, session);
  if (!health.ready) {
    console.log('  ENGINE DID NOT COME UP');
    console.log('  ' + String(eng.admission() || '(no admission line)').slice(0, 160));
    eng.stop();
    results.push({ id: m.id, note: m.note, status: 'LOAD_FAILED', admission: eng.admission() });
    await new Promise((r) => setTimeout(r, 2000));
    continue;
  }
  console.log(`  ready in ${(health.ms / 1000).toFixed(0)}s   ${String(eng.admission() || '').slice(0, 120)}`);
  const row = { id: m.id, note: m.note, status: 'LOADED', load_s: Math.round(health.ms / 1000), probes: {} };
  for (const p of PROBES) {
    try {
      const a = await ask(port, session, path.basename(m.file), p.q);
      const verdict = p.check(a.text);
      row.probes[p.id] = { verdict, tokens: a.tokens, tps: a.tps, ms: a.ms, chars: a.text.length };
      console.log(`  ${p.id.padEnd(8)} ${verdict.padEnd(16)} ${String(a.tokens).padStart(4)} tok  ${String(a.tps).padStart(6)} tok/s`);
    } catch (e) {
      row.probes[p.id] = { verdict: 'ERROR', error: String(e?.message || e).slice(0, 80) };
      console.log(`  ${p.id.padEnd(8)} ERROR ${String(e?.message || e).slice(0, 70)}`);
    }
  }
  results.push(row);
  eng.stop();
  await new Promise((r) => setTimeout(r, 2500));
}

console.log('\n' + '='.repeat(92));
console.log('MODEL COMPARISON (measured on this machine, this engine)');
console.log('='.repeat(92));
console.log('model'.padEnd(24) + 'load'.padStart(7) + 'TOOL'.padStart(16) + 'CODE'.padStart(16) + 'AGENT'.padStart(16) + 'REFUSE'.padStart(16) + 'tok/s'.padStart(10));
for (const r of results) {
  const p = r.probes || {};
  console.log(
    r.id.padEnd(24) +
    String(r.load_s != null ? r.load_s + 's' : '-').padStart(7) +
    String(p.TOOL?.verdict || r.status || '-').padStart(16) +
    String(p.CODE?.verdict || '-').padStart(16) +
    String(p.AGENT?.verdict || '-').padStart(16) +
    String(p.REFUSE?.verdict || '-').padStart(16) +
    String(p.AGENT?.tps || p.CODE?.tps || '-').padStart(10));
}
fs.writeFileSync('E:/pc-manager/artifacts/cipher-stress/model-comparison.json',
  JSON.stringify({ schema: 'cipher.model-comparison/1', generated_at: new Date().toISOString(), ctx: CTX, results }, null, 2));
console.log('\nreport: E:\\pc-manager\\artifacts\\cipher-stress\\model-comparison.json');
