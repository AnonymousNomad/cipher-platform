import https from 'node:https';
const key = process.env.CIPHER_CLOUD_NVIDIA_KEY;
if (!key) { console.log('no key'); process.exit(0); }
function post(payload, label) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const body = JSON.stringify(payload);
    const req = https.request('https://integrate.api.nvidia.com/v1/chat/completions', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + key, 'content-length': Buffer.byteLength(body) } }, (res) => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => resolve({ label, status: res.statusCode, ms: Date.now() - t0, head: Buffer.concat(chunks).toString('utf8').slice(0, 220) }));
      res.on('error', e => resolve({ label, err: 'RES ' + (e.code || e.message), ms: Date.now() - t0 }));
    });
    req.on('error', e => resolve({ label, err: 'REQ ' + (e.code || e.message), ms: Date.now() - t0 }));
    req.setTimeout(600000, () => { req.destroy(new Error('CLIENT_TIMEOUT')); });
    req.write(body); req.end();
  });
}
const base = { model: 'qwen/qwen4-35b-a3b', messages: [{ role: 'user', content: 'Reply with exactly one word: pong' }], max_tokens: 32 };
const r1 = await post(base, 'native-no-tools');
console.log(JSON.stringify(r1));
const tools = [{ type: 'function', function: { name: 'context_observe', description: 'read', parameters: { type: 'object', properties: {}, additionalProperties: true } } }];
const r2 = await post({ ...base, tools }, 'native-with-1-tool');
console.log(JSON.stringify(r2));
