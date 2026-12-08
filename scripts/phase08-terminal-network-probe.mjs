// WHERE DOES THE PRODUCT-PATH NETWORK TEST HANG?
//
// The test that proves a sandboxed command has no network, through the product's
// own terminal entry point, ran for the full timeout without printing a result.
// This probe runs the same three steps with timestamps and a watchdog, so the
// step that holds is named instead of guessed.

import net from 'node:net';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execute } from 'file:///E:/pc-manager/src/workstation/v0/terminal.mjs';

const log = (msg) => console.log(new Date().toISOString() + ' ' + msg);
let step = 'start';
const watchdog = setTimeout(() => { log('WATCHDOG: still in step ' + step); process.exit(2); }, 120000);

const read = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-termprobe-read-'));
const sockets = new Set();
const server = net.createServer((socket) => {
  sockets.add(socket);
  socket.on('close', () => { sockets.delete(socket); log('SERVER: socket closed; tracked=' + sockets.size); });
  log('SERVER: connection from ' + socket.remoteAddress + ':' + socket.remotePort);
  socket.on('error', () => {});
  socket.end('HTTP/1.1 200 OK\r\nContent-Length: 2\r\nConnection: close\r\n\r\nok');
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const url = 'http://127.0.0.1:' + server.address().port + '/';
log('listening on ' + url);

step = 'contained';
const contained = await execute({ env: 'windows', argv: ['curl.exe', '-s', '-m', '5', url], cwd: read, sandbox: { read }, timeoutMs: 60000 });
log('CONTAINED done: layer=' + contained.layer + ' code=' + contained.code + ' error=' + contained.error + ' stdout=' + JSON.stringify(String(contained.stdout).slice(0, 80)));

step = 'host';
const host = await execute({ env: 'windows', argv: ['curl.exe', '-s', '-m', '5', url], timeoutMs: 30000 });
log('HOST done: layer=' + host.layer + ' code=' + host.code + ' stdout=' + JSON.stringify(String(host.stdout).slice(0, 80)));

step = 'close';
log('before close: tracked=' + sockets.size);
const open = await new Promise((resolve) => server.getConnections((err, n) => resolve(err ? -1 : n)));
log('getConnections=' + open);
for (const s of sockets) { try { s.destroy(); } catch { /* already gone */ } }
log('destroyed; tracked=' + sockets.size);
await new Promise((resolve) => server.close(resolve));
log('CLOSED');
clearTimeout(watchdog);
process.exit(0);
