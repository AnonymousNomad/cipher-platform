/**
 * Killed-client probe for the phase-2 exit gate.
 *
 * This runs as its OWN PROCESS so the client can die while the server is still
 * handling its request. It reads the operator token from disk itself: the token
 * value is never passed in argv, never printed and never written to the report.
 *
 * argv: <port> <tokenFile> <mode> <behaviour> <bodyJson> <outFile>
 *   mode 'half' - send the headers and HALF the body. The server never receives
 *                 a complete request, so no action may happen.
 *   mode 'full' - send the complete request.
 *   behaviour 'end'  - end the connection and leave the process at once.
 *   behaviour 'hang' - stay alive and never read; the parent hard-kills it.
 *
 * The probe NEVER attaches a data listener: it reads no response byte, by
 * construction. `reads_response: false` records that, it is not a measurement.
 */
import net from 'node:net';
import { readFileSync, writeFileSync } from 'node:fs';

const [portArg, tokenFile, mode, behaviour, bodyJson, outFile] = process.argv.slice(2);
const port = Number(portArg);
const token = readFileSync(tokenFile, 'utf8').trim();
const body = Buffer.from(bodyJson, 'utf8');

const out = {
  mode,
  behaviour,
  port,
  bytes_body: body.length,
  bytes_sent: 0,
  reads_response: false,
  wrote_at: null,
  ended_at: null,
  error: null,
};

function finish() {
  out.ended_at = new Date().toISOString();
  try { writeFileSync(outFile, JSON.stringify(out, null, 2) + '\n', 'utf8'); } catch { /* parent reports unreadable */ }
}

// No Origin header: validateOrigin only checks Origin when one is present, and
// the Host header must equal one of the server's own loopback origins.
const head = Buffer.from([
  'POST /api/scratchpad/write HTTP/1.1',
  `Host: 127.0.0.1:${port}`,
  'Content-Type: application/json',
  `Content-Length: ${body.length}`,
  `Authorization: Bearer ${token}`,
  'Connection: close',
  '',
  '',
].join('\r\n'), 'utf8');

const payload = mode === 'half'
  ? Buffer.concat([head, body.subarray(0, Math.floor(body.length / 2))])
  : Buffer.concat([head, body]);

const sock = net.connect({ host: '127.0.0.1', port }, () => {
  sock.write(payload, () => {
    out.bytes_sent = payload.length;
    out.wrote_at = new Date().toISOString();
    if (behaviour === 'hang') {
      finish();
      setInterval(() => {}, 60_000); // never reads, never ends, never exits
      return;
    }
    sock.end();
    finish();
    process.exit(0);
  });
});

sock.on('error', (err) => {
  out.error = String(err && err.message ? err.message : err);
  finish();
  if (behaviour !== 'hang') process.exit(0);
});
