// Visual-only harness for the WPF Droid renderer. The local HTTP fixture
// supplies presence state and starts/stops only the temporary overlay build;
// it does not exercise Cipher authentication, model inference, or authority.
import http from 'node:http';
import { spawn } from 'node:child_process';

const executable = process.env.CIPHER_DROID_EXE;
if (!executable) throw new Error('CIPHER_DROID_EXE_REQUIRED');

let overlay = null;
let base = null;
const server = http.createServer((req, res) => {
  const url = new URL(req.url, base || 'http://127.0.0.1');
  const json = (status, value) => {
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    res.end(JSON.stringify(value));
  };
  if (url.pathname === '/api/droid/state' && req.method === 'GET') {
    return json(200, { state: 'resting', mic: 'muted', engine: 'ready', mission: 'visual fixture' });
  }
  if (url.pathname === '/api/droid/supervisor' && req.method === 'GET') {
    return json(200, { available: true, running: Boolean(overlay), reason: overlay ? 'STARTED' : 'NOT_STARTED', path: executable });
  }
  if (url.pathname === '/api/droid/supervisor' && req.method === 'POST') {
    if (url.searchParams.get('action') === 'start') {
      if (!overlay) overlay = spawn(executable, ['--api', base], { windowsHide: true, stdio: 'ignore' });
      return json(200, { available: true, running: true, reason: 'STARTED', pid: overlay.pid, path: executable });
    }
    if (url.searchParams.get('action') === 'stop') {
      if (overlay && !overlay.killed) overlay.kill();
      overlay = null;
      return json(200, { available: true, running: false, reason: 'STOPPED', path: executable });
    }
    return json(400, { ok: false, error: 'UNKNOWN_ACTION' });
  }
  if (url.pathname === '/api/droid/action' && req.method === 'POST') {
    return json(200, { ok: true, action: url.searchParams.get('action') });
  }
  if (url.pathname === '/api/chat' && req.method === 'POST') return json(200, {});
  json(404, { error: 'NOT_FOUND' });
});

server.listen(0, '127.0.0.1', async () => {
  base = `http://127.0.0.1:${server.address().port}`;
  const runner = spawn(process.execPath, ['scripts/droid/verify.mjs'], {
    cwd: process.cwd(),
    env: { ...process.env, CIPHER_API: base },
    windowsHide: true,
    stdio: 'inherit',
  });
  runner.once('error', (error) => { console.error(error.message); process.exitCode = 1; });
  runner.once('close', (code) => {
    if (overlay && !overlay.killed) overlay.kill();
    server.close();
    process.exitCode = code || 0;
  });
});
