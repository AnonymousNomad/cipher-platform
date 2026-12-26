import fs from 'node:fs';
const token = fs.readFileSync('E:/CipherHome/state/http-auth/operator.token', 'utf8').trim();
const res = await fetch('http://127.0.0.1:8741/api/authority/grant', {
  method: 'POST',
  headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token },
  body: JSON.stringify({ name: 'cloud_ask', scope: 'standing', note: 'owner confirmed 2026-12-18: enable D1 ASK + grant cloud_ask (picker flow)' }),
});
const text = await res.text();
console.log('GRANT_STATUS=' + res.status + ' ' + text.slice(0, 400));
const a = await fetch('http://127.0.0.1:8741/api/authority', { headers: { authorization: 'Bearer ' + token } });
const j = await a.json();
console.log('GRANTS=' + JSON.stringify((j.grants || []).map((g) => g.name + ':' + g.scope)));
