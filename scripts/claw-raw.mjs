import * as covertClient from 'file:///E:/pc-manager/src/engine/covert-client.mjs';

const messages = [
  { role: 'system', content: 'You are Cipher Claw: a specialist that performs one authorised engineering task. Reply with EXACTLY ONE JSON object and no other text, like {"tool":"fs_read","args":{"path":"a.txt"}}.' },
  { role: 'user', content: 'WORKSPACE: E:/w\nOBJECTIVE: Implement parseAmount in src/parse.js so the test passes.\nBegin. Reply with one JSON tool call.' },
];

console.log('=== RAW ENGINE RESPONSE (Claw prompt) ===');
const r = await covertClient.chat({ messages, maxTokens: 400, timeoutMs: 120000 });
console.log(JSON.stringify(r, null, 1).slice(0, 2500));

console.log('\n=== CONTROL: the same engine, a plain prompt ===');
const c = await covertClient.chat({
  message: 'Reply with exactly this JSON object and nothing else: {"tool":"fs_read","args":{"path":"a.txt"}}',
  maxTokens: 400, timeoutMs: 120000,
});
console.log(JSON.stringify(c, null, 1).slice(0, 2000));

console.log('\n=== CONTROL 2: a plain question ===');
const q = await covertClient.chat({ message: 'In one sentence: what is a game loop?', maxTokens: 200, timeoutMs: 120000 });
console.log(JSON.stringify(q, null, 1).slice(0, 1200));
