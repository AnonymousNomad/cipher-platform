// WHY did the resident not emit a tool call? Print the raw replies.
import * as covertClient from 'file:///E:/pc-manager/src/engine/covert-client.mjs';
import { runClaw } from 'file:///E:/pc-manager/src/delegation/claw-loop.mjs';

const seen = [];
const out = await runClaw({
  objective: 'Implement parseAmount in src/parse.js so the existing test passes.',
  workspace: 'E:/w',
  acceptance: ['test passes'],
  constraints: ['Do not modify test/parse.test.js.'],
  maxSteps: 3,
  maxToolCalls: 8,
  model: async ({ messages }) => {
    const r = await covertClient.chat({ messages, maxTokens: 400, timeoutMs: 120000 });
    const body = r?.body || r;
    const text = String(body?.choices?.[0]?.message?.content ?? '');
    seen.push({ text, usage: body?.usage ?? null });
    return { text };
  },
  runTool: async () => ({ ok: true }),
});

console.log('=== THE RESIDENT\'S RAW REPLIES IN THE CLAW PROMPT ===');
for (const [i, s] of seen.entries()) {
  console.log(`--- turn ${i + 1} (${s.text.length} chars, usage ${JSON.stringify(s.usage)}) ---`);
  console.log(s.text.slice(0, 1200));
  console.log(`    contains '{' : ${s.text.includes('{')}   contains '"tool"' : ${s.text.includes('"tool"')}`);
}
console.log(`\nstopReason=${out.stopReason}`);
