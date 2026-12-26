import https from 'node:https';
const key = process.env.CIPHER_CLOUD_NVIDIA_KEY;
if (!key) { console.log('no key'); process.exit(0); }
const payload = { model: 'qwen/qwen4-35b-a3b', messages: [{ role: 'user', content: 'Reply with exactly one word: pong' }], max_tokens: 32 };
const body = JSON.stringify(payload);
function postNative(opts, label, withLen) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const headers = { 'content-type': 'application/json', accept: 'application/json', authorization: 'Bearer ' + key };
    if (withLen) headers['content-length'] = Buffer.byteLength(body);
    const req = https.request('https://integrate.api.nvidia.com/v1/chat/completions', { method: 'POST', headers, ...opts }, (res) => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => resolve({ label, status: res.statusCode, ms: Date.now() - t0, head: Buffer.concat(chunks).toString('utf8').slice(0, 90) }));
      res.on('error', e => resolve({ label, err: 'RES ' + (e.code || e.message), ms: Date.now() - t0 }));
    });
    req.on('error', e => resolve({ label, err: 'REQ ' + (e.code || e.message), ms: Date.now() - t0 }));
    req.write(body); req.end();
  });
}
console.log(JSON.stringify(await postNative({}, 'default-agent+len', true)));
console.log(JSON.stringify(await postNative({ agent: false }, 'agent-false-no-len', false)));
