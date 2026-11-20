// SOVEREIGN EVIDENCE v2 - process-scoped. Captures ESTABLISHED connections
// owned ONLY by: this client process + the covert facade/arch/ui/legacy
// service PIDs. Anything else on the machine is other apps and is excluded.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { isAvailable, call } from '../src/covert/workbench-client.mjs';

const configuredFacadeUrl = (path) => (process.env.COVERT_FACADE_URL || 'http://127.0.0.1:4777').replace(/\/$/, '') + path;

const servicePorts = [4173, 4777, 4778, 4779];
const pids = new Set([String(process.pid)]);
for (const port of servicePorts) {
  const r = spawnSync('netstat', ['-ano'], { encoding: 'utf8' });
  for (const line of (r.stdout || '').split(/\r?\n/)) {
    if (line.includes(`:${port}`) && /LISTENING/.test(line)) {
      pids.add(line.trim().split(/\s+/).pop());
    }
  }
}
const pidList = [...pids].filter((p) => /^\d+$/.test(p));
console.log('watching pids:', pidList.join(','));

const samples = new Set();
const capture = () => {
  const r = spawnSync('netstat', ['-ano'], { encoding: 'utf8' });
  for (const line of (r.stdout || '').split(/\r?\n/)) {
    if (!/ESTABLISHED/.test(line)) continue;
    const parts = line.trim().split(/\s+/);
    // netstat -ano: Proto, Local, Foreign, State, PID
    const pid = parts[4];
    if (!pidList.includes(pid)) continue;
    samples.add(`pid ${pid}: ${parts[1]} -> ${parts[2]}`);
  }
};

const availability = await isAvailable();
if (!availability.available) {
  console.log('BLOCKED - workbench down');
  process.exit(0);
}
// Hold a live SSE connection for the sampling window so the loopback
// ESTABLISHED entries exist while netstat looks.
const eventsAbort = new AbortController();
const eventsPromise = fetch(configuredFacadeUrl('/api/events'), { signal: eventsAbort.signal }).catch(() => null);
await new Promise((r) => setTimeout(r, 300));
capture();
await call('GET', '/api/health');
capture();
await call('GET', '/api/git/status');
capture();
await call('GET', '/api/workspace/tree');
capture();
await new Promise((r) => setTimeout(r, 400));
capture();
eventsAbort.abort();
await eventsPromise;

const external = [...samples].filter((s) => !s.includes('127.0.0.1') && !s.includes('[::1]'));
const evidence = {
  at: new Date().toISOString(),
  watched_pids: pidList,
  established_samples: samples.size,
  external_connections: external,
  verdict: external.length === 0
    ? 'PASS - every established connection owned by the Cipher client + Covert services is loopback. Sovereign-local: no internet involved.'
    : 'REVIEW - non-loopback endpoints owned by watched processes (listed)'
};
fs.writeFileSync('C:/CipherProtect/sovereign-loopback-evidence.json', JSON.stringify(evidence, null, 2));
console.log(evidence.verdict);
