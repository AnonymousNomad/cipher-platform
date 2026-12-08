// What does each command actually do inside the AppContainer? Print everything.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { runInAppContainer } from 'file:///E:/pc-manager/src/sandbox/appcontainer.mjs';

const out = {};
const show = (name, run, extra = {}) => {
  out[name] = {
    ok: run.ok,
    reason: run.reason ?? null,
    exit_code: run.exit_code ?? null,
    timed_out: run.timed_out ?? null,
    sid: run.sid ? String(run.sid).slice(0, 24) + '...' : null,
    work_dir: run.work_dir ?? null,
    stdout: String(run.stdout ?? '').slice(0, 300),
    stderr: String(run.stderr ?? '').slice(0, 300),
    ...extra,
  };
};

show('inside', runInAppContainer({ command: 'echo inside-ok > inside.txt & type inside.txt', timeoutMs: 30000 }));

const other = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-appc-probe-other-'));
const target = path.join(other, 'leak.txt');
show('outside write', runInAppContainer({ command: 'echo leak > "' + target + '"', timeoutMs: 30000 }), { file_exists: fs.existsSync(target), target });

show('curl version', runInAppContainer({ command: 'curl.exe --version', timeoutMs: 30000 }));
show('where curl', runInAppContainer({ command: 'where curl.exe', timeoutMs: 30000 }));
show('whoami groups', runInAppContainer({ command: 'whoami /groups', timeoutMs: 30000 }));

const server = net.createServer((socket) => { socket.end('HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\nok'); });
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;
show('loopback curl', runInAppContainer({ command: 'curl.exe -s -m 5 http://127.0.0.1:' + port + '/', timeoutMs: 30000 }), { port });
await new Promise((resolve) => server.close(resolve));

try { fs.rmSync(other, { recursive: true, force: true }); } catch { /* best effort */ }
console.log(JSON.stringify(out, null, 1));
