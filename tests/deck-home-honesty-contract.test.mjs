// THE HOME SECTION-HONESTY CONTRACT.
//
// HOME is the first thing the operator reads. It asks nine routes for itself
// and, until this contract, replaced every failed read with null:
//
//   /api/status                     an unreadable status is rendered as an
//                                   uptime of an em dash and nothing else
//   /api/workshop/telemetry         the attention line says the readings could
//                                   not be loaded but never names the route
//   /api/workshop/registry          an unreadable registry is rendered as
//                                   '0 / 0' abilities ready
//   /api/droid/state                an unreadable droid state is rendered as
//                                   presence 'unknown', engine 'unknown',
//                                   microphone 'muted' and mission 'none' -
//                                   a microphone state the daemon never reported
//   /api/tasks, /api/initiative,    daily operations degrades honestly in words
//   /api/delegation/continuity,     but HOME itself says nothing about the read
//   /api/mesh/state,
//   /api/workshop/project-status
//
// and the closing line of the section claims 'Nothing is complaining. The
// machine is calm.' while routes it depends on never answered.
//
// This contract evaluates the REAL shipped RENDER object extracted from the
// file the daemon serves, with the REAL renderDailyOperations from
// src/ui/daily-operations.js, so it cannot pass against a copy.
//
// RED-first: every case that kills one route fails against commit 21a0075; the
// guards pass before and after.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const SOURCE = fs.readFileSync(new URL('../src/ui/deck.js', import.meta.url), 'utf8');
const LINES = SOURCE.split(/\r?\n/);
const DAILY_SOURCE = fs.readFileSync(new URL('../src/ui/daily-operations.js', import.meta.url), 'utf8');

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

function extractConstLine(name) {
  return LINES.find((l) => l.startsWith('const ' + name + ' = ')) || '';
}

function extractConstBlock(name) {
  const start = LINES.findIndex((l) => l.startsWith('const ' + name + ' = '));
  if (start < 0) return '';
  const open = LINES[start].includes('{') ? '}' : ']';
  const taken = [];
  for (let i = start; i < LINES.length; i += 1) {
    taken.push(LINES[i]);
    if (LINES[i].trim() === open + ';') break;
  }
  return taken.join('\n');
}

function extractRenderObject() {
  const start = LINES.findIndex((l) => l.startsWith('const RENDER = {'));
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

// The real daily-operations module, evaluated as it ships.
const renderDailyOperations = new Function(
  DAILY_SOURCE.replace('export function renderDailyOperations', 'function renderDailyOperations') + '\nreturn renderDailyOperations;'
)();

let current = {};
const asked = [];
const jget = async (route) => {
  asked.push(route);
  const entry = current[route];
  if (!entry) throw new Error('the contract did not stub ' + route);
  if (entry.fail) throw new Error(entry.fail);
  return entry.ok;
};

const RENDER = new Function(
  'jget', 'routingChoices', 'routingSelectMarkup', 'renderDailyOperations',
  [
    extractConstLine('esc'),
    extractConstBlock('TIER_NAME'),
    extractConstBlock('LOCAL_HELPER_ROLES'),
    extractFunction('stat'),
    extractFunction('reading'),
    extractFunction('statusChip'),
    extractFunction('localHelperCard'),
    extractFunction('ask'),
    extractFunction('unreadable'),
    extractRenderObject().replace('const RENDER = ', 'return '),
  ].join('\n\n'),
)(jget, () => [], () => '', renderDailyOperations);

async function render(section, routes) {
  current = routes;
  asked.length = 0;
  return await RENDER[section]();
}

// A route name must appear as itself, not as the prefix of a longer route.
function namesRoute(html, route) {
  const at = html.indexOf(route);
  if (at < 0) return false;
  const next = html.charAt(at + route.length);
  return !next || !/[A-Za-z0-9/_-]/.test(next);
}

function assertHonest(html, route, label) {
  assert.ok(namesRoute(html, route), label + ' must name the route it could not read (' + route + '): ' + html.slice(0, 600));
  assert.match(html, FAILURE, label + ' must say the route could not be read: ' + html.slice(0, 600));
}

// The rendered value of one stat row, or null when the row is not rendered.
function statValue(html, label) {
  const found = html.match(new RegExp('<span class="k">' + label + '</span><span class="v[^"]*">([^<]*)</span>'));
  return found ? found[1] : null;
}

const stub = (route, payload) => ({ [route]: { ok: payload } });

const STATUS = stub('/api/status', { name: 'Cipher', home: 'L:/REALHOME', uptime_s: 3600, memory: { long_term: 1 }, open_tasks: 0 });
const TELEMETRY = stub('/api/workshop/telemetry', {
  sampled_at: '2026-12-05T00:00:00.000Z',
  signals: {
    cpu_load_pct: { state: 'VALUE', value: 12 },
    ram_used_pct: { state: 'VALUE', value: 55 },
    disk_free_gb: { state: 'VALUE', value: 65.3 },
    disk_used_pct: { state: 'VALUE', value: 40 },
    gpu: { state: 'VALUE', value: 'a-real-gpu' },
    cpu_package_temp_c: { state: 'VALUE', value: 55 },
    battery_pct: { state: 'VALUE', value: 95 },
    ac_state: { state: 'VALUE', value: { on_ac: true } },
  },
});
const REGISTRY = stub('/api/workshop/registry', { entries: Array(10).fill({ id: 'cap' }), counts: { READY: 8 }, building: false, generated_at: '2026-12-05T00:00:00.000Z' });
const DROID = stub('/api/droid/state', { schema: 'cipher-droid-state/1', state: 'resting', mic: 'wake_ready', engine: 'ready', mission: 'A REAL MISSION', detail: null, voice_level: 0, at: '2026-12-05T00:00:00.000Z' });
const TASKS = stub('/api/tasks', { tasks: [{ owner: 'operator', status: 'open', text: 'A REAL TASK' }] });
const INITIATIVE = stub('/api/initiative', {
  generated_at: '2026-12-05T00:00:01.000Z',
  suggestions: [{ priority: 'HIGH', title: 'A REAL FINDING', finding: 'A real finding body.', evidence: [{ source: 'git status --porcelain=v1', project: 'fixture', detail: '2 tracked changes', observed_at: '2026-12-05T00:00:00.000Z' }] }],
});
const CONTINUITY = stub('/api/delegation/continuity', { ok: true, tasks: [{ id: 'child-real', continuity: { classification: 'ACTIVE', reasonCodes: ['LIVE'] } }] });
const MESH = stub('/api/mesh/state', { ok: true, result: { availability: 'AVAILABLE', self: 'cipher', ts: '2026-12-05T00:00:02.000Z', assignments: [{ owner: 'cipher', status: 'ACTIVE', project: 'fixture' }] } });
const PROJECT_STATUS = stub('/api/workshop/project-status', {
  ok: true, source: 'commissioned project registry snapshot', snapshotAt: '2026-12-05T00:00:03.000Z',
  projectCount: 1, displayedCount: 1, truncated: false,
  projects: [{ name: 'real-project', gitState: 'CLEAN', branch: 'main', head: 'a'.repeat(40), trackedChanges: 0, untracked: 0, observedAt: '2026-12-05T00:00:03.000Z' }],
});

const HOME_ROUTES = [
  '/api/status',
  '/api/workshop/telemetry',
  '/api/workshop/registry',
  '/api/droid/state',
  '/api/tasks',
  '/api/initiative',
  '/api/delegation/continuity',
  '/api/mesh/state',
  '/api/workshop/project-status',
];

const HEALTHY = Object.assign({}, STATUS, TELEMETRY, REGISTRY, DROID, TASKS, INITIATIVE, CONTINUITY, MESH, PROJECT_STATUS);
const withDead = (route) => Object.assign({}, HEALTHY, { [route]: { fail: 'Failed to fetch' } });

for (const route of HOME_ROUTES) {
  test('HOME names ' + route + ' when it could not be read', async () => {
    const html = await render('home', withDead(route));
    assertHonest(html, route, 'HOME');
  });
}

test('HOME does not report a microphone state for a droid route it could not read', async () => {
  const html = await render('home', withDead('/api/droid/state'));
  assert.notEqual(statValue(html, 'Microphone'), 'muted', 'an unreadable droid state is not a muted microphone: ' + html.slice(0, 600));
});

test('HOME does not report an invented presence for a droid route it could not read', async () => {
  const html = await render('home', withDead('/api/droid/state'));
  assert.notEqual(statValue(html, 'Presence'), 'unknown', 'an unreadable droid state is not a reported unknown presence: ' + html.slice(0, 600));
});

test('HOME does not report an invented engine state for a droid route it could not read', async () => {
  const html = await render('home', withDead('/api/droid/state'));
  assert.notEqual(statValue(html, 'Engine'), 'unknown', 'an unreadable droid state is not a reported unknown engine: ' + html.slice(0, 600));
});

test('HOME does not report an invented mission for a droid route it could not read', async () => {
  const html = await render('home', withDead('/api/droid/state'));
  assert.notEqual(statValue(html, 'Mission'), 'none', 'an unreadable droid state is not a daemon that reports no mission: ' + html.slice(0, 600));
});

test('HOME does not report zero abilities ready for a registry it could not read', async () => {
  const html = await render('home', withDead('/api/workshop/registry'));
  const abilities = statValue(html, 'Abilities ready');
  assert.ok(abilities === null || !/\d/.test(abilities), 'an unreadable registry is not a registry with no abilities: ' + html.slice(0, 600));
});

test('HOME does not claim nothing is complaining while a route could not be read', async () => {
  for (const route of HOME_ROUTES) {
    const html = await render('home', withDead(route));
    assert.ok(!html.includes('Nothing is complaining'),
      'HOME claimed the machine is calm while ' + route + ' never answered: ' + html.slice(0, 600));
  }
});

test('GUARD HOME still reports the droid facts it could read', async () => {
  const html = await render('home', HEALTHY);
  assert.equal(statValue(html, 'Presence'), 'resting', 'a readable droid state must still be shown');
  assert.equal(statValue(html, 'Engine'), 'ready', 'a readable engine state must still be shown');
  assert.equal(statValue(html, 'Microphone'), 'wake_ready', 'a readable microphone state must still be shown');
  assert.equal(statValue(html, 'Mission'), 'A REAL MISSION', 'a readable mission must still be shown');
});

test('GUARD HOME still reports the abilities it could read', async () => {
  const html = await render('home', HEALTHY);
  assert.equal(statValue(html, 'Abilities ready'), '8 / 10', 'a readable registry must still report its counts');
});

test('GUARD HOME still claims calm when every route answered and nothing complains', async () => {
  const html = await render('home', HEALTHY);
  assert.ok(html.includes('Nothing is complaining'), 'a fully readable calm machine must still be reported calm: ' + html.slice(0, 600));
  assert.ok(!html.includes('Could not read'), 'a fully readable HOME must not report an unreadable route: ' + html.slice(0, 600));
});

test('GUARD HOME still renders the daily operations brief it could read', async () => {
  const html = await render('home', HEALTHY);
  assert.ok(html.includes('A REAL TASK'), 'a readable task ledger must still be listed');
  assert.ok(html.includes('A REAL FINDING'), 'a readable initiative must still be listed');
  assert.ok(html.includes('real-project'), 'a readable project snapshot must still be listed');
  assert.ok(html.includes('fixture · ACTIVE'), 'a readable mesh assignment must still be listed');
});

test('GUARD HOME asks for exactly the routes it renders', async () => {
  await render('home', HEALTHY);
  assert.deepEqual([...new Set(asked)].sort(), [...HOME_ROUTES].sort(), 'HOME asked for a route nothing in its render uses, or stopped asking for one it renders');
});
