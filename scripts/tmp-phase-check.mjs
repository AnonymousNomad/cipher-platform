import fs from 'node:fs';
const tok = fs.readFileSync('C:/Users/Grey_/AppData/Local/covert-engine/token', 'utf8').trim();
for (let i = 0; i < 5; i++) {
  const r = await fetch('http://127.0.0.1:8788/v1/system', { headers: { Authorization: 'Bearer ' + tok } });
  const j = await r.json();
  console.log(i, 'session_phase', j.engine?.session_phase, 'lifecycle', j.engine?.lifecycle, 'uptime_ms', j.uptime_ms, 'memory', JSON.stringify(j.memory));
  await new Promise(r => setTimeout(r, 3000));
}
