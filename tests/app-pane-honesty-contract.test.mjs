// THE APP PANE-HONESTY CONTRACT.
//
// The panel surfaces in src/ui/app.js read routes of their own and render what
// comes back. Two laws are broken there today:
//
//   WORKBENCH  an unreadable /api/engine is replaced with { reachable: null },
//              so the Brain row reports 'starting - not ready' for an engine
//              nobody could read. The same class runs through the pane: an
//              unreadable voice profile is rendered as 'speak allowed', an
//              unreadable camera as 'off', an unreadable vision mode as
//              'mode OFF', an unreadable adb status as 'not installed' and an
//              unreadable browser status as 'unavailable'.
//   openSurface a pane whose loader threw says only 'Could not load.' - it names
//              neither the pane nor the reason.
//
// This contract evaluates the REAL shipped LOADERS object and the REAL
// openSurface extracted from the file the daemon serves, so it cannot pass
// against a copy or a re-implementation.
//
// RED-first: every case that kills one route fails against commit 21a0075; the
// guards pass before and after.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const SOURCE = fs.readFileSync(new URL('../src/ui/app.js', import.meta.url), 'utf8');
const LINES = SOURCE.split(/\r?\n/);

const FAILURE = /COULD NOT|DID NOT|UNREACHABLE|TIMED OUT|NOT ANSWERED|UNREADABLE|UNAVAILABLE/i;

function extractFunction(name) {
  const start = LINES.findIndex((l) => l.startsWith('function ' + name + '(') || l.startsWith('async function ' + name + '('));
  if (start < 0) return '';
  let depth = 0;
  const taken = [];
  for (let i = start; i < LINES.length; i += 1) {
    taken.push(LINES[i]);
    for (const character of LINES[i]) {
      if (character === '{') depth += 1;
      else if (character === '}') depth -= 1;
    }
    if (depth === 0) break;
  }
  return taken.join('\n');
}

function extractLoadObject() {
  const start = LINES.findIndex((l) => l.startsWith('const LOADERS = {'));
  if (start < 0) return '';
  let depth = 0;
  const taken = [];
  for (let i = start; i < LINES.length; i += 1) {
    taken.push(LINES[i]);
    for (const character of LINES[i]) {
      if (character === '{') depth += 1;
      else if (character === '}') depth -= 1;
    }
    if (depth === 0) break;
  }
  return taken.join('\n');
}

const LOADER_SOURCE = extractLoadObject();

let current = {};
const asked = [];
const jget = async (route) => {
  asked.push(route);
  const entry = current[route];
  if (!entry) throw new Error('the contract did not stub ' + route);
  if (entry.fail) throw new Error(entry.fail);
  return entry.ok;
};

const LOADERS = new Function('jget', 'jpost', [
  extractFunction('esc'),
  extractFunction('unwrap'),
  extractFunction('paneReason'),
  extractFunction('askRoute'),
  extractFunction('unreadableLine'),
  extractFunction('row'),
  extractFunction('group'),
  extractFunction('actions'),
  LOADER_SOURCE.replace('const LOADERS = ', 'return '),
].join('\n\n'))(jget, async () => ({}));

// openSurface is evaluated against a fake DOM so the real control flow runs.
const nodes = {
  '#panel': { hidden: true },
  '#panel-title': { textContent: '' },
  '#panel-body': { innerHTML: '', querySelectorAll: () => [] },
};
const bound = [];
const openSurface = new Function('$', 'LOADERS', 'bindPanelActions', [
  'let openName = null;',
  extractFunction('esc'),
  extractFunction('paneReason'),
  extractFunction('openSurface'),
  'return openSurface;',
].join('\n\n'))((selector) => nodes[selector] || null, LOADERS, (surface) => { bound.push(surface); });

async function renderWorkbench(routes) {
  current = routes;
  asked.length = 0;
  try {
    return { html: await LOADERS.workbench(), error: null };
  } catch (error) {
    return { html: '', error: String(error && error.message ? error.message : error) };
  }
}

// A route name must appear as itself, not as the prefix of a longer route.
function namesRoute(html, route) {
  const at = html.indexOf(route);
  if (at < 0) return false;
  const next = html.charAt(at + route.length);
  return !next || !/[A-Za-z0-9/_-]/.test(next);
}

function assertHonest(html, route, label, extra) {
  assert.ok(namesRoute(html, route), label + ' must name the route it could not read (' + route + ')' + (extra ? ' - ' + extra : '') + ': ' + html.slice(0, 500));
  assert.match(html, FAILURE, label + ' must say the route could not be read' + (extra ? ' - ' + extra : '') + ': ' + html.slice(0, 500));
}

// The rendered value of one pane row, or null when the row is not rendered.
function rowValue(html, label) {
  // A label such as "Eyes (screen)" carries regex metacharacters; the value is
  // matched literally.
  const safe = String(label).replace(/[.*+?^$(){}|[\]\\]/g, (ch) => '\\' + ch);
  const found = html.match(new RegExp('<span class="lbl">' + safe + '</span><span class="val">([^<]*)</span>'));
  return found ? found[1] : null;
}

const stub = (route, payload) => ({ [route]: { ok: payload } });

const STATUS = stub('/api/status', { name: 'Cipher', home: 'L:/REALHOME', version: '1.2.3' });
const VISION = stub('/api/vision/mode', { mode: 'OFF' });
const VOICE = stub('/api/voice/profile', { result: { muted: true } });
const CAMERA = stub('/api/camera/status', { result: { enabled: false } });
const DEVICE = stub('/api/device', {
  host: 'REALHOST', platform: 'win32', release: '10',
  cpu: { model: 'a-real-cpu', cores: 6 },
  mem: { used_pct: 55, free_gb: 6.1 },
  disks: [{ mount: 'E:', free_gb: 120, used_pct: 40 }],
});
const ADB_DEVICES = stub('/api/adb/devices', { devices: [{ model: 'a-real-tablet', serial: 'SERIAL123' }] });
const ADB_STATUS = stub('/api/adb/status', { adb: 'adb 1.0', available: true });
const BROWSER = stub('/api/browser/status', { available: true, read: true, live_tab: false });
const ENGINE = stub('/api/engine', { ready: true, reachable: true, runtime_label: 'a-real-engine' });

const WORKBENCH_ROUTES = [
  '/api/status',
  '/api/vision/mode',
  '/api/voice/profile',
  '/api/camera/status',
  '/api/device',
  '/api/adb/devices',
  '/api/adb/status',
  '/api/browser/status',
  '/api/engine',
];

const HEALTHY = Object.assign({}, STATUS, VISION, VOICE, CAMERA, DEVICE, ADB_DEVICES, ADB_STATUS, BROWSER, ENGINE);
const withDead = (route) => Object.assign({}, HEALTHY, { [route]: { fail: 'Failed to fetch' } });

test('the contract evaluates the real shipped pane loaders', () => {
  assert.ok(LOADER_SOURCE.length > 0, 'the instrument must extract const LOADERS from src/ui/app.js');
  assert.ok(LOADER_SOURCE.includes('async workbench()'), 'the extracted object must hold the workbench loader');
  assert.ok(LOADER_SOURCE.includes('async projects()'), 'the extracted object must hold the projects loader');
  assert.ok(LOADER_SOURCE.trimEnd().endsWith('};'), 'the extracted object must be complete: ' + LOADER_SOURCE.slice(-120));
});

for (const route of WORKBENCH_ROUTES) {
  test('WORKBENCH names ' + route + ' when it could not be read', async () => {
    const rendered = await renderWorkbench(withDead(route));
    assertHonest(rendered.html, route, 'WORKBENCH', rendered.error ? 'the loader threw: ' + rendered.error : '');
  });
}

test('WORKBENCH does not report a starting engine for an engine route it could not read', async () => {
  const rendered = await renderWorkbench(withDead('/api/engine'));
  const brain = rowValue(rendered.html, 'Brain');
  assert.ok(brain === null || !/starting/.test(brain), 'an unreadable engine is not an engine that is starting: ' + String(brain));
});

test('WORKBENCH does not report a voice permission for a voice route it could not read', async () => {
  const rendered = await renderWorkbench(withDead('/api/voice/profile'));
  assert.equal(rendered.error, null, 'a dead route must not take the whole pane down: ' + rendered.error);
  const voice = rowValue(rendered.html, 'Voice');
  assert.ok(voice === null || !/speak allowed/.test(voice), 'an unreadable voice profile is not a voice that may speak: ' + String(voice));
});

test('WORKBENCH does not report a camera consent state for a camera route it could not read', async () => {
  const rendered = await renderWorkbench(withDead('/api/camera/status'));
  assert.equal(rendered.error, null, 'a dead route must not take the whole pane down: ' + rendered.error);
  const camera = rowValue(rendered.html, 'Camera');
  assert.ok(camera === null, 'an unreadable camera status is not a camera that is off or on: ' + String(camera));
});

test('WORKBENCH does not report a screen mode for a vision route it could not read', async () => {
  const rendered = await renderWorkbench(withDead('/api/vision/mode'));
  assert.equal(rendered.error, null, 'a dead route must not take the whole pane down: ' + rendered.error);
  const eyes = rowValue(rendered.html, 'Eyes (screen)');
  assert.ok(eyes === null, 'an unreadable vision mode is not a mode of OFF: ' + String(eyes));
});

test('WORKBENCH does not report an ADB installation state for an adb status route it could not read', async () => {
  const rendered = await renderWorkbench(withDead('/api/adb/status'));
  assert.equal(rendered.error, null, 'a dead route must not take the whole pane down: ' + rendered.error);
  const adb = rowValue(rendered.html, 'ADB');
  assert.ok(adb === null, 'an unreadable adb status is not a machine without adb: ' + String(adb));
});

test('WORKBENCH does not report a browser capability for a browser route it could not read', async () => {
  const rendered = await renderWorkbench(withDead('/api/browser/status'));
  assert.equal(rendered.error, null, 'a dead route must not take the whole pane down: ' + rendered.error);
  const open = rowValue(rendered.html, 'Open / search');
  assert.ok(open === null, 'an unreadable browser status is not a browser that is ready or unavailable: ' + String(open));
});

test('a pane whose loader threw names the pane and the reason', async () => {
  const broken = { async workbench() { throw new Error('Failed to fetch'); } };
  const open = new Function('$', 'LOADERS', 'bindPanelActions', [
    'let openName = null;',
    extractFunction('esc'),
    extractFunction('paneReason'),
    extractFunction('openSurface'),
    'return openSurface;',
  ].join('\n\n'))((selector) => nodes[selector] || null, broken, () => {});
  await open('workbench');
  const html = nodes['#panel-body'].innerHTML;
  assert.ok(html.includes('workbench'), 'a pane that could not load must name the pane: ' + html);
  assert.ok(!/^<div class="empty">Could not load\.<\/div>$/.test(html), 'a pane that could not load must not stop at a bare sentence: ' + html);
  assert.ok(/route did not answer|did not answer|Failed to fetch/.test(html), 'a pane that could not load must give the reason: ' + html);
});

test('GUARD WORKBENCH still reports the brain it could read', async () => {
  const rendered = await renderWorkbench(HEALTHY);
  assert.equal(rowValue(rendered.html, 'Brain'), 'a-real-engine ready', 'a readable engine must still be reported');
});

test('GUARD WORKBENCH still reports the senses it could read', async () => {
  const rendered = await renderWorkbench(HEALTHY);
  assert.equal(rowValue(rendered.html, 'Eyes (screen)'), 'mode OFF', 'a readable vision mode must still be reported');
  assert.equal(rowValue(rendered.html, 'Voice'), 'muted', 'a readable voice profile must still be reported');
  assert.equal(rowValue(rendered.html, 'Camera'), 'off', 'a readable camera status must still be reported');
});

test('GUARD WORKBENCH still reports the machine it could read', async () => {
  const rendered = await renderWorkbench(HEALTHY);
  assert.equal(rowValue(rendered.html, 'Name'), 'Cipher', 'a readable status must still be reported');
  assert.equal(rowValue(rendered.html, 'Host'), 'REALHOST', 'a readable device must still be reported');
  assert.ok(rendered.html.includes('a-real-tablet'), 'a readable adb device list must still be listed');
  assert.equal(rowValue(rendered.html, 'Open / search'), 'ready', 'a readable browser status must still be reported');
});

test('GUARD WORKBENCH asks for exactly the routes it renders', async () => {
  await renderWorkbench(HEALTHY);
  assert.deepEqual([...new Set(asked)].sort(), [...WORKBENCH_ROUTES].sort(), 'WORKBENCH asked for a route nothing in its render uses, or stopped asking for one it renders');
});

test('GUARD a pane that loaded still renders its content and binds its actions', async () => {
  current = HEALTHY;
  bound.length = 0;
  await openSurface('workbench');
  const html = nodes['#panel-body'].innerHTML;
  assert.ok(html.includes('a-real-engine ready'), 'a loaded pane must render its content: ' + html.slice(0, 300));
  assert.deepEqual(bound, ['workbench'], 'a loaded pane must still bind its actions');
  assert.equal(nodes['#panel'].hidden, false, 'a loaded pane must still be shown');
});

test('GUARD an unknown pane is still refused', async () => {
  nodes['#panel-body'].innerHTML = '';
  await openSurface('not-a-pane');
  assert.equal(nodes['#panel-body'].innerHTML, '', 'an unknown pane must not render anything');
});
