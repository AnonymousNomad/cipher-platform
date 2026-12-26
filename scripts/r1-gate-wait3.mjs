import fs from 'node:fs';
const TOKEN = fs.readFileSync('E:/CipherHome/state/http-auth/operator.token', 'utf8').trim();
const id = 'sub-bdaac1da-d830-44ce-b954-971621ffe3c5';
const t0 = Date.now();
for (;;) {
  const r = await (await fetch('http://127.0.0.1:8741/api/subagents/status?id=' + id, { headers: { authorization: 'Bearer ' + TOKEN } })).json();
  const t = r.task;
  if (t && ['COMPLETE', 'FAILED', 'CANCELLED'].includes(t.status)) {
    console.log(JSON.stringify({ waited_ms: Date.now() - t0, status: t.status, error: t.error || null, attempts: t.attempts, text: (t.text || '').slice(0, 400), summary: t.summary }));
    break;
  }
  if (Date.now() - t0 > 170000) { console.log('TIMEOUT ' + (t && t.status)); break; }
  await new Promise((res) => setTimeout(res, 2000));
}
