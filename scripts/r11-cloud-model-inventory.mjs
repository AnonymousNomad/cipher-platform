import fs from 'node:fs';
const lines = fs.readFileSync('E:/CipherHome/state/cloud/receipts.jsonl', 'utf8').split(/\r?\n/).filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
const discs = lines.filter((r) => r.kind === 'discovery');
const out = discs.map((d) => ({ provider: d.provider, count: d.count, models: d.models }));
console.log(JSON.stringify(out));
