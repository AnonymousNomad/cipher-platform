// One process's pass at the approval endpoint.
//
//   node approval-endpoint.mjs open            -> open a record, approve it through
//                                                 /api/pending/decide, execute it through
//                                                 /api/harness/pending/execute
//   node approval-endpoint.mjs execute <id>    -> execute an existing record again
//
// The second mode is the cross-process case: this process never saw the first
// one's execution.

import fs from 'node:fs';
import path from 'node:path';
import { createServer } from '../../src/server.mjs';
import { openPending } from '../../src/pending.mjs';
import { sha256Json } from '../../src/harness/evidence.mjs';

const home = process.env.CIPHER_HOME;
const mode = process.argv[2];

const server = createServer();
await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
const base = 'http://127.0.0.1:' + server.address().port;
const token = fs.readFileSync(path.join(home, 'state', 'http-auth', 'operator.token'), 'utf8').trim();
const auth = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token };

async function post(route, body) {
  const r = await fetch(base + route, { method: 'POST', headers: auth, body: JSON.stringify(body) });
  return { status: r.status, body: await r.json().catch(() => null) };
}

try {
  if (mode === 'open') {
    const args = { path: 'x.txt', text: 'hello' };
    const rec = openPending({
      kind: 'approval',
      capability: 'fs_write',
      args,
      args_sha256: sha256Json(args),
      context: { surface: 'harness-seam', tier: 'local', mission_id: null, tool_id: 'fs_write' },
    });
    const decided = await post('/api/pending/decide', { id: rec.id, decision: 'approved', by: 'operator' });
    const executed = await post('/api/harness/pending/execute', { id: rec.id });
    process.stdout.write(JSON.stringify({ id: rec.id, decide: decided.status, decide_error: decided.body && decided.body.error || null, execute: executed.status, execute_error: executed.body && executed.body.error || null }) + '\n');
  } else {
    const id = process.argv[3];
    const executed = await post('/api/harness/pending/execute', { id });
    process.stdout.write(JSON.stringify({ id, execute: executed.status, execute_error: executed.body && executed.body.error || null }) + '\n');
  }
} finally {
  // No forced process.exit: exiting while the server handle is still closing
  // trips a libuv assertion on Windows. Let the loop drain instead.
  await new Promise((resolve) => server.close(resolve));
}
