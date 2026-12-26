const fs = require('fs');
for (const p of ['E:/cipher-platform/evidence/glm-certify-20261223.log', 'E:/CipherHome/state/engine.log']) {
  try { const t = fs.readFileSync(p, 'utf8'); const lines = t.split(/\r?\n/); const pick = p.includes('glm') ? lines.slice(-10) : lines.filter(l => /READY|warmup|RESOURCE|admission|error|failed/i.test(l)).slice(-6); console.log('== ' + p + '\n' + pick.join('\n').slice(-900)); } catch (e) { console.log('no ' + p); }
}
console.log('freemem MiB', Math.round(require('os').freemem() / 1048576));
