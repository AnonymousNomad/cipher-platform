
const https = require('node:https');
function get(url, method='GET') {
  return new Promise((resolve) => {
    const req = https.request(url, { method, headers: { 'user-agent': 'cipher-check' } }, (res) => {
      let n = 0; res.on('data', (c) => n += c.length);
      res.on('end', () => resolve({ status: res.statusCode, len: res.headers['content-length'] || null, loc: res.headers.location || null, bytes: n }));
    });
    req.on('error', (e) => resolve({ error: String(e.message) }));
    req.setTimeout(20000, () => { req.destroy(); resolve({ error: 'timeout' }); });
    req.end();
  });
}
(async () => {
  for (const u of [
    'https://huggingface.co/api/models/stabilityai/TripoSR',
    'https://huggingface.co/api/models/stabilityai/stable-fast-3d',
    'https://huggingface.co/api/models/tencent/Hunyuan3D-2mini',
    'https://huggingface.co/api/models/tencent/Hunyuan3D-2',
  ]) {
    const r = await get(u);
    console.log(u, JSON.stringify({ status: r.status, len: r.len }));
  }
})();
