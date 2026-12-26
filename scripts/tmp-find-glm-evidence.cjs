const fs = require('fs');
const path = require('path');
const dir = 'E:/cipher-platform/evidence';
const files = fs.readdirSync(dir).filter(f => /glm|offload-probe|loadtest/i.test(f));
console.log('files:', files.join(', '));
for (const f of files.slice(-12)) {
  const p = path.join(dir, f);
  const st = fs.statSync(p);
  console.log('\n== ' + f + ' (' + st.size + ' B, ' + st.mtime.toISOString().slice(0, 16) + ')');
  if (st.size < 20000 && /\.(json|md|txt|log)$/.test(f)) {
    const t = fs.readFileSync(p, 'utf8');
    const lines = t.split(/\r?\n/).filter(l => /READY|admission|ngl|load_ms|chat|pong|RESOURCE|OOM|error|Error|bind|warmup|arch=/i.test(l)).slice(0, 14);
    console.log(lines.map(l => l.slice(0, 220)).join('\n'));
  }
}
