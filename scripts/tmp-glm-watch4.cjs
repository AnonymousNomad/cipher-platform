const fs = require('fs');
await new Promise(r => setTimeout(r, 20000));
for (const p of ['E:/cipher-platform/evidence/glm-certify-20261223.log', 'E:/CipherHome/state/engine.log']) {
  try { const t = fs.readFileSync(p, 'utf8'); const lines = t.split(/\r?\n/); const pick = lines.filter(l => /READY|warmup|RESOURCE|admission|ERROR|error|RESOURCE|failed|Certif|PASS|FAIL|VERDICT|swapped|loaded|digest/i.test(l)).slice(-10); console.log('== ' + p + '\n' + pick.join('\n').slice(-1100)); } catch (e) { console.log('no ' + p); }
}
console.log('freemem MiB', Math.round(require('os').freemem() / 1048576));
