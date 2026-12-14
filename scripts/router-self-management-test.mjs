// Focused runtime/self-management router test with an isolated C: home.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-router-self-'));
fs.mkdirSync(path.join(home, 'state'), { recursive: true });
process.env.CIPHER_HOME = home;
process.env.CIPHER_HOST = '127.0.0.1';
process.env.CIPHER_PORT = '8790';
process.env.CIPHER_EDITION = 'operator';
process.env.CIPHER_CYBER_SOP_HOME = path.join(home, 'missing-harness');

const { startServer } = await import('../src/server.mjs');
const { server, url } = await startServer();
const base = url.replace(/\/$/, '');
const prompts = [
  'what is your microphone state?',
  'do you have local speech-to-text?',
  'how do I change your microphone?',
  'which engine are you running on?',
  'are you using our custom runtime?',
  'what is llama-server still responsible for?',
  'what models can you run on this computer?',
  'why isn’t this feature working?',
  'can you configure this for me?',
];
const results = [];
try {
  for (const message of prompts) {
    const r = await fetch(`${base}/api/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message }) }).then((x) => x.json());
    results.push({ message, tool: r.tool || null, reply: String(r.reply || '') });
    console.log(`--- ${message} -> ${r.tool || 'model/freeform'} ---`);
    console.log(String(r.reply || '').slice(0, 700));
  }
  const setPrompt = 'set microphone to Microphone (Realtek High Definition Audio)';
  const r = await fetch(`${base}/api/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: setPrompt }) }).then((x) => x.json());
  results.push({ message: setPrompt, tool: r.tool || null, reply: String(r.reply || '') });
  console.log(`--- ${setPrompt} -> ${r.tool || 'model/freeform'} ---`);
  console.log(String(r.reply || '').slice(0, 500));
} finally {
  await new Promise((resolve) => server.close(resolve));
  fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
fs.writeFileSync(path.resolve('artifacts', 'barry-capabilities-20261028', 'router-self-management.json'), JSON.stringify({ generated_at: new Date().toISOString(), results }, null, 2));
const unexpected = results.filter((r) => !r.tool);
console.log(`\nrouter self-management: ${results.length - unexpected.length}/${results.length} deterministic`);
if (unexpected.length) process.exitCode = 1;
