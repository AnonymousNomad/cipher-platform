import https from 'node:https';
const key = process.env.CIPHER_CLOUD_NVIDIA_KEY;
if (!key) { console.log('no key'); process.exit(0); }
const payload = { model: 'qwen/qwen4-35b-a3b', messages: [{ role: 'user', content: 'Reply with exactly one word: pong' }], max_tokens: 32 };
const body = JSON.stringify(payload);
function postNative(opts, label) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const req = https.request('https://integrate.api.nvidia.com/v1/chat/completions', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json', authorization: 'Bearer ' + key, 'content-length': Buffer.byteLength(body) }, ...opts }, (res) => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => resolve({ label, status: res.statusCode, ms: Date.now() - t0, head: Buffer.concat(chunks).toString('utf8').slice(0, 120) }));
      res.on('error', e => resolve({ label, err: 'RES ' + (e.code || e.message), ms: Date.now() - t0 }));
    });
    req.on('error', e => resolve({ label, err: 'REQ ' + (e.code || e.message), ms: Date.now() - t0 }));
    req.write(body); req.end();
  });
}
async function postFetch(label) {
  const t0 = Date.now();
  try {
    const r = await fetch('https://integrate.api.nvidia.com/v1/chat/completions', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + key }, body, signal: AbortSignal.timeout(540000) });
    const t = await r.text();
    return { label, status: r.status, ms: Date.now() - t0, head: t.slice(0, 120) };
  } catch (e) { return { label, err: String(e && e.cause ? (e.cause.code || e.cause.message) : e.message), ms: Date.now() - t0 }; }
}
console.log(JSON.stringify(await postFetch('fetch-again')));
console.log(JSON.stringify(await postNative({ agent: false }, 'native-agent-false')));
