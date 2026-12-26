const fs = require('fs');
const p = 'E:/CipherHome/state/cloud/receipts.jsonl';
if (!fs.existsSync(p)) { console.log('no receipts'); process.exit(0); }
const lines = fs.readFileSync(p, 'utf8').trim().split(/\r?\n/);
console.log('lines', lines.length);
for (const l of lines.slice(-2)) {
  try {
    const j = JSON.parse(l);
    console.log(JSON.stringify(j).slice(0, 1800));
  } catch { console.log(l.slice(0, 500)); }
}
