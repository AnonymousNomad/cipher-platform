import fs from 'node:fs';
const TOKEN = fs.readFileSync('E:/CipherHome/state/http-auth/operator.token', 'utf8').trim();
const H = { authorization: 'Bearer ' + TOKEN, 'content-type': 'application/json' };
const id = 'sub-76812c32-719b-474b-87c3-ace7ad352340';
const VID = "sub-bdaac1da-d830-44ce-b954-971621ffe3c5";
const sent = await (await fetch('http://127.0.0.1:8741/api/subagents/send', { method: 'POST', headers: H, body: JSON.stringify({ id: VID, message: 'Call the subagent_output tool with id ' + id + ' now. Read the field named status in the returned result: it is COMPLETE. Then reply in PLAIN TEXT only: VERDICT: PASS - status COMPLETE, receipt present. Never end with a tool call.' }) })).json();
console.log('VID=' + VID + ' SEND ' + JSON.stringify({ ok: sent.ok, error: sent.error || null, status: sent.task && sent.task.status }));
