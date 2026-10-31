/**
 * Fake Covert Engine — a stand-in for the real engine process, used to prove
 * supervisor OWNERSHIP semantics without touching the certified engine.
 *
 * Modes:
 *   ready   — answers /v1/system with model_loaded=true, session_phase=READY
 *   booting — answers /v1/system with model_loaded=false, session_phase=BOOTING
 *             (reachable, not ready: the wedge state)
 *   hold    — holds the port but never answers (port conflict, unreachable)
 *
 * It requires the bearer token, exactly like the real engine, so the
 * supervisor's health probe behaves the same way against it.
 *
 * Prints one JSON line: {"ready":true,"pid":N,"port":P,"mode":"..."}
 */
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';

const PORT = Number(process.env.FAKE_ENGINE_PORT);
const MODE = process.env.FAKE_ENGINE_MODE || 'ready';
const TOKEN_FILE = process.env.FAKE_ENGINE_TOKEN_FILE;
let token = '';
try { token = fs.readFileSync(TOKEN_FILE, 'utf8').trim(); } catch { token = ''; }

function startHttpEngine() {
  const server = http.createServer((req, res) => {
    const auth = String(req.headers.authorization || '');
    if (auth !== `Bearer ${token}`) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'unauthorized' }));
      return;
    }
    if (String(req.url || '').startsWith('/v1/system')) {
      const ready = MODE === 'ready';
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        api: 'v1',
        service: 'covert-engine',
        config: { inference_owner: 'covert-engine', external_server: false },
        execution: { device: { backend_policy: 'covert-engine-lfm3-inprocess' } },
        engine: {
          model_loaded: ready,
          session_phase: ready ? 'READY' : 'BOOTING',
          build_id: 'fake-engine-for-supervisor-ownership-tests',
        },
      }));
      return;
    }
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'not_found' }));
  });
  server.on('error', (e) => {
    process.stdout.write(JSON.stringify({ ready: false, error: String(e?.message || e) }) + '\n');
    process.exit(2);
  });
  server.listen(PORT, '127.0.0.1', () => {
    process.stdout.write(JSON.stringify({ ready: true, pid: process.pid, port: PORT, mode: MODE }) + '\n');
  });
}

function startHoldOnly() {
  // Accepts TCP connections and never answers: a port conflict with no
  // engine behind it. The supervisor's health probe must time out.
  const server = net.createServer((sock) => { /* deliberately silent */ });
  server.on('error', (e) => {
    process.stdout.write(JSON.stringify({ ready: false, error: String(e?.message || e) }) + '\n');
    process.exit(2);
  });
  server.listen(PORT, '127.0.0.1', () => {
    process.stdout.write(JSON.stringify({ ready: true, pid: process.pid, port: PORT, mode: MODE }) + '\n');
  });
}

if (MODE === 'hold') startHoldOnly();
else startHttpEngine();

process.on('SIGTERM', () => process.exit(0));
