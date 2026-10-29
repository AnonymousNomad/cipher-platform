import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-router-llama-'));
process.env.CIPHER_HOME = home;
process.env.CIPHER_HOST = '127.0.0.1';
process.env.CIPHER_PORT = '8789';
process.env.CIPHER_RESIDENT_PROVIDER = 'llama';
process.env.CIPHER_EDITION = 'operator';
const { startServer } = await import('../src/server.mjs');
const { server, url } = await startServer();
const base = url.replace(/\/$/, '');
try {
  for (const message of ['which engine are you running on?', 'what is llama-server still responsible for?']) {
    const r = await fetch(`${base}/api/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message }) }).then((x) => x.json());
    console.log(`--- ${message} -> ${r.tool} ---`);
    console.log(String(r.reply || ''));
  }
  const e = await fetch(`${base}/api/engine`).then((x) => x.json());
  console.log('ENGINE_LABEL', e.runtime_label, 'ARCH', JSON.stringify(e.runtime_architecture?.custom_runtime));
} finally {
  await new Promise((r) => server.close(r));
  fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
