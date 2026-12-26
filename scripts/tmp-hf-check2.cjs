
const https = require('node:https');
function getJson(url) {
  return new Promise((resolve) => {
    const req = https.request(url, { method: 'GET', headers: { 'user-agent': 'cipher-check' } }, (res) => {
      let b = ''; res.on('data', (c) => b += c); res.on('end', () => { try { resolve({ status: res.statusCode, j: JSON.parse(b) }); } catch { resolve({ status: res.statusCode, error: 'bad json' }); } });
    });
    req.on('error', (e) => resolve({ error: String(e.message) }));
    req.setTimeout(20000, () => { req.destroy(); resolve({ error: 'timeout' }); });
    req.end();
  });
}
function head(url) {
  return new Promise((resolve) => {
    const req = https.request(url, { method: 'HEAD', headers: { 'user-agent': 'cipher-check' } }, (res) => {
      resolve({ status: res.statusCode, len: res.headers['content-length'] || null, loc: res.headers.location || null });
    });
    req.on('error', (e) => resolve({ error: String(e.message) }));
    req.setTimeout(20000, () => { req.destroy(); resolve({ error: 'timeout' }); });
    req.end();
  });
}
(async () => {
  for (const id of ['stabilityai/TripoSR', 'stabilityai/stable-fast-3d', 'tencent/Hunyuan3D-2mini', 'stabilityai/sd-turbo']) {
    const m = await getJson('https://huggingface.co/api/models/' + id);
    const j = m.j || {};
    const files = (j.siblings || []).map(s => s.rfilename);
    const pick = files.filter(f => /\.(safetensors|bin|ckpt|yaml|json)$/.test(f)).slice(0, 8);
    const probes = {};
    for (const f of pick.slice(0, 3)) probes[f] = await head('https://huggingface.co/' + id + '/resolve/main/' + f);
    console.log('=== ' + id, 'gated=' + j.gated, 'private=' + j.private, 'files=' + files.length);
    console.log(JSON.stringify(probes));
  }
})();
