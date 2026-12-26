const key = process.env.CIPHER_CLOUD_NVIDIA_KEY;
if (!key) { console.log('no key in env'); process.exit(0); }
const t0 = Date.now();
try {
  const r = await fetch('https://integrate.api.nvidia.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + key },
    body: JSON.stringify({ model: 'qwen/qwen4-35b-a3b', messages: [{ role: 'user', content: 'Reply with exactly one word: pong' }], max_tokens: 16 }),
    signal: AbortSignal.timeout(540000),
  });
  const t = await r.text();
  console.log('status', r.status, 'ms', Date.now() - t0, 'body', t.slice(0, 500));
} catch (e) {
  console.log('ERR after ms', Date.now() - t0, String(e && e.cause ? (e.cause.code || e.cause.message || e.cause) : (e && e.message ? e.message : e)));
}
