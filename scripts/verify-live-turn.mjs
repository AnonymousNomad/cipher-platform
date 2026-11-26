// verify-live-turn.mjs -- the truth layer against a LIVE engine.
//
// The unit tests prove the contract in isolation. This proves it END TO END
// against the real certified engine: a real turn must open, must pass through
// prefill and decode, and must close with the tokens the engine actually
// reported.
//
// It subscribes to /api/events BEFORE sending the turn, so no transition can
// be missed, and it records the raw events with their arrival times.
//
// Usage: node scripts/verify-live-turn.mjs [baseUrl] [message]

import fs from 'node:fs';
import http from 'node:http';

const baseUrl = process.argv[2] || 'http://127.0.0.1:8799';
const message = process.argv[3] || 'Reply with exactly: CIPHER_LIVE_OK';

function rawGet(base, route, headers = {}) {
  const url = new URL(route, base);
  return new Promise((resolve, reject) => {
    const req = http.request({
      host: url.hostname, port: url.port, path: url.pathname + url.search,
      method: 'GET', headers,
    }, (res) => {
      res.resume();
      resolve({ status: res.statusCode, headers: { ...res.headers } });
    });
    req.on('error', reject);
    req.end();
  });
}

const NAV = {
  'sec-fetch-dest': 'document',
  'sec-fetch-mode': 'navigate',
  'sec-fetch-site': 'same-origin',
};

async function main() {
  // ---- the same-device silent session (no token, no pairing) ---------------
  const doc = await rawGet(baseUrl, '/desktop/index.html', NAV);
  const setCookie = String(doc.headers['set-cookie'] || '');
  const cookie = setCookie.split(';')[0];
  if (!cookie) throw new Error('NO_SESSION_COOKIE - the daemon did not grant the same-device session');
  const sess = await (await fetch(`${baseUrl}/api/session`, { headers: { cookie } })).json();
  if (!sess || sess.authenticated !== true) throw new Error('NOT_AUTHENTICATED');
  const csrf = sess.csrf;

  // ---- the engine, as the daemon sees it -----------------------------------
  const engine = await (await fetch(`${baseUrl}/api/engine`, { headers: { cookie } })).json();
  console.log('ENGINE  ready=%s certified=%s model=%s build=%s',
    engine.ready === true, engine.certified === true,
    engine.model_identity?.file_name || engine.model_identity?.name || '?',
    engine.build_id_observed || engine.build_id_expected || '?');
  if (engine.certified !== true) throw new Error('ENGINE_NOT_CERTIFIED: ' + (engine.reason || 'unknown'));

  // ---- subscribe FIRST, so no transition can be missed ----------------------
  const events = [];
  const t0 = Date.now();
  const sse = await fetch(`${baseUrl}/api/events`, { headers: { cookie, accept: 'text/event-stream' } });
  const reader = sse.body.getReader();
  const decoder = new TextDecoder();
  let buf = '';
  const pump = (async () => {
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        let idx;
        while ((idx = buf.indexOf('\n\n')) >= 0) {
          const block = buf.slice(0, idx).trim();
          buf = buf.slice(idx + 2);
          if (!block.startsWith('data:')) continue;
          try {
            const ev = JSON.parse(block.slice(5).trim());
            if (ev.type === 'turn') {
              events.push({ ms: Date.now() - t0, kind: 'turn', ...ev });
            } else if (ev.type === 'execution.trace' && ev.event) {
              const k = String(ev.event.kind || '');
              if (k.startsWith('tool.execution')) {
                events.push({ ms: Date.now() - t0, kind: 'trace', event: k, tool: ev.event.data?.tool ?? null });
              }
            }
          } catch { /* keepalive */ }
        }
      }
    } catch { /* the stream ends with the test */ }
  })();

  // ---- the real turn --------------------------------------------------------
  const res = await fetch(`${baseUrl}/api/chat`, {
    method: 'POST',
    headers: { cookie, 'Content-Type': 'application/json', 'X-Cipher-CSRF': csrf },
    body: JSON.stringify({ message }),
  });
  const body = await res.json();
  await new Promise((r) => setTimeout(r, 600));
  reader.cancel().catch(() => {});
  await pump;

  console.log('\nTIMELINE (raw, in arrival order):');
  for (const e of events) {
    if (e.kind === 'trace') {
      console.log('  +%sms  TRACE     %s %s', String(e.ms).padStart(6), e.event, e.tool || '');
      continue;
    }
    console.log('  +%sms  turn      state=%s phase=%s activity=%s tokens=%s tps=%s (%s) ttft=%s outcome=%s',
      String(e.ms).padStart(6), e.state, String(e.phase).padEnd(7), String(e.activity).padEnd(11),
      String(e.tokens).padEnd(5), String(e.tps).padEnd(6), String(e.tps_source).padEnd(13),
      String(e.ttft_ms).padEnd(7), e.outcome);
  }

  const opened = events.find((e) => e.kind === 'turn' && e.state === 'open');
  const closed = events.find((e) => e.kind === 'turn' && e.state === 'closed');
  const phases = [...new Set(events.filter((e) => e.kind === 'turn' && e.state === 'open').map((e) => e.phase))];
  const activities = [...new Set(events.filter((e) => e.kind === 'turn' && e.activity).map((e) => e.activity))];
  const firstTool = events.find((e) => e.kind === 'trace');
  const taskMark = events.find((e) => e.kind === 'turn' && e.activity === 'task');
  const checks = [
    ['a turn opened', Boolean(opened)],
    ['the engine actually streamed (decode phase seen)', phases.includes('decode')],
    ['the turn closed', Boolean(closed)],
    ['the close carried a real token count', closed && Number.isFinite(closed.tokens) && closed.tokens > 0],
    ['the rate came from the ENGINE (never a wall-clock guess)', closed && (closed.tps_source === 'engine' || closed.tps_source === 'engine-decode')],
    ['the turn was not a fault', closed && closed.outcome === 'ok'],
    ['the reply came back', typeof body.reply === 'string' && body.reply.trim().length > 0],
    ['an activity was declared', activities.length > 0],
    ['if a tool ran, the task mark came FIRST', firstTool ? Boolean(taskMark) && taskMark.ms <= firstTool.ms : true],
  ];
  console.log('\nCHECKS:');
  let ok = true;
  for (const [name, pass] of checks) {
    console.log('  %s %s', pass ? 'PASS' : 'FAIL', name);
    if (!pass) ok = false;
  }
  console.log('\nACTIVITY: %s', activities.join(',') || '(none)');
  console.log('REPLY: %s', String(body.reply || '').slice(0, 200));
  console.log('VERDICT: %s', ok ? 'PASS_LIVE_TURN_TRUTH' : 'FAIL');
  fs.writeFileSync('artifacts/live-turn-verification.json', JSON.stringify({
    at: new Date().toISOString(), baseUrl, engine: {
      ready: engine.ready === true, certified: engine.certified === true,
      build: engine.build_id_observed || engine.build_id_expected || null,
      model: engine.model_identity?.file_name || null,
    },
    events, reply: String(body.reply || '').slice(0, 2000), checks, verdict: ok ? 'PASS_LIVE_TURN_TRUTH' : 'FAIL',
  }, null, 2));
  process.exitCode = ok ? 0 : 1;
}

main().catch((err) => { console.error('VERIFY_ERROR ' + String(err?.message || err)); process.exitCode = 1; });
