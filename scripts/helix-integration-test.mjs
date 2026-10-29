import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-helix-api-'));
fs.mkdirSync(path.join(home, 'memory'), { recursive: true });
process.env.CIPHER_HOME = home;
process.env.CIPHER_HOST = '127.0.0.1';
process.env.CIPHER_PORT = '8787';
process.env.CIPHER_EDITION = 'operator';
const { startServer } = await import('../src/server.mjs');
const { server, url } = await startServer();
const base = url.replace(/\/$/, '');
try {
  await fetch(`${base}/api/memory`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ form: 'operator', text: 'The operator prefers local-only tools.', kind: 'preference', tags: ['local'], source: 'user', confidence: 1, evidence: 'operator statement', subject: 'tooling' }) });
  let r = await fetch(`${base}/api/memory/helix/sync`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }).then((x) => x.json());
  console.log('SYNC', JSON.stringify({ ok: r.ok, result: r.result }));
  r = await fetch(`${base}/api/memory/helix`).then((x) => x.json());
  console.log('STATUS', JSON.stringify(r.result));
  r = await fetch(`${base}/api/memory/helix/recall?q=local&budget_tokens=40`).then((x) => x.json());
  console.log('RECALL', JSON.stringify(r.result));
  r = await fetch(`${base}/api/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: 'helix memory status' }) }).then((x) => x.json());
  console.log('ROUTER', r.tool, JSON.stringify(String(r.reply || '').slice(0, 500)));
  if (r.tool !== 'helix_memory') process.exitCode = 1;
} finally {
  await new Promise((resolve) => server.close(resolve));
  fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
