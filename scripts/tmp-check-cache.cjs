const fs = require('node:fs');
const p = 'E:/CipherHome/state/model-identity-cache.json';
try {
  const j = JSON.parse(fs.readFileSync(p, 'utf8'));
  const e = j.entries || {};
  const keys = Object.keys(e);
  console.log('cache entries:', keys.length);
  for (const k of keys) {
    const v = e[k];
    console.log(k.split(/[\\/]/).pop(), v.bytes, (v.sha256 || '').slice(0, 12), v.verified_at);
  }
} catch (err) { console.log('no cache:', err.message); }
const dc = 'C:/Users/Grey_/AppData/Local/covert-engine/model-digests.txt';
try { const t = fs.readFileSync(dc, 'utf8'); console.log('engine digest lines:', t.split('\n').filter(Boolean).length, 'has bolt:', t.includes('85e07') || /nemotron/i.test(t)); console.log(t.split('\n').filter(l => /nemotron/i.test(l)).map(l => l.slice(0, 80)).join('\n')); } catch (e) { console.log('no digest file'); }