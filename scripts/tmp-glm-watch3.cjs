const fs = require('fs');
for (const p of ['E:/cipher-platform/evidence/glm-certify-20261223.log', 'E:/CipherHome/state/engine.log']) {
  try { const t = fs.readFileSync(p, 'utf8'); console.log('== ' + p + '\n' + t.slice(-900)); } catch (e) { console.log('no ' + p); }
}
console.log('freemem MiB', Math.round(require('os').freemem() / 1048576));
