import fs from 'node:fs';
import crypto from 'node:crypto';
const p = 'L:/NGDS-3DGen/downloads/trellis2-q4_k.gguf';
const out = 'E:/cipher-platform/evidence/ngds-3dgen-sha-trellis2-q4_k.json';
const t0 = Date.now();
const h = crypto.createHash('sha256');
let bytes = 0;
await new Promise((resolve, reject) => {
  const s = fs.createReadStream(p, { highWaterMark: 4 * 1024 * 1024 });
  s.on('data', (c) => { h.update(c); bytes += c.length; });
  s.on('end', resolve); s.on('error', reject);
});
const sha = h.digest('hex');
const expected = '87699de2ecd19b97cc18a3cdf8c5e8082a63200e3d2bbf0ba7f5a7fbb0437ecf';
const res = { file: p, bytes, sha256: sha, expected_sha256: expected, match: sha === expected, elapsed_ms: Date.now() - t0, at: new Date().toISOString() };
fs.writeFileSync(out, JSON.stringify(res, null, 2));
console.log(JSON.stringify(res));