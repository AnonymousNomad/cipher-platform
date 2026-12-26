
const https = require('node:https');
function head(url) { return new Promise((res) => { const r = https.request(url, { method: 'GET', headers: { 'user-agent': 'curl/8' } }, (x) => { let n = 0; x.on('data', c => { n += c.length; if (n > 4000) x.destroy(); }); x.on('end', () => res({ url, status: x.statusCode })); }); r.on('error', e => res({ url, error: e.message })); r.setTimeout(15000, () => { r.destroy(); res({ url, error: 'timeout' }); }); r.end(); }); }
(async () => {
  const urls = [
    'https://github.com/AnonymousNomad/cipher-platform/tree/feature/plum-circuit-r5-hands',
    'https://raw.githubusercontent.com/AnonymousNomad/cipher-platform/feature/plum-circuit-r5-hands/docs/contest/M4_ENGINEERING_RECORD.md',
    'https://raw.githubusercontent.com/AnonymousNomad/cipher-platform/feature/plum-circuit-r5-hands/README.md',
  ];
  for (const u of urls) console.log(JSON.stringify(await head(u)));
})();
