import fs from 'node:fs';
const tok = fs.readFileSync('C:/Users/Grey_/AppData/Local/covert-engine/token', 'utf8').trim();
const r = await fetch('http://127.0.0.1:8788/v1/system', { headers: { Authorization: 'Bearer ' + tok } });
const j = await r.json();
console.log(JSON.stringify(j).slice(0, 1600));
