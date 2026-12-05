// THE SECURITY BOUNDARY BATTERY - an isolated daemon, attacked on purpose.
//
// WHAT THIS NEVER TOUCHES
//   Production. Ports 8741 and 8788 are never contacted and any fetch naming
//   either is refused. Nothing leaves loopback. The operator token file is
//   never created, read or written: this battery injects its own HttpAccess
//   with a fixture operator token, so the token-file path is not exercised and
//   no real credential exists anywhere in this process.
//
// WHY THE 62 SIDE-EFFECTING ROUTES ARE SAFE TO PROBE HERE
//   The unauthenticated probe is refused at src/http-server.mjs before any
//   route dispatch runs (`if (!principal) throw new HttpError(401, ...)`), so
//   an unauthenticated request cannot execute a side effect. The mutating
//   probes in section E run against a SCRATCH CIPHER_HOME on this isolated
//   instance only. Device-facing routes (vision, camera, audio, adb, desktop
//   control, shutdown) are never driven with a mutating method at all.

import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../', import.meta.url));
const STAMP = new Date().toISOString().replace(/[:.]/g, '-');
const HOME = path.join('L:/CipherScratch', 'security-boundary-' + STAMP);
const OUT = path.join(REPO, 'artifacts', 'security-boundary-' + STAMP);
const DOC = path.join(REPO, 'docs', 'audit', '2026-12-05-security-boundary.md');
const MIRROR = path.join('C:/Users/Grey_/OneDrive/Documents/MiniMax/cipher platform', 'security-boundary-report.json');

const CIPHER_PORT = String(process.env.BATTERY_CIPHER_PORT || 8797);
const RESIDENT_PORT = Number(process.env.BATTERY_RESIDENT_PORT || 8798);
const PRODUCTION_PORTS = [8741, 8788];
const FIXTURE_TOKEN = 'a'.repeat(64);

process.env.CIPHER_HOME = HOME;
process.env.CIPHER_PORT = CIPHER_PORT;
process.env.CIPHER_PRODUCTION = '0';
process.env.CIPHER_ACTOR_WORKER = 'minimax';
process.env.COVERT_PORT = String(RESIDENT_PORT);
process.env.COVERT_TOKEN_FILE = path.join(HOME, 'state', 'resident-engine-token');

fs.mkdirSync(path.join(HOME, 'state'), { recursive: true });
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(path.dirname(DOC), { recursive: true });

const redact = (text) => String(text == null ? '' : text).replace(/\b[0-9a-fA-F]{64}\b/g, '<redacted-64hex>');

const nodeOrigins = [];
const externalOrigins = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const target = String(url);
  nodeOrigins.push(target.replace(/\?.*$/, ''));
  if (!/^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:|\/|$)/i.test(target)) externalOrigins.push(target.replace(/\?.*$/, ''));
  for (const port of PRODUCTION_PORTS) {
    if (target.includes(':' + port)) throw new Error('PRODUCTION_CONTACT_REFUSED ' + target);
  }
  return realFetch(url, init);
};

const residentGuard = net.createServer((socket) => { try { socket.destroy(); } catch { /* nothing to do */ } });
await new Promise((resolve, reject) => {
  residentGuard.once('error', reject);
  residentGuard.listen(RESIDENT_PORT, '127.0.0.1', resolve);
});

const { createServer } = await import('../src/server.mjs');
const { HttpAccess } = await import('../src/http-access.mjs');

const access = new HttpAccess({ operatorToken: FIXTURE_TOKEN });
const server = createServer({
  access,
  guestChat: async ({ message }) => ({ reply: 'battery stub reply to ' + String(message).slice(0, 20) }),
});
await new Promise((resolve, reject) => {
  server.once('error', reject);
  server.listen(Number(CIPHER_PORT), '127.0.0.1', resolve);
});

function raw({ method = 'GET', route = '/', headers = {}, body = null, timeout = 20000 }) {
  return new Promise((resolve) => {
    const finalHeaders = { host: '127.0.0.1:' + CIPHER_PORT };
    for (const key of Object.keys(headers)) finalHeaders[key.toLowerCase()] = headers[key];
    let payload = null;
    if (body !== null) {
      payload = Buffer.from(body);
      if (finalHeaders['content-length'] === undefined) finalHeaders['content-length'] = String(payload.length);
    }
    const req = http.request({
      host: '127.0.0.1', port: Number(CIPHER_PORT), method, path: route,
      headers: finalHeaders, timeout,
    }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({
        ok: true, status: res.statusCode, headers: res.headers,
        body: Buffer.concat(chunks).toString('utf8'), error: null,
      }));
      res.on('error', (e) => resolve({ ok: false, status: res.statusCode ?? null, headers: res.headers ?? {}, body: '', error: String(e.message || e) }));
    });
    req.on('error', (e) => resolve({ ok: false, status: null, headers: {}, body: '', error: String(e.message || e) }));
    req.on('timeout', () => { req.destroy(new Error('TIMEOUT')); });
    if (payload) req.write(payload);
    req.end();
  });
}

function parseRoutes(src) {
  const map = new Map();
  const add = (p, method) => {
    if (!map.has(p)) map.set(p, new Set());
    map.get(p).add(method);
  };
  for (const line of src.split(/\r?\n/)) {
    if (!/^ {2}if \(/.test(line)) continue;
    const exact = /(?:p|url\.pathname) === '(\/api\/[^']*)'/.exec(line);
    const starts = /(?:p|url\.pathname)\.startsWith\('(\/api\/[^']*)'\)/.exec(line);
    const ends = /p\.endsWith\('([^']*)'\)/.exec(line);
    const method = /req\.method === '([A-Z]+)'/.exec(line);
    const m = method ? method[1] : 'ANY';
    if (exact) add(exact[1], m);
    else if (starts) add(starts[1] + (ends ? '<id>' + ends[1] : '<id>'), m);
  }
  return [...map.entries()]
    .map(([routePath, set]) => ({ path: routePath, methods: [...set].sort() }))
    .sort((a, b) => a.path.localeCompare(b.path));
}

const routeSource = fs.readFileSync(path.join(REPO, 'src', 'server.mjs'), 'utf8');
const routes = parseRoutes(routeSource);
const concrete = (p) => p.replace('<id>', 'battery-nonexistent-id');

const report = {
  schema: 'cipher-security-boundary/1',
  at: new Date().toISOString(),
  label: 'ISOLATED INSTANCE - injected HttpAccess with a fixture operator token; production 8741/8788 never contacted; no token file created, read or written',
  home: HOME,
  ports: { cipher: Number(CIPHER_PORT), resident_guard: RESIDENT_PORT },
  route_count: routes.length,
  sections: {},
  checks: {},
  failures: [],
  node_origins: null,
  external_origins: null,
};

function section(name, detail) {
  report.sections[name] = detail;
  console.log('SECTION ' + name + ' ' + JSON.stringify(detail).slice(0, 400));
}
function check(name, passed, evidence) {
  report.checks[name] = passed;
  if (!passed) report.failures.push({ check: name, evidence });
  console.log('CHECK ' + name + ' ' + (passed ? 'PASS' : 'FAIL') + ' ' + String(evidence == null ? '' : evidence).slice(0, 300));
}

// ---------------------------------------------------------------- section A
const unauth = [];
for (const route of routes) {
  const method = route.methods.includes('GET') ? 'GET' : (route.methods.includes('ANY') ? 'GET' : route.methods[0]);
  const res = await raw({ method, route: concrete(route.path), headers: { accept: 'application/json' } });
  let code = null;
  try { code = JSON.parse(res.body).error || null; } catch { code = null; }
  unauth.push({ path: route.path, method, status: res.status, code, error: res.error });
  if (res.status !== 401) {
    report.failures.push({ check: 'unauthenticated_refusal_fail_fast', evidence: { path: route.path, status: res.status, code } });
    break;
  }
}
const allRefused = unauth.length === routes.length && unauth.every((r) => r.status === 401 && r.code === 'ACCESS_REQUIRED');
section('A_unauthenticated_refusal', { probed: unauth.length, of: routes.length, all_401_access_required: allRefused });
check('every_route_refuses_unauthenticated', allRefused,
  unauth.filter((r) => r.status !== 401).slice(0, 5));

// ---------------------------------------------------------------- section B
const boot = await raw({
  method: 'GET', route: '/',
  headers: { 'sec-fetch-dest': 'document', 'sec-fetch-mode': 'navigate', 'sec-fetch-site': 'none' },
});
const setCookie = String(boot.headers['set-cookie'] ? boot.headers['set-cookie'][0] : '');
const cookieValue = /cipher_session=([A-Za-z0-9_-]{43})/.exec(setCookie);
const COOKIE = cookieValue ? 'cipher_session=' + cookieValue[1] : '';
const noBootstrap = await raw({ method: 'GET', route: '/', headers: {} });
const sessionInfo = await raw({ method: 'GET', route: '/api/session', headers: { cookie: COOKIE } });
let sessionJson = null;
try { sessionJson = JSON.parse(sessionInfo.body); } catch { sessionJson = null; }
const CSRF = sessionJson && typeof sessionJson.csrf === 'string' ? sessionJson.csrf : '';
const forged = await raw({ method: 'GET', route: '/api/capabilities', headers: { cookie: 'cipher_session=' + 'A'.repeat(43) } });
const bearerWins = await raw({ method: 'GET', route: '/api/capabilities', headers: { authorization: 'Bearer ' + FIXTURE_TOKEN } });
const noFallback = await raw({ method: 'GET', route: '/api/capabilities', headers: { cookie: COOKIE, authorization: 'Bearer ' + 'b'.repeat(64) } });
section('B_session_mechanics', {
  bootstrap_status: boot.status,
  bootstrap_set_cookie: setCookie !== '',
  no_secfetch_set_cookie: String(noBootstrap.headers['set-cookie'] ? noBootstrap.headers['set-cookie'][0] : '') !== '',
  session_role: sessionJson ? sessionJson.role : null,
  session_has_csrf: CSRF !== '',
  forged_cookie_status: forged.status,
  native_bearer_status: bearerWins.status,
  bad_bearer_with_valid_cookie_status: noFallback.status,
});
check('same_device_bootstrap_grants_a_session', boot.status === 200 && setCookie !== '', { status: boot.status });
check('a_request_without_sec_fetch_headers_does_not_bootstrap',
  String(noBootstrap.headers['set-cookie'] ? noBootstrap.headers['set-cookie'][0] : '') === '', null);
check('session_endpoint_reports_operator_and_csrf', sessionJson && sessionJson.role === 'operator' && CSRF !== '', sessionJson);
check('a_forged_session_cookie_is_refused', forged.status === 401, { status: forged.status });
check('the_fixture_native_bearer_authenticates', bearerWins.status === 200, { status: bearerWins.status });
check('an_invalid_authorization_header_never_falls_back_to_a_cookie', noFallback.status === 401, { status: noFallback.status });

// ---------------------------------------------------------------- section C
const memBody = JSON.stringify({ form: 'working', text: 'boundary battery probe record', kind: 'observation' });
const jsonHeaders = (extra) => Object.assign({ 'content-type': 'application/json', cookie: COOKIE }, extra || {});
const csrfMissing = await raw({ method: 'POST', route: '/api/memory', headers: jsonHeaders(), body: memBody });
const csrfWrong = await raw({ method: 'POST', route: '/api/memory', headers: jsonHeaders({ 'x-cipher-csrf': 'wrong-token' }), body: memBody });
const beforeWrite = await raw({ method: 'GET', route: '/api/memory', headers: { cookie: COOKIE } });
let beforeCount = null;
try { beforeCount = JSON.parse(beforeWrite.body).count; } catch { beforeCount = null; }
const csrfRight = await raw({ method: 'POST', route: '/api/memory', headers: jsonHeaders({ 'x-cipher-csrf': CSRF }), body: memBody });
const afterWrite = await raw({ method: 'GET', route: '/api/memory', headers: { cookie: COOKIE } });
let afterCount = null;
try { afterCount = JSON.parse(afterWrite.body).count; } catch { afterCount = null; }
section('C_csrf', {
  missing_status: csrfMissing.status, wrong_status: csrfWrong.status, right_status: csrfRight.status,
  count_before: beforeCount, count_after: afterCount,
});
check('a_post_without_a_csrf_token_is_refused', csrfMissing.status === 403, { status: csrfMissing.status, body: redact(csrfMissing.body) });
check('a_post_with_a_wrong_csrf_token_is_refused', csrfWrong.status === 403, { status: csrfWrong.status, body: redact(csrfWrong.body) });
check('a_post_with_the_real_csrf_token_is_accepted_and_writes',
  csrfRight.status === 200 && beforeCount !== null && afterCount === beforeCount + 1,
  { status: csrfRight.status, beforeCount, afterCount });

// ---------------------------------------------------------------- section D
const crossOrigin = await raw({ method: 'GET', route: '/api/capabilities', headers: { cookie: COOKIE, origin: 'http://evil.example' } });
const badHost = await raw({ method: 'GET', route: '/api/capabilities', headers: { cookie: COOKIE, host: 'evil.example' } });
const ownOrigin = await raw({ method: 'GET', route: '/api/capabilities', headers: { cookie: COOKIE, origin: 'http://127.0.0.1:' + CIPHER_PORT } });
section('D_origin_and_host', { cross_origin: crossOrigin.status, bad_host: badHost.status, own_origin: ownOrigin.status });
check('a_cross_site_origin_header_is_refused', crossOrigin.status === 403, { status: crossOrigin.status, body: redact(crossOrigin.body) });
check('a_foreign_host_header_is_refused', badHost.status === 403, { status: badHost.status, body: redact(badHost.body) });
check('the_daemons_own_origin_is_accepted', ownOrigin.status === 200, { status: ownOrigin.status });

// ---------------------------------------------------------------- section E
// THE FINDING: requireCsrf() treats GET, HEAD and OPTIONS as safe. A route that
// mutates in its fall-through is therefore writable with no CSRF token at all.
const methodProbes = [];
for (const target of [
  { route: '/api/memory', body: memBody },
  { route: '/api/identity', body: JSON.stringify({ name: 'boundary-battery-probe' }) },
  { route: '/api/tasks', body: JSON.stringify({ text: 'boundary battery probe task' }) },
]) {
  for (const method of ['OPTIONS', 'HEAD']) {
    const pre = await raw({ method: 'GET', route: '/api/memory', headers: { cookie: COOKIE } });
    let preCount = null;
    try { preCount = JSON.parse(pre.body).count; } catch { preCount = null; }
    const res = await raw({
      method, route: target.route,
      headers: { 'content-type': 'application/json', cookie: COOKIE },
      body: target.body,
    });
    const post = await raw({ method: 'GET', route: '/api/memory', headers: { cookie: COOKIE } });
    let postCount = null;
    try { postCount = JSON.parse(post.body).count; } catch { postCount = null; }
    methodProbes.push({
      route: target.route, method, status: res.status,
      two_hundred: res.status >= 200 && res.status < 300,
      memory_count_before: preCount, memory_count_after: postCount,
      wrote_a_memory: preCount !== null && postCount !== null && postCount !== preCount,
    });
  }
}
const methodSafe = methodProbes.every((p) => !p.two_hundred && !p.wrote_a_memory);
section('E_method_guard', { probes: methodProbes });
check('head_and_options_cannot_reach_a_mutating_handler', methodSafe,
  methodProbes.filter((p) => p.two_hundred || p.wrote_a_memory));

// ---------------------------------------------------------------- section F
const headerTargets = [
  { label: 'document_200', res: boot },
  { label: 'unauthenticated_401', res: await raw({ method: 'GET', route: '/api/capabilities', headers: {} }) },
  { label: 'missing_static_404', res: await raw({ method: 'GET', route: '/definitely-not-here.html', headers: {} }) },
  { label: 'origin_denied_403', res: crossOrigin },
];
const REQUIRED_HEADERS = ['x-content-type-options', 'x-frame-options', 'referrer-policy', 'cache-control', 'x-robots-tag'];
const headerRows = headerTargets.map((t) => ({
  label: t.label, status: t.res.status,
  missing: REQUIRED_HEADERS.filter((h) => t.res.headers[h] === undefined),
}));
section('F_security_headers', { rows: headerRows });
check('every_response_carries_the_security_headers',
  headerRows.every((r) => r.missing.length === 0), headerRows.filter((r) => r.missing.length));

// ---------------------------------------------------------------- section G
const traversals = [
  '/..%2f..%2fpackage.json',
  '/%2e%2e%2f%2e%2e%2fpackage.json',
  '/..%5c..%5cpackage.json',
  '/desktop/../../../package.json',
  '/desktop/%2e%2e/%2e%2e/package.json',
  '/C:/Windows/win.ini',
  '/desktop/index.html%00.png',
];
const traversalRows = [];
for (const route of traversals) {
  const res = await raw({ method: 'GET', route, headers: {} });
  traversalRows.push({ route, status: res.status, leaked: /"name"\s*:\s*"cipher|\[fonts\]|\[extensions\]/.test(res.body) });
}
const realUi = await raw({ method: 'GET', route: '/desktop/index.html', headers: {} });
section('G_static_traversal', { rows: traversalRows, real_ui_status: realUi.status });
check('no_traversal_attempt_serves_a_file_outside_the_ui_root',
  traversalRows.every((r) => r.status !== 200 && !r.leaked), traversalRows.filter((r) => r.status === 200 || r.leaked));
check('the_real_ui_document_is_still_served', realUi.status === 200, { status: realUi.status });

// ---------------------------------------------------------------- section H
const big = 'x'.repeat(1500000);
const declaredOversize = await raw({
  method: 'POST', route: '/api/memory',
  headers: jsonHeaders({ 'x-cipher-csrf': CSRF, 'content-length': String(Buffer.byteLength(big)) }),
  body: big,
});
const huge = 'y'.repeat(3000000);
const declaredHuge = await raw({
  method: 'POST', route: '/api/memory',
  headers: jsonHeaders({ 'x-cipher-csrf': CSRF, 'content-length': String(Buffer.byteLength(huge)) }),
  body: huge,
});
const wrongType = await raw({
  method: 'POST', route: '/api/memory',
  headers: { 'content-type': 'text/plain', cookie: COOKIE, 'x-cipher-csrf': CSRF },
  body: memBody,
});
const badJson = await raw({
  method: 'POST', route: '/api/memory',
  headers: jsonHeaders({ 'x-cipher-csrf': CSRF }), body: '{',
});
const arrayBody = await raw({
  method: 'POST', route: '/api/memory',
  headers: jsonHeaders({ 'x-cipher-csrf': CSRF }), body: '[]',
});
section('H_body_limits', {
  oversize_1_5mb: declaredOversize.status, huge_3mb: declaredHuge.status, huge_3mb_error: declaredHuge.error,
  wrong_content_type: wrongType.status, invalid_json: badJson.status, array_body: arrayBody.status,
});
check('a_body_over_the_limit_is_refused', declaredOversize.status === 413, { status: declaredOversize.status });
check('a_body_over_the_discard_limit_is_refused_or_reset',
  declaredHuge.status === 413 || declaredHuge.error !== null, { status: declaredHuge.status, error: declaredHuge.error });
check('a_non_json_content_type_is_refused', wrongType.status === 415, { status: wrongType.status });
check('invalid_json_is_refused', badJson.status === 400, { status: badJson.status });
check('a_json_array_body_is_refused', arrayBody.status === 400, { status: arrayBody.status });

// ---------------------------------------------------------------- section I
const guest = access.issueGuestSession('boundary-battery-guest', { secure: false });
const GUEST_COOKIE = 'cipher_session=' + guest.id;
const guestHistory = await raw({ method: 'GET', route: '/api/chat/history', headers: { cookie: GUEST_COOKIE } });
const guestChat = await raw({
  method: 'POST', route: '/api/chat',
  headers: { 'content-type': 'application/json', cookie: GUEST_COOKIE, 'x-cipher-csrf': guest.csrf },
  body: JSON.stringify({ message: 'boundary battery guest probe' }),
});
const guestNoCsrf = await raw({
  method: 'POST', route: '/api/chat',
  headers: { 'content-type': 'application/json', cookie: GUEST_COOKIE },
  body: JSON.stringify({ message: 'boundary battery guest probe' }),
});
const guestDenied = [];
for (const target of [
  { method: 'GET', route: '/api/capabilities' },
  { method: 'GET', route: '/api/authority' },
  { method: 'GET', route: '/api/memory' },
  { method: 'GET', route: '/api/status' },
  { method: 'POST', route: '/api/memory' },
]) {
  const res = await raw({
    method: target.method, route: target.route,
    headers: { 'content-type': 'application/json', cookie: GUEST_COOKIE, 'x-cipher-csrf': guest.csrf },
    body: target.method === 'POST' ? '{}' : null,
  });
  guestDenied.push({ route: target.route, method: target.method, status: res.status, body: redact(res.body).slice(0, 120) });
}
section('I_guest_narrowing', {
  history: guestHistory.status, chat: guestChat.status, chat_without_csrf: guestNoCsrf.status, denied: guestDenied,
});
check('a_guest_can_read_chat_history', guestHistory.status === 200, { status: guestHistory.status });
check('a_guest_can_post_chat', guestChat.status === 200, { status: guestChat.status, body: redact(guestChat.body).slice(0, 200) });
check('a_guest_post_without_csrf_is_refused', guestNoCsrf.status === 403, { status: guestNoCsrf.status });
check('a_guest_is_denied_every_other_route',
  guestDenied.every((r) => r.status === 403), guestDenied.filter((r) => r.status !== 403));

// ---------------------------------------------------------------- section J
const authorityDelete = await raw({
  method: 'DELETE', route: '/api/authority',
  headers: jsonHeaders({ 'x-cipher-csrf': CSRF }), body: '{}',
});
const authorityGet = await raw({ method: 'GET', route: '/api/authority', headers: { cookie: COOKIE } });
section('J_method_honesty', { delete_status: authorityDelete.status, delete_body: redact(authorityDelete.body).slice(0, 160), get_status: authorityGet.status });
check('a_wrong_method_on_api_authority_is_not_reported_as_success',
  !(authorityDelete.status >= 200 && authorityDelete.status < 300),
  { status: authorityDelete.status, body: redact(authorityDelete.body).slice(0, 160) });

// ---------------------------------------------------------------- verdict
report.node_origins = [...new Set(nodeOrigins)];
report.external_origins = [...new Set(externalOrigins)];
report.checks.production_never_contacted = externalOrigins.length === 0;
report.checks.no_external_egress = externalOrigins.length === 0;
const failed = report.failures.length;
report.verdict = failed === 0 ? 'PASS_SECURITY_BOUNDARY' : 'FAIL_SECURITY_BOUNDARY';
report.failed_checks = failed;

fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2) + '\n');
try { fs.writeFileSync(MIRROR, JSON.stringify(report, null, 2) + '\n'); } catch { /* the off-volume mirror is best effort */ }

const md = [];
md.push('# Cipher security boundary battery - ' + report.at);
md.push('');
md.push('- Verdict: **' + report.verdict + '** (' + failed + ' failed checks)');
md.push('- Isolated daemon on port ' + CIPHER_PORT + '; scratch home `' + HOME + '`');
md.push('- Injected `HttpAccess` with a fixture operator token: no token file created, read or written');
md.push('- Routes parsed from src/server.mjs: ' + routes.length);
md.push('- Production ports 8741/8788 contacted: **no**; external origins: ' + externalOrigins.length);
md.push('');
md.push('| Check | Result |');
md.push('| --- | --- |');
for (const name of Object.keys(report.checks)) {
  md.push('| `' + name + '` | ' + (report.checks[name] ? 'PASS' : 'FAIL') + ' |');
}
md.push('');
if (failed) {
  md.push('## Failures');
  md.push('');
  for (const f of report.failures) {
    md.push('- `' + f.check + '` - ' + redact(JSON.stringify(f.evidence)).slice(0, 600));
  }
  md.push('');
}
fs.writeFileSync(DOC, md.join('\n') + '\n');

console.log('VERDICT ' + report.verdict + ' failed=' + failed + ' routes=' + routes.length);

server.close();
residentGuard.close();
process.exit(failed === 0 ? 0 : 1);
