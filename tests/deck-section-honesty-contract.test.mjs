// THE DECK SECTION-HONESTY CONTRACT.
//
// The v6 fault-injection walkthrough measured every control-deck section with
// the routes it asks for itself. Several of them degrade silently: a renderer
// catches a failed read, substitutes an empty list, and then states a fact the
// section cannot support.
//
//   HANDS     "Generated from the live capability registry - 0 entries" when
//             the registry could not be read at all.
//   MISSIONS  "No mission receipts yet." for a ledger that could not be read, an
//             empty workflows block for a recipes route that never answered, and
//             a helpers line blaming an unauthenticated session for a route that
//             simply did not answer.
//   MEMORY    "No memories yet." for an unreadable ledger, "not synced" for an
//             unreadable sidecar, and an invented home for an unreadable status.
//   SHIELD    "No standing grants. Everything mutating is refused by default."
//             for an authority route that could not be read, and a supervisor
//             route fetched and never rendered.
//   SETTINGS  "NOT BUILT" for a supervisor route that could not be read, and a
//             registered count of 0 for an unreadable registry.
//   BODY      unavailable statements that never name the route behind them,
//             for the readings and for the process list.
//   MIND      two routes fetched and never rendered, and "not loaded" for an
//             engine route that could not be read.
//
// A section that fetches a route it never renders is a defect in itself, so
// SHIELD and MIND are both held to that law.
//
// This contract evaluates the REAL shipped RENDER object, extracted from the
// file the daemon serves, so it cannot pass against a copy or a
// re-implementation.
//
// RED-first: every case that kills a route fails against commit 5cdd58c; the
// guards pass before and after.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const SOURCE = fs.readFileSync(new URL('../src/ui/deck.js', import.meta.url), 'utf8');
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
)(jget, () => [], () => '', () => '');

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
  assert.ok(namesRoute(html, route), label + ' must name the route it could not read (' + route + '): ' + html.slice(0, 400));
  assert.match(html, FAILURE, label + ' must say the route could not be read: ' + html.slice(0, 400));
}

// Each stub is keyed by the route it answers, so a section under test is given
// healthy neighbours and exactly one dead route.
const stub = (route, payload) => ({ [route]: { ok: payload } });
const REGISTRY = stub('/api/workshop/registry', { entries: [{ id: 'cap-one', name: 'CAP ONE', category: 'core', status: 'READY', version: '1.0', authority_tier: 1, capabilities: ['read'], manual: 'docs/cap-one.md' }], counts: { READY: 1 }, generated_at: '2026-12-05T00:00:00.000Z' });
const EVIDENCE = stub('/api/evidence', { receipts: [{ mission: 'A REAL MISSION', verdict: 'PASS', at: '2026-12-05' }] });
const RECIPES = stub('/api/workshop/recipes', { recipes: [{ name: 'A REAL RECIPE', goal: 'do the thing', step_count: 2, tools: ['t'] }] });
const HELPERS = stub('/api/delegation/local', { tasks: [{ id: 'task-1', status: 'RUNNING', role: { display_name: 'Local Reviewer' }, objective: 'A REAL OBJECTIVE' }] });
const SEATS = stub('/api/seats', { seats: [] });
const MEMORY = stub('/api/memory', { records: [{ ts: '2026-12-05T00:00:00.000Z', form: 'note', text: 'A REAL MEMORY' }] });
const STATUS = stub('/api/status', { name: 'Cipher', home: 'L:/REALHOME', uptime_s: 60, memory: { long_term: 1 }, open_tasks: 0 });
const HELIX = stub('/api/memory/helix', { result: { mode: 'mirror', events: 3, active: 2, superseded: 1 } });
const AUTHORITY = stub('/api/authority', { grants: [{ name: 'A REAL GRANT', scope: 'read' }], recent: [] });
const SUPERVISOR = stub('/api/droid/supervisor', { available: true, running: false, path: 'C:/droid.exe', reason: 'built' });
const PROFILE = stub('/api/operating-profile', { mode: 'developer', label: 'Developer', emphasis: 'Prioritize software engineering, project planning, repository evidence, debugging and verified development workflows.', choices: [{ id: 'personal', label: 'Personal Assistant' }, { id: 'developer', label: 'Developer' }] });
const TELEMETRY = stub('/api/workshop/telemetry', { sampled_at: '2026-12-05T00:00:00.000Z', signals: { cpu_load_pct: { state: 'VALUE', value: 12 } } });
const PROCESSES = stub('/api/workshop/processes?limit=5', { state: 'VALUE', value: [{ name: 'a-real-process', cpu_pct: 1, working_set_mb: 2 }] });
const ENGINE = stub('/api/engine', { system: { engine: { model: 'a-real-model', model_loaded: true, build_id: 'b1', session_phase: 'idle' }, service: 'covert-engine', execution: { device: { selected_device: 'cpu', canonicality: 'canonical', fallback_status: 'NONE' } }, config: { ctx_len: 4096 } } });
const DROID_STATE = stub('/api/droid/state', { state: 'idle' });

const dead = (route) => Object.assign({}, { [route]: { fail: 'Failed to fetch' } });

test('HANDS does not report an entry count for a registry it could not read', async () => {
  const html = await render('hands', dead('/api/workshop/registry'));
  assert.ok(!/0 entries/.test(html), 'an unreadable registry is not a registry with no entries: ' + html.slice(0, 300));
  assertHonest(html, '/api/workshop/registry', 'HANDS');
});

test('MISSIONS does not report an empty ledger for an evidence route it could not read', async () => {
  const html = await render('missions', Object.assign({}, RECIPES, HELPERS, SEATS, dead('/api/evidence')));
  assert.ok(!html.includes('No mission receipts yet.'), 'an unreadable ledger is not an empty ledger: ' + html.slice(0, 300));
  assertHonest(html, '/api/evidence', 'MISSIONS');
});

test('MISSIONS says so when the recipes route could not be read', async () => {
  const html = await render('missions', Object.assign({}, EVIDENCE, HELPERS, SEATS, dead('/api/workshop/recipes')));
  assertHonest(html, '/api/workshop/recipes', 'MISSIONS');
});

test('MISSIONS does not blame an unauthenticated session for a helpers route that did not answer', async () => {
  const html = await render('missions', Object.assign({}, EVIDENCE, RECIPES, SEATS, dead('/api/delegation/local')));
  assert.ok(!html.includes('authenticated operator session'), 'the section gave a reason it cannot support: ' + html.slice(0, 400));
  assertHonest(html, '/api/delegation/local', 'MISSIONS');
});

test('MISSIONS says so when the seats route could not be read', async () => {
  const html = await render('missions', Object.assign({}, EVIDENCE, RECIPES, HELPERS, dead('/api/seats')));
  assertHonest(html, '/api/seats', 'MISSIONS');
});

test('MEMORY does not report an empty ledger for a memory route it could not read', async () => {
  const html = await render('memory', Object.assign({}, STATUS, HELIX, dead('/api/memory')));
  assert.ok(!html.includes('No memories yet.'), 'an unreadable ledger is not an empty ledger: ' + html.slice(0, 300));
  assertHonest(html, '/api/memory', 'MEMORY');
});

test('MEMORY says so when the helix sidecar route could not be read', async () => {
  const html = await render('memory', Object.assign({}, MEMORY, STATUS, dead('/api/memory/helix')));
  assertHonest(html, '/api/memory/helix', 'MEMORY');
});

test('MEMORY does not invent a home for a status route it could not read', async () => {
  const html = await render('memory', Object.assign({}, MEMORY, HELIX, dead('/api/status')));
  assert.ok(!html.includes('CipherHome'), 'the section invented a home it never read: ' + html.slice(0, 400));
  assertHonest(html, '/api/status', 'MEMORY');
});

test('SHIELD does not report no standing grants for an authority route it could not read', async () => {
  const html = await render('shield', Object.assign({}, SUPERVISOR, dead('/api/authority')));
  assert.ok(!html.includes('No standing grants'), 'an unreadable authority route is not an authority with no grants: ' + html.slice(0, 300));
  assertHonest(html, '/api/authority', 'SHIELD');
});

test('SHIELD does not fetch a supervisor route it never renders', async () => {
  await render('shield', AUTHORITY);
  assert.deepEqual([...new Set(asked)].sort(), ['/api/authority'], 'SHIELD asked for a route nothing in its render uses');
});

test('SETTINGS does not report NOT BUILT for a supervisor route it could not read', async () => {
  const html = await render('settings', Object.assign({}, REGISTRY, RECIPES, PROFILE, dead('/api/droid/supervisor')));
  assert.ok(!html.includes('NOT BUILT'), 'the section reported a build state it could not read: ' + html.slice(0, 400));
  assertHonest(html, '/api/droid/supervisor', 'SETTINGS');
});

test('SETTINGS says so when the registry route could not be read', async () => {
  const html = await render('settings', Object.assign({}, RECIPES, SUPERVISOR, PROFILE, dead('/api/workshop/registry')));
  assertHonest(html, '/api/workshop/registry', 'SETTINGS');
});

test('SETTINGS says so when the recipes route could not be read', async () => {
  const html = await render('settings', Object.assign({}, REGISTRY, SUPERVISOR, PROFILE, dead('/api/workshop/recipes')));
  assertHonest(html, '/api/workshop/recipes', 'SETTINGS');
});

test('SETTINGS says so when the operating profile route could not be read', async () => {
  const html = await render('settings', Object.assign({}, REGISTRY, RECIPES, SUPERVISOR, dead('/api/operating-profile')));
  assertHonest(html, '/api/operating-profile', 'SETTINGS');
});

test('BODY names the telemetry route when the readings could not be read', async () => {
  const html = await render('body', Object.assign({}, PROCESSES, dead('/api/workshop/telemetry')));
  assertHonest(html, '/api/workshop/telemetry', 'BODY');
});

test('BODY names the processes route when the process list could not be read', async () => {
  const html = await render('body', Object.assign({}, TELEMETRY, dead('/api/workshop/processes?limit=5')));
  assert.ok(!html.includes('UNAVAILABLE</p>'), 'an unreadable process list is not a reading marked unavailable: ' + html.slice(0, 400));
  assertHonest(html, '/api/workshop/processes?limit=5', 'BODY');
});

test('MIND names the engine route when it could not be read', async () => {
  const html = await render('mind', dead('/api/engine'));
  assert.ok(!html.includes('not loaded'), 'an unreadable engine is not an engine with no model: ' + html.slice(0, 400));
  assertHonest(html, '/api/engine', 'MIND');
});

test('MIND does not fetch routes it never renders', async () => {
  await render('mind', Object.assign({}, ENGINE, DROID_STATE, REGISTRY));
  assert.deepEqual([...new Set(asked)].sort(), ['/api/engine'], 'MIND asked for routes nothing in its render uses');
});

test('GUARD HANDS still lists a registry it could read', async () => {
  const html = await render('hands', REGISTRY);
  assert.ok(html.includes('CAP ONE'), 'a readable registry must still be listed');
  assert.ok(html.includes('1 entries'), 'a readable registry must still report its count');
});

test('GUARD MISSIONS still lists receipts, recipes and helper tasks it could read', async () => {
  const html = await render('missions', Object.assign({}, EVIDENCE, RECIPES, HELPERS, SEATS));
  assert.ok(html.includes('A REAL MISSION'), 'a readable ledger must still be listed');
  assert.ok(html.includes('A REAL RECIPE'), 'readable recipes must still be listed');
  assert.ok(html.includes('A REAL OBJECTIVE'), 'readable helper tasks must still be listed');
});

test('GUARD MEMORY still lists records and the real home it could read', async () => {
  const html = await render('memory', Object.assign({}, MEMORY, STATUS, HELIX));
  assert.ok(html.includes('A REAL MEMORY'), 'readable records must still be listed');
  assert.ok(html.includes('L:/REALHOME'), 'the real home must still be shown');
});

test('GUARD SHIELD still lists grants it could read', async () => {
  const html = await render('shield', Object.assign({}, AUTHORITY, SUPERVISOR));
  assert.ok(html.includes('A REAL GRANT'), 'readable grants must still be listed');
});

test('GUARD SETTINGS still reports a built overlay it could read', async () => {
  const html = await render('settings', Object.assign({}, REGISTRY, RECIPES, SUPERVISOR, PROFILE));
  assert.ok(html.includes('built'), 'a readable supervisor must still be reported as built');
  assert.ok(!html.includes('NOT BUILT'), 'a readable supervisor must not be reported as NOT BUILT');
});

test('GUARD BODY still shows the readings and the process table it could read', async () => {
  const html = await render('body', Object.assign({}, TELEMETRY, PROCESSES));
  assert.ok(html.includes('a-real-process'), 'a readable process list must still be listed');
  assert.ok(html.includes('12'), 'a readable CPU load must still be shown');
});

test('GUARD MIND still shows the engine facts it could read', async () => {
  const html = await render('mind', ENGINE);
  assert.ok(html.includes('a-real-model'), 'a readable engine must still name its model');
  assert.ok(html.includes('b1'), 'a readable engine must still show its build id');
});
