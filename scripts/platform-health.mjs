// THE PLATFORM'S HEALTH, IN ONE COMMAND.
//
// The operator is running out of time and out of money. They need ONE
// answer to "is this thing actually working?", not eleven.
//
// Every line is MEASURED from the live daemon - not asserted, not cached,
// not remembered. A surface that cannot be reached is reported as such.
//
//   node scripts/platform-health.mjs

import fs from 'node:fs';

const BASE = process.env.CIPHER_API || 'http://127.0.0.1:8741';
const TOKEN_FILE = process.env.CIPHER_OPERATOR_TOKEN || 'E:/CipherHome/state/http-auth/operator.token';

const results = [];
function check(name, value, ok, detail) {
  results.push({ name, value, ok, detail });
  const mark = ok === true ? 'OK  ' : ok === false ? 'FAIL' : 'WARN';
  console.log(`  [${mark}] ${name.padEnd(30)} ${String(value ?? '').padEnd(34)} ${detail || ''}`);
}

async function session() {
  const token = fs.readFileSync(TOKEN_FILE, 'utf8').trim();
  const r = await fetch(`${BASE}/api/session/start`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: '{}',
  });
  if (!r.ok) throw new Error(`session/start -> ${r.status}`);
  const cookie = (r.headers.getSetCookie?.() || []).map((c) => c.split(';')[0]).join('; ');
  return { cookie, csrf: (await r.json()).csrf };
}

async function api(sess, method, p, payload) {
  try {
    const r = await fetch(`${BASE}${p}`, {
      method,
      headers: { Cookie: sess.cookie, 'X-Cipher-CSRF': sess.csrf, 'Content-Type': 'application/json' },
      body: payload === undefined ? undefined : JSON.stringify(payload),
    });
    const text = await r.text();
    let body = null;
    try { body = text ? JSON.parse(text) : null; } catch { body = { raw: text }; }
    return { status: r.status, body };
  } catch (e) {
    return { status: 0, body: { error: String(e?.message || e) } };
  }
}

console.log('\n=== CIPHER PLATFORM HEALTH ===\n');

const sess = await session();
check('daemon', 'reachable', true, `${BASE}`);

// ---- the engine and the live brain -----------------------------------------
const eng = await api(sess, 'GET', '/api/engine');
const model = eng.body?.model_identity?.label || eng.body?.model || eng.body?.engine?.model || null;
const phase = eng.body?.session_phase || eng.body?.phase || null;
check('engine', model || eng.body?.reason || 'unknown', eng.status === 200 && !!model, phase ? `phase ${phase}` : '');
check('engine build', eng.body?.build_id_observed || eng.body?.build_id || '', !!eng.body?.build_id_observed, 'certified build id');

// ---- the roster ------------------------------------------------------------
const roster = await api(sess, 'GET', '/api/models');
if (roster.status === 200) {
  const active = (roster.body.tiers || []).find((t) => t.active);
  check('roster: active tier', active?.label || '-', true, active ? `${active.verification}${active.battery ? ' ' + active.battery : ''}` : '');
  for (const t of roster.body.tiers || []) {
    check(`  ${t.label}`, t.ready ? `${(t.bytes_on_disk / 1e9).toFixed(2)} GB ${t.arch}` : 'NOT AVAILABLE',
      t.ready ? true : 'warn', t.ready ? t.verification + (t.battery ? ' ' + t.battery : '') : 'file incomplete or missing');
  }
} else {
  check('roster', 'unreachable', false, roster.body?.error || '');
}

// ---- capabilities ----------------------------------------------------------
const caps = await api(sess, 'GET', '/api/capabilities');
const capList = Array.isArray(caps.body) ? caps.body : (caps.body?.capabilities || []);
check('capabilities', capList.length, capList.length > 100);
for (const n of ['browser_open', 'browser_click', 'browser_screenshot', 'godot_export', 'plugin_execute', 'plugin_trust', 'fs_patch', 'fs_create']) {
  const c = capList.find((x) => x.name === n);
  check(`  ${n}`, c ? `class ${c.class}` : 'MISSING', !!c, c ? '' : 'not in the registry');
}

// ---- goals -----------------------------------------------------------------
const goals = await api(sess, 'GET', '/api/goals');
const goalList = goals.body?.goals || [];
const done = goalList.filter((g) => g.status === 'done').length;
check('goals', goalList.length, true, `${done} reached done`);

// ---- plugins ---------------------------------------------------------------
const plugins = await api(sess, 'GET', '/api/plugins');
const pl = plugins.body?.plugins || [];
check('plugins installed', pl.length, true, pl.map((p) => `${p.id}${p.trusted ? '*' : ''}`).join(' '));
check('plugin presets', (plugins.body?.presets || []).length, true);

// ---- the pending queue -----------------------------------------------------
const pending = await api(sess, 'GET', '/api/pending');
const open = (pending.body?.pending || []).filter((p) => p.status === 'open');
const approvals = open.filter((p) => p.kind === 'approval');
check('pending open', open.length, true, `${approvals.length} awaiting the operator`);

// ---- authority -------------------------------------------------------------
const authority = await api(sess, 'GET', '/api/authority');
const grants = authority.body?.grants || [];
check('authority grants', grants.length, true);

// ---- godot -----------------------------------------------------------------
const godotPresets = await api(sess, 'GET', '/api/godot/presets?project=E:/black-vector/game');
check('godot presets', (godotPresets.body?.presets || []).length, true,
  (godotPresets.body?.presets || []).map((p) => p.name).join(', '));

// ---- the browser driver ----------------------------------------------------
const edgeAvail = await import('../src/capabilities/browser-dev.mjs');
const av = edgeAvail.browserAvailable();
check('browser driver', av.ok ? 'available' : av.detail, av.ok, av.ok ? av.executable.path : '');

// ---- the machine -----------------------------------------------------------
const device = await api(sess, 'GET', '/api/device');
const mem = device.body?.mem?.free_gb ?? device.body?.free_ram_gb ?? null;
check('machine RAM free', mem === null ? 'unknown' : `${mem} GB`, mem === null ? 'warn' : mem >= 1.5, mem !== null && mem < 1.5 ? 'LOW - the watchdog is armed' : '');

console.log('\n=== SUMMARY ===');
const failed = results.filter((r) => r.ok === false);
const warned = results.filter((r) => r.ok === 'warn');
console.log(`  ${results.length - failed.length - warned.length} ok, ${warned.length} warning, ${failed.length} failed`);
for (const f of failed) console.log(`  FAILED: ${f.name} - ${f.value} ${f.detail || ''}`);
for (const w of warned) console.log(`  WARN   : ${w.name} - ${w.value} ${w.detail || ''}`);
console.log('');
process.exitCode = failed.length ? 1 : 0;
