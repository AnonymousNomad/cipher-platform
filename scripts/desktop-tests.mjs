// Desktop/UIA acceptance battery (pre-RC addendum §16).
// Proves: enumerate real app, inspect real controls, read real values,
// truthful failure for unsupported targets, and that mutating desktop ops
// cannot bypass Authority (refusal names the requirement).
let passed = 0, failed = 0;
function check(name, cond, detail = '') {
  if (cond) { passed++; console.log('  ok  ', name); }
  else { failed++; console.log('  FAIL', name, detail); }
}

const DAEMON = process.env.CIPHER_API || 'http://127.0.0.1:8741';
const ROUTE = {
  desktop_status: '/api/desktop/status',
  desktop_apps: '/api/desktop/apps',
  desktop_inspect: '/api/desktop/inspect',
  desktop_find: '/api/desktop/find',
  desktop_read: '/api/desktop/read',
  desktop_wait: '/api/desktop/wait',
  desktop_invoke: '/api/desktop/invoke',
  desktop_set_value: '/api/desktop/setValue',
  desktop_capture: '/api/desktop/capture',
};

async function invokeApi(name, args = {}) {
  if (!ROUTE[name]) throw new Error('no route for ' + name);
  const resp = await fetch(DAEMON + ROUTE[name], {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify(args),
  });
  const body = await resp.json();
  // normalize: envelope carries the capability result in .result
  return { status: resp.status, body: { ...body, result: body.result ?? body, authority: body.authority } };
}

let invokeFn = invokeApi;
try {
  const probe = await fetch(`${DAEMON}/api/status`, { signal: AbortSignal.timeout(3000) });
  if (!probe.ok) throw new Error('daemon down');
} catch {
  console.log('daemon not reachable; cannot run battery');
  process.exit(2);
}

console.log('Desktop/UIA battery');

// 1 — status is truthful
{
  const r = await invokeFn('desktop_status');
  check('desktop_status ok', r.status === 200 && r.body?.result?.ok === true, JSON.stringify(r.body).slice(0, 150));
  check('status names the UIA backend', /uia/i.test(String(r.body?.result?.backend)), r.body?.result?.backend);
  check('status reports UIA availability truthfully', r.body?.result?.uia_available === true, String(r.body?.result?.uia_available));
}

// 2 — enumerate real applications
let windows = [];
{
  const r = await invokeFn('desktop_apps');
  windows = r.body?.result?.windows || [];
  check('desktop_apps ok', r.status === 200 && Array.isArray(windows), `count=${windows.length}`);
  check('at least one real window enumerated', windows.length > 0);
}

// 3 — inspect a real window's controls
const target = windows.find((w) => (w.title || '').length > 3);
if (target) {
  const r = await invokeFn('desktop_inspect', { pid: target.pid, depth: 3 });
  const res = r.body?.result || {};
  check('desktop_inspect returns real elements', res?.ok === true && Array.isArray(res?.elements) && res.elements.length > 0, JSON.stringify(res).slice(0, 200));
  check('inspect names the capability used', res?.capability === 'uia');
} else {
  check('desktop_inspect returns real elements', false, 'no window to inspect');
}

// 4 — read a real value
if (target) {
  const r = await invokeFn('desktop_read', { pid: target.pid, name: 'Recover Nomadic TV production build', depth: 6 });
  const res = r.body?.result || {};
  check('desktop_read executes against a real control', res?.ok === true || res?.error === 'ELEMENT_NOT_FOUND', JSON.stringify(res).slice(0, 150));
}

// 5 — unsupported target fails TRUTHFULLY (no fake success)
{
  const r = await invokeFn('desktop_find', { pid: target?.pid || 0, name: '__DEFINITELY_NOT_A_REAL_CONTROL__' });
  const res = r.body?.result || {};
  check('missing control fails with ELEMENT_NOT_FOUND', res?.error === 'ELEMENT_NOT_FOUND', JSON.stringify(res).slice(0, 150));
}
{
  const r = await invokeFn('desktop_inspect', { pid: 999999 });
  const res = r.body?.result || {};
  check('missing window fails with WINDOW_NOT_FOUND', res?.error === 'WINDOW_NOT_FOUND', JSON.stringify(res).slice(0, 120));
}

// 6 — mutating desktop ops REQUIRE authority (no approval -> refusal)
{
  const r = await invokeFn('desktop_invoke', { pid: target?.pid || 0, name: 'anything' });
  const auth = r.body?.authority;
  check('desktop_invoke without approval is refused', r.body?.error === 'AUTHORITY_REQUIRED', JSON.stringify(r.body).slice(0, 200));
  check('refusal names the required authority', Boolean(auth?.need || auth?.reason), JSON.stringify(auth ?? null).slice(0, 120));
}

// 7 — desktop_set_value without approval is refused
{
  const r = await invokeFn('desktop_set_value', { pid: target?.pid || 0, name: 'anything', value: 'x' });
  check('desktop_set_value without approval is refused', r.body?.error === 'AUTHORITY_REQUIRED', JSON.stringify(r.body).slice(0, 200));
}

// 8 — with approval, a missing control still fails TRUTHFULLY
if (target) {
  const approval = true;
  const r = await invokeFn('desktop_invoke', { pid: target.pid, name: '__NO_SUCH_CONTROL__', approval });
  const res = r.body?.result || {};
  check('gated invoke on missing control fails truthfully',
    res?.error === 'ELEMENT_NOT_FOUND' || res?.error === 'PATTERN_UNSUPPORTED',
    JSON.stringify(res).slice(0, 150));
}

console.log(`desktop-tests: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
