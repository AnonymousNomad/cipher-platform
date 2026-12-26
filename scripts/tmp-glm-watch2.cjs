const fs = require('fs');
const p = 'E:/cipher-platform/evidence/glm-certify-20261223.log';
try { const t = fs.readFileSync(p, 'utf8'); console.log(t.slice(-1200)); } catch (e) { console.log('no log', e.message); }
const os = require('os');
console.log('node freemem MiB', Math.round(os.freemem() / 1048576));
