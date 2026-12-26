import fs from 'node:fs';
const tok = fs.readFileSync('C:/Users/Grey_/AppData/Local/covert-engine/token', 'utf8').trim();
const r = await fetch('http://127.0.0.1:8788/v1/system', { headers: { Authorization: 'Bearer ' + tok } });
const j = await r.json();
console.log(JSON.stringify({ phase: j.engine?.session_phase, lifecycle: j.engine?.lifecycle, busy: j.engine?.busy, state: j.state || null, model: j.engine?.model, ctx: j.config?.ctx_len }, null, 1).slice(0, 900));
const log = fs.readFileSync('E:/CipherHome/state/engine.log', 'utf8').split(/\r?\n/).slice(-12);
console.log(log.join('\n').slice(-1200));
