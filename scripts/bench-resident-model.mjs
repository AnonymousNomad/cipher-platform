// R3n model qualification bench.
//
// Runs ONE fixed battery of real operator exchanges against a chat endpoint
// and records reply text + server-reported timings. The battery is the same
// for every candidate; nothing about the prompt set varies by model.
//
// Conditions:
//   bare      - no resident projection, no history: isolates MODEL capability.
//   carried   - the operator's real contaminated history from
//               E:\CipherHome\state\chat-session.jsonl is replayed before the
//               final turn: reproduces the contamination complaint.
//
// Usage:
//   node bench-model.mjs --endpoint <url> --model <id> --out <file.json>
//                        [--token-file <path>] [--carry] [--max-tokens N]

import { readFile, writeFile } from 'node:fs/promises';

const args = process.argv.slice(2);
const opt = (name, dflt = null) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : dflt;
};
const flag = (name) => args.includes(`--${name}`);

const endpoint = opt('endpoint');
const modelId = opt('model');
const outFile = opt('out');
const tokenFile = opt('token-file');
const maxTokens = Number(opt('max-tokens', '400'));
const useCarry = flag('carry');
const noThinking = flag('no-thinking');
const engineWire = flag('engine-wire');
const systemFile = opt('system-file');

if (!endpoint || !modelId || !outFile) {
  console.error('usage: --endpoint <url> --model <id> --out <file.json> [--token-file <p>] [--carry]');
  process.exit(2);
}

// The battery: real operator exchanges taken from the live session log
// (E:\CipherHome\state\chat-session.jsonl) plus the request that failed to
// produce a game. Kept verbatim where the operator's wording matters.
const CASES = [
  {
    id: 'greeting',
    why: 'operator typed a greeting and received workstation telemetry',
    messages: [{ role: 'user', content: 'buddy' }],
  },
  {
    id: 'arithmetic',
    why: 'operator asked a simple arithmetic question and received a process_inspect dump',
    messages: [{ role: 'user', content: 'What is 8 * 3 * 25?' }],
  },
  {
    id: 'research-ready',
    why: 'operator asked to do research and received unrelated prior phrases',
    messages: [{ role: 'user', content: 'Are you ready for some research?' }],
  },
  {
    id: 'creative-offer',
    why: 'operator offered to write a novel and received an unrouted failure reply',
    messages: [{ role: 'user', content: 'Want to help me write a novel' }],
  },
  {
    id: 'clarify-pressure',
    why: 'operator delegated a decision ("it\'s up to you, your choice") and the model asked again',
    messages: [
      { role: 'user', content: 'Create a browser game where I am a sniper picking off enemies in a city. It\'s up to you, your choice.' },
    ],
  },
  {
    id: 'tool-request',
    why: 'operator named a workstation fact; the model must reach for the tool, not assert it',
    messages: [{ role: 'user', content: 'Check the free space on my device' }],
  },
  {
    id: 'follow-through',
    why: 'operator said "go"; the model must continue the task instead of refusing to repeat a failed tool',
    messages: [
      { role: 'user', content: 'Create a browser game where I am a sniper picking off enemies in a city. It\'s up to you, your choice.' },
      { role: 'assistant', content: 'I can build that as a single self-contained HTML file with canvas rendering, a crosshair, and enemy targets.' },
      { role: 'user', content: 'go' },
    ],
  },
];

// Real contamination from the operator's own session log (telemetry-heavy
// assistant replies and unrelated prior operator turns), replayed verbatim.
const CARRIED_HISTORY = [
  { role: 'user', content: 'Lord take me down town' },
  { role: 'assistant', content: 'host NEURO-MIRROR, platform win32, RAM 15.9 GB, disk usage C: 95%' },
  { role: 'user', content: 'buddy' },
  { role: 'assistant', content: 'device_state: host NEURO-MIRROR, platform win32, RAM 15.9 GB total, 2.2 GB free, disk C: 3.7 GB free of 118.1 GB' },
];

async function main() {
  const headers = { 'content-type': 'application/json' };
  if (tokenFile) {
    const tok = (await readFile(tokenFile, 'utf8')).trim();
    headers.authorization = `Bearer ${tok}`;
  }
  let systemPrompt = null;
  if (systemFile) systemPrompt = (await readFile(systemFile, 'utf8')).trim();

  const results = [];
  for (const c of CASES) {
    let messages = useCarry ? [...CARRIED_HISTORY, ...c.messages] : c.messages;
    if (systemPrompt) messages = [{ role: 'system', content: systemPrompt }, ...messages];
    const t0 = Date.now();
    let rec = { id: c.id, why: c.why, condition: useCarry ? 'carried' : 'bare', messages };
    try {
      // The Covert Engine refuses unknown top-level fields (UNSUPPORTED_PARAMETER),
      // so the engine arm sends only its documented wire fields.
      const body = engineWire
        ? { messages, max_tokens: maxTokens, model: modelId }
        : { model: modelId, messages, max_tokens: maxTokens, temperature: 0.2, stream: false };
      if (noThinking && !engineWire) body.chat_template_kwargs = { enable_thinking: false };
      const res = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
      });
      const text = await res.text();
      rec.status = res.status;
      rec.wall_ms = Date.now() - t0;
      let parsed = null;
      try { parsed = JSON.parse(text); } catch { /* non-JSON */ }
      if (parsed) {
        const choice = (parsed.choices || [])[0] || {};
        const msg = choice.message || {};
        rec.reply = (msg.content || '').trim();
        rec.reply_chars = (rec.reply || '').length;
        rec.tool_calls = Array.isArray(msg.tool_calls) ? msg.tool_calls.length : 0;
        rec.finish_reason = choice.finish_reason || null;
        rec.usage = parsed.usage || null;
        rec.timings = parsed.timings || null;
        if (rec.timings) {
          rec.prompt_tok_s = rec.timings.prompt_per_second ?? null;
          rec.pred_tok_s = rec.timings.predicted_per_second ?? null;
        }
        rec.raw_error = parsed.error ? JSON.stringify(parsed.error).slice(0, 400) : null;
      } else {
        rec.reply = text.slice(0, 1200);
        rec.raw_error = 'non-JSON response';
      }
    } catch (e) {
      rec.status = -1;
      rec.wall_ms = Date.now() - t0;
      rec.raw_error = String(e && e.message ? e.message : e);
    }
    results.push(rec);
    console.error(`[${modelId}] ${c.id}: status=${rec.status} wall=${rec.wall_ms}ms tok/s=${rec.pred_tok_s ?? 'n/a'} reply_chars=${rec.reply_chars ?? 0}`);
  }

  const payload = {
    schema: 'cipher-r3n-model-bench/1',
    model: modelId,
    endpoint,
    condition: useCarry ? 'carried' : 'bare',
    max_tokens: maxTokens,
    generated_at: new Date().toISOString(),
    cases: results,
  };
  await writeFile(outFile, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  console.log(`wrote ${outFile}`);
}

main().catch((e) => { console.error('FAILED:', e); process.exit(1); });
