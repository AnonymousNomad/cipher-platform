// THE DESKTOP-WORK HONESTY CONTRACT.
//
// The WORK surface of the Cipher desktop app is two modules over one page:
// command-centre.js renders the RUN and RESOURCES states, work.js renders the
// retained RECORD stack. Both read routes that can die, and the law of this
// surface is written at the top of command-centre.js: NO PANEL INVENTS A
// READING, and a route that cannot be read is LABELLED, never filled with a
// plausible number.
//
// This contract evaluates the REAL shipped modules against the REAL ids of the
// shipped markup - no copy and no re-implementation - and holds one law:
//
//   a panel that reads a route names that route and the fault in its own
//   visible text when the route cannot be read, and never renders a state that
//   implies the route answered.
//
// The panel table below is the specification: it says which routes each panel
// reads for its content, so a panel is judged against what it actually depends
// on and not against a route it merely declares.
//
// The v7 fault-injection run recorded 99 reviews on this surface. Two causes
// were the instrument's own - the region reader never ran, and whole-scope word
// sets masked every added failure word - and both are fixed in v9 and pinned by
// tests/fault-injection-instrument-contract.test.mjs. The rest are this
// contract's: panels that render EMPTY, 0, NO MODEL, NO GOAL or 'none reported'
// for a route that never answered, and panels that say a source failed without
// naming it.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../', import.meta.url));
const CENTRE = fs.readFileSync(path.join(REPO, 'src', 'ui', 'desktop', 'command-centre.js'), 'utf8');
const WORK = fs.readFileSync(path.join(REPO, 'src', 'ui', 'desktop', 'work.js'), 'utf8');
const HTML = fs.readFileSync(path.join(REPO, 'src', 'ui', 'desktop', 'work.html'), 'utf8');
const INSTRUMENT = fs.readFileSync(path.join(REPO, 'scripts', 'fault-injection-walkthrough.mjs'), 'utf8');

// The words the instrument accepts as a named failure. Read from the shipped
// script, so this contract can never invent a vocabulary the measurement would
// not recognise.
const FAILURE_WORDS = (() => {
  const start = INSTRUMENT.indexOf('const FAILURE_WORDS = [');
  const end = start === -1 ? -1 : INSTRUMENT.indexOf('];', start);
  if (start === -1 || end === -1) return [];
  return new Function(INSTRUMENT.slice(start, end + 2) + ' return FAILURE_WORDS;')();
})();

// The ids the shipped markup actually declares. A renderer that writes to an id
// the page does not have is not writing anything a reader can see.
const IDS = new Set([...HTML.matchAll(/id="([^"]+)"/g)].map((hit) => hit[1]));

function stripTags(html) { return String(html || '').replace(/<[^>]*>/g, ' '); }

function makeNode(id) {
  const node = {
    id: id,
    textContent: '',
    innerHTML: '',
    className: '',
    hidden: false,
    attributes: {},
    style: { setProperty: () => {}, removeProperty: () => {} },
    setAttribute: (name, value) => { node.attributes[name] = String(value); },
    getAttribute: (name) => (name in node.attributes ? node.attributes[name] : null),
    getClientRects: () => ({ length: 1 }),
    addEventListener: () => {},
    querySelector: () => null,
    closest: () => null,
  };
  return node;
}

function prefixOf(source, marker) {
  const at = source.indexOf(marker);
  return at === -1 ? source : source.slice(0, at);
}

// A helper the product adds later must not make this file throw: a name that
// does not exist is exported as undefined and the behavioural assertion fails
// with a readable message instead.
function exportTail(names) {
  return [
    'const __names = ' + JSON.stringify(names) + ';',
    'const __out = {};',
    'for (const __n of __names) { try { __out[__n] = eval(__n); } catch (error) { __out[__n] = undefined; } }',
    'return __out;',
  ].join(' ');
}

const CENTRE_EXPORTS = [
  'state', 'httpStatus', 'askedPath', 'routeName', 'unreadableRoute', 'routeFault', 'explain', 'goalRoute',
  'activityNow', 'renderMissionRail', 'renderObjective', 'renderGates', 'renderCurrent', 'renderTimeline',
  'renderActivity', 'renderStatus', 'renderEnginePulse', 'renderEngineChip', 'renderModelIdentity',
  'renderLiveMetrics', 'renderApproval', 'renderAuthority', 'renderMemory', 'renderMetricStrip',
  'renderResourceEngine', 'renderResourceRoster', 'renderResourceClaw', 'renderResourceHost',
  'renderResourceStorage', 'renderResourceMemory', 'renderResourceProcesses', 'renderResourceEgress',
  'renderResourceEventLog', 'renderTicker', 'renderFieldUnit',
];

const CENTRE_PREFIX = prefixOf(CENTRE, 'async function refresh() {');

function freshCentre() {
  const nodes = new Map();
  const document = {
    getElementById: (id) => {
      if (!IDS.has(id)) return null;
      if (!nodes.has(id)) nodes.set(id, makeNode(id));
      return nodes.get(id);
    },
  };
  const window = { getComputedStyle: () => ({ display: 'block', visibility: 'visible' }) };
  const performance = { now: () => 0 };
  const factory = new Function('document', 'window', 'performance', CENTRE_PREFIX + ' ' + exportTail(CENTRE_EXPORTS));
  return { mod: factory(document, window, performance), nodes: nodes };
}

// The text of the ids inside one element of the shipped markup - the same text
// the instrument reads as that panel's region.
function elementSlice(id) {
  const open = new RegExp('<([a-zA-Z]+)[^>]*id="' + id + '"[^>]*>');
  const match = open.exec(HTML);
  if (!match) return '';
  const tag = match[1];
  const scan = new RegExp('<(/?)' + tag + '(?=[ >])[^>]*>', 'g');
  scan.lastIndex = match.index + match[0].length;
  let depth = 1;
  let end = HTML.length;
  let step = null;
  while ((step = scan.exec(HTML))) {
    depth += step[1] === '/' ? -1 : 1;
    if (depth === 0) { end = step.index + step[0].length; break; }
  }
  return HTML.slice(match.index, end);
}

function idsInside(slice) {
  const out = [];
  for (const hit of slice.matchAll(/id="([^"]+)"/g)) if (out.indexOf(hit[1]) === -1) out.push(hit[1]);
  return out;
}

function panelIds(panel) { return idsInside(elementSlice(panel)); }

function panelText(nodes, ids) {
  return ids.map((id) => {
    const node = nodes.get(id);
    if (!node) return '';
    return String(node.textContent || '') + ' ' + stripTags(node.innerHTML || '');
  }).join(' ');
}

function nodeText(nodes, id) {
  const node = nodes.get(id);
  if (!node) return '';
  return String(node.textContent || '') + ' ' + stripTags(node.innerHTML || '');
}

// A route name must appear as itself, never as the prefix of a longer route.
function namesRoute(text, route) {
  const at = text.indexOf(route);
  if (at < 0) return false;
  const next = text.charAt(at + route.length);
  return !next || !/[A-Za-z0-9/_-]/.test(next);
}

// The selected goal is read from its own path, so the panel must name that
// path - a template like /api/goals/:id is not the route that was asked for.
function namesGoalRoute(text) {
  return /\/api\/goals\/[A-Za-z0-9_-]+/.test(text);
}

function failureWord(text) {
  const upper = String(text || '').toUpperCase();
  return FAILURE_WORDS.find((word) => upper.indexOf(word) !== -1) || null;
}

// Every route this surface reads, and what a dead route leaves behind. The
// goals list keeps its last known rows when its route dies, exactly as refresh()
// leaves them, so the panel is judged on the reading it still holds.
const DEAD = {
  '/api/goals': { key: '/api/goals', status: 0 },
  '/api/plan/current': { key: '/api/plan/current', status: 0, state: { plan: null } },
  '/api/goals/:id': { key: '/api/goals/:id', status: 0, state: { goal: null }, goal: true },
  '/api/engine': { key: '/api/engine', status: 0, state: { engine: null } },
  '/api/models': { key: '/api/models', status: 0, state: { models: null } },
  '/api/pending': { key: '/api/pending', status: 0, state: { pending: null } },
  '/api/memory': { key: '/api/memory', status: 0, state: { memory: null } },
  '/api/delegation': { key: '/api/delegation', status: 0, state: { delegation: null } },
  '/api/delegation/continuity': { key: '/api/delegation/continuity', status: 0, state: { continuity: null } },
  '/api/workshop/telemetry': { key: '/api/workshop/telemetry', status: 0, state: { telemetry: null } },
  '/api/workshop/processes': { key: '/api/workshop/processes', status: 0, state: { processes: null } },
  '/api/workshop/project-status': { key: '/api/workshop/project-status', status: 0, state: { projectStatus: null } },
  '/api/turn': { key: '/api/turn', status: 0, state: { turn: null, turnRead: false } },
  '/api/events': { stream: true },
};

// THE SPECIFICATION. Each panel names the routes it reads for its content and
// the states it must never render for a route that did not answer.
const PANELS = [
  { panel: 'cc-status', renderers: ['renderStatus'], reads: ['/api/turn', '/api/engine', '/api/pending'], forbidden: [] },
  { panel: 'cc-mission-rail', renderers: ['renderMissionRail'], reads: ['/api/goals'], forbidden: [] },
  { panel: 'cc-activity-sect', renderers: ['renderActivity'], reads: ['/api/events'], forbidden: [['/api/events', 'cc-say-activity', 'Nothing has happened yet.']] },
  { panel: 'cc-current-sect', renderers: ['renderCurrent'], reads: ['/api/goals/:id', '/api/plan/current'], forbidden: [['/api/goals/:id', 'cc-current-step', 'NO GOAL']] },
  { panel: 'cc-authority', renderers: ['renderAuthority'], reads: ['/api/pending'], forbidden: [['/api/pending', 'cc-authority-count', 'CLEAR']] },
  { panel: 'cc-objective', renderers: ['renderObjective'], reads: ['/api/plan/current', '/api/goals/:id'], forbidden: [['/api/plan/current', 'cc-objective-text', 'NO OBJECTIVE RECORDED']] },
  { panel: 'cc-gates', renderers: ['renderGates'], reads: ['/api/plan/current', '/api/goals/:id'], forbidden: [['/api/plan/current', 'cc-gates', 'NO STEP NAMED']] },
  { panel: 'cc-timeline', renderers: ['renderTimeline'], reads: ['/api/events'], forbidden: [['/api/events', 'cc-say-timeline', 'Nothing has happened yet.']] },
  { panel: 'cc-engine-pulse', renderers: ['renderEnginePulse'], reads: ['/api/engine'], forbidden: [] },
  { panel: 'cc-model-identity', renderers: ['renderModelIdentity'], reads: ['/api/models', '/api/engine'], forbidden: [['/api/models', 'cc-model-rows', 'none reported']] },
  { panel: 'cc-live-metrics', renderers: ['renderLiveMetrics'], reads: ['/api/workshop/telemetry'], forbidden: [] },
  { panel: 'cc-approval', renderers: ['renderApproval'], reads: ['/api/pending'], forbidden: [['/api/pending', 'cc-approval-state', 'NONE OPEN']] },
  { panel: 'cc-memory', renderers: ['renderMemory'], reads: ['/api/memory'], forbidden: [['/api/memory', 'cc-memory-state', 'EMPTY'], ['/api/memory', 'cc-memory-count', '0'], ['/api/memory', 'cc-memory-grid', 'NO RECORDS']] },
  { panel: 'cc-metrics-strip', renderers: ['renderMetricStrip'], reads: ['/api/workshop/telemetry', '/api/delegation'], forbidden: [['/api/workshop/telemetry', 'cc-s-cpu-s', 'NO SIGNAL'], ['/api/delegation', 'cc-s-delegation-s', 'ROUTE NOT READ']] },
  { panel: 'rc-engine', renderers: ['renderResourceEngine'], reads: ['/api/engine'], forbidden: [['/api/engine', 'rc-engine-unavail', 'HTTP 200']] },
  { panel: 'rc-roster', renderers: ['renderResourceRoster'], reads: ['/api/models'], forbidden: [['/api/models', 'rc-roster-lead', '0'], ['/api/models', 'rc-roster-tag', 'EMPTY']] },
  { panel: 'rc-claw', renderers: ['renderResourceClaw'], reads: ['/api/delegation'], forbidden: [['/api/delegation', 'rc-claw-lead', 'AVAILABLE']] },
  { panel: 'rc-host', renderers: ['renderResourceHost'], reads: ['/api/workshop/telemetry'], forbidden: [['/api/workshop/telemetry', 'rc-host-lead', 'SAMPLED'], ['/api/workshop/telemetry', 'rc-host-gauges', 'MORE SIGNALS IN THE SAMPLE']] },
  { panel: 'rc-storage', renderers: ['renderResourceStorage'], reads: ['/api/workshop/project-status'], forbidden: [['/api/workshop/project-status', 'rc-storage-list', 'No commissioned project is recorded.']] },
  { panel: 'rc-memory', renderers: ['renderResourceMemory'], reads: ['/api/memory'], forbidden: [['/api/memory', 'rc-memory-lead', '0']] },
  { panel: 'rc-processes', renderers: ['renderResourceProcesses'], reads: ['/api/workshop/processes'], forbidden: [['/api/workshop/processes', 'rc-processes-list', 'answered with no process rows']] },
  { panel: 'rc-egress', renderers: ['renderResourceEgress'], reads: ['/api/delegation/continuity'], forbidden: [] },
  { panel: 'rc-eventlog', renderers: ['renderResourceEventLog'], reads: ['/api/events'], forbidden: [['/api/events', 'rc-eventlog-list', 'NO EVENTS OBSERVED']] },
  { panel: 'cc-ticker', renderers: ['renderTicker'], reads: ['/api/engine', '/api/goals/:id', '/api/events'], forbidden: [['/api/engine', 'cc-tick-model', 'NO MODEL'], ['/api/goals/:id', 'cc-tick-goal', 'NO GOAL'], ['/api/events', 'cc-tick-stream', 'NO EVENTS OBSERVED']] },
];

function healthyCentre() {
  const run = freshCentre();
  const s = run.mod.state;
  const h = run.mod.httpStatus;
  s.goals = [{ id: 'goal-1', title: 'Ship the platform', workspace: 'E:/pc-manager', status: 'open', updated_at: '2026-12-05T00:00:00.000Z' }];
  s.selectedGoalId = 'goal-1';
  s.goal = { id: 'goal-1', objective: 'Ship the platform', workspace: 'E:/pc-manager', status: 'open', created_at: '2026-12-05T00:00:00.000Z', attempts: [], stops: 0 };
  s.plan = { id: 'plan-1', version: 2, objective: 'Ship the platform', status: 'approved', steps: [{ id: 'VERIFY', objective: 'verify' }], acceptance: ['a'], created_at: '2026-12-05T00:00:00.000Z' };
  s.planSource = '/api/plan/current';
  s.engine = { ok: true, reachable: true, ready: true, certified: true, provider: 'covert', build_id_observed: 'b1', system: { engine: { model: 'model.gguf', ctx_len: 4096, arch_family: 'llama', session_phase: 'READY' }, config: {} } };
  s.models = { tiers: [{ id: 't1', label: 'model.gguf', present: true, ready: true, arch: 'llama', quant: 'Q4', verification: 'VERIFIED' }] };
  s.telemetry = { sampled_at: '2026-12-05T00:00:00.000Z', signals: {
    cpu_load_pct: { state: 'VALUE', value: 12, unit: '%', source: 'os' },
    ram_used_pct: { state: 'VALUE', value: 40, unit: '%', source: 'os' },
    disk_used_pct: { state: 'VALUE', value: 60, unit: '%', source: 'os' },
    network_bytes_per_sec: { state: 'VALUE', value: 100, unit: 'B/s', source: 'os' },
    gpu: { state: 'VALUE', value: { utilization_pct: 5, temperature_c: 40 }, source: 'nvidia-smi' },
    ram_total_gb: { state: 'VALUE', value: 16, unit: 'GB' },
    ram_free_gb: { state: 'VALUE', value: 8, unit: 'GB' },
    disk_free_gb: { state: 'VALUE', value: 100, unit: 'GB' },
  } };
  s.pending = { pending: [], count: 0 };
  s.memory = { records: [{ id: 'm1', namespace: 'note' }], count: 1 };
  s.delegation = { availability: 'AVAILABLE', count: 0, active_sessions: 0, counts: {}, adapter: { routes: ['a'] }, local_helpers: [] };
  s.continuity = { ok: true, status: 'READ', tasks: [], invalidCount: 0 };
  s.projectStatus = { ok: true, projectCount: 1, displayedCount: 1, truncated: false, missingCount: 0, source: 'disk', projects: [{ name: 'pc-manager', branch: 'main', dirtyCount: 0 }] };
  s.processes = { state: 'VALUE', value: [{ pid: 1, name: 'node', cpu_pct: 1, working_set_mb: 10 }] };
  s.processSampleAt = '2026-12-05T00:00:00.000Z';
  s.recordedEvents = [];
  s.liveEvents = [];
  s.sessionFault = false;
  s.turn = null;
  s.turnRead = true;
  s.lastTool = null;
  s.lastRate = null;
  s.streamLost = false;
  for (const route of Object.keys(DEAD)) if (DEAD[route].key) h[DEAD[route].key] = 200;
  if (run.mod.askedPath) run.mod.askedPath['/api/goals/:id'] = '/api/goals/goal-1';
  return run;
}

function deadCentre(route) {
  const run = healthyCentre();
  const dead = DEAD[route];
  assert.ok(dead, 'the contract must know what a dead ' + route + ' leaves behind');
  if (dead.stream) {
    run.mod.state.streamLost = true;
    return run;
  }
  run.mod.httpStatus[dead.key] = dead.status;
  for (const field of Object.keys(dead.state || {})) run.mod.state[field] = dead.state[field];
  return run;
}

function runRenderers(run, names) {
  for (const name of names) {
    const fn = run.mod[name];
    assert.equal(typeof fn, 'function', 'the module must expose ' + name);
    fn();
  }
}

function routeName(route) { return DEAD[route] && DEAD[route].goal ? null : route; }

test('the words this contract accepts are the words the instrument accepts', () => {
  assert.ok(FAILURE_WORDS.length > 10, 'the failure vocabulary must be read from the shipped instrument, not restated here');
  assert.ok(FAILURE_WORDS.indexOf('UNREACHABLE') !== -1, 'the instrument vocabulary must carry UNREACHABLE');
});

test('every panel that reads a route names that route and the fault when it cannot be read', () => {
  const failures = [];
  for (const entry of PANELS) {
    const ids = panelIds(entry.panel);
    assert.ok(ids.length > 0, 'the shipped markup must contain panel ' + entry.panel);
    for (const route of entry.reads) {
      const run = deadCentre(route);
      let threw = null;
      try { runRenderers(run, entry.renderers); } catch (error) { threw = String(error && error.message ? error.message : error); }
      if (threw) { failures.push(entry.panel + ' + ' + route + ': the panel threw instead of rendering: ' + threw); continue; }
      const text = panelText(run.nodes, ids);
      const named = routeName(route) ? namesRoute(text, routeName(route)) : namesGoalRoute(text);
      if (!named) failures.push(entry.panel + ' + ' + route + ': the panel does not name the route it could not read - rendered: ' + text.slice(0, 300));
      if (!failureWord(text)) failures.push(entry.panel + ' + ' + route + ': the panel carries no failure word the instrument recognises - rendered: ' + text.slice(0, 300));
      for (const rule of entry.forbidden) {
        if (rule[0] !== route) continue;
        const value = nodeText(run.nodes, rule[1]);
        if (value.indexOf(rule[2]) !== -1) failures.push(entry.panel + ' + ' + route + ': ' + rule[1] + ' reads "' + rule[2] + '" for a route that did not answer - rendered: ' + value.slice(0, 200));
      }
    }
  }
  assert.deepEqual(failures, [], 'every panel must name the route it could not read and stop inventing a state for it');
});

test('a healthy render names no fault and renders the readings it read', () => {
  for (const entry of PANELS) {
    const run = healthyCentre();
    runRenderers(run, entry.renderers);
    const text = panelText(run.nodes, panelIds(entry.panel));
    assert.equal(text.indexOf('the daemon did not answer'), -1, entry.panel + ' must not claim a dead daemon when every route answered - rendered: ' + text.slice(0, 300));
  }
});

test('a healthy render still shows what it read', () => {
  const run = healthyCentre();
  runRenderers(run, ['renderMemory', 'renderResourceRoster', 'renderResourceMemory', 'renderTicker']);
  assert.match(nodeText(run.nodes, 'cc-memory-state'), /1 RECORDS/, 'a readable memory route must render its count');
  assert.match(nodeText(run.nodes, 'rc-roster-lead'), /1/, 'a readable roster must render its tier count');
  assert.match(nodeText(run.nodes, 'rc-memory-lead'), /1/, 'a readable memory route must render its count in RESOURCES too');
  assert.match(nodeText(run.nodes, 'cc-tick-model'), /model.gguf/, 'a readable engine must name the loaded model');
});

test('GUARD the field-unit home names the route it could not read', () => {
  const dead = healthyCentre();
  dead.mod.renderFieldUnit(null);
  const text = panelText(dead.nodes, panelIds('home-out'));
  assert.ok(namesRoute(text, '/api/status'), 'the home must name /api/status when it cannot be read - rendered: ' + text);
  assert.ok(failureWord(text), 'the home must carry a failure word - rendered: ' + text);
  const alive = healthyCentre();
  alive.mod.renderFieldUnit({ home: 'L:/CipherScratch' });
  assert.match(panelText(alive.nodes, panelIds('home-out')), /L:\/CipherScratch/, 'a readable status route must show the home it reported');
});

test('every panel that reads a route declares that route in the markup', () => {
  const declared = new Set();
  for (const hit of HTML.matchAll(/data-route="([^"]*)"/g)) {
    for (const part of hit[1].split('+')) declared.add(part.trim());
  }
  const missing = [];
  for (const route of ['/api/capabilities', '/api/workstation/toolbus', '/api/thinking', '/api/covert/status', '/api/status', '/api/engine', '/api/models', '/api/events', '/api/memory', '/api/pending', '/api/goals', '/api/plan/current', '/api/delegation', '/api/delegation/continuity', '/api/workshop/telemetry', '/api/workshop/processes', '/api/workshop/project-status', '/api/turn']) {
    const bound = [...declared].some((value) => value === route || value.indexOf(route) !== -1);
    if (!bound) missing.push(route);
  }
  assert.deepEqual(missing, [], 'a panel that reads a route must declare it, so the measurement can bind the panel to its source');
});

// ---- the retained RECORD stack (work.js) ----------------------------------

const WORK_STUBS = [
  'const __chipCalls = [];',
  'class CapabilityChip { constructor(host) { this.host = host; } setCapabilities(value) { __chipCalls.push(["setCapabilities", value]); } setModel(a, b, c) { __chipCalls.push(["setModel", a, b, c]); } setToolBus(value) { __chipCalls.push(["setToolBus", value]); } lightTool(name) { __chipCalls.push(["lightTool", name]); } restSpokes() { __chipCalls.push(["restSpokes"]); } }',
  'const renderPlanCard = () => "";',
  'const renderTimeline = () => "";',
  'const renderCovertPanel = () => "";',
  'const covertBadge = () => ({ text: "WAIT", className: "na" });',
].join(' ');

const WORK_EXPORTS = ['feedChip', 'probeStatus', 'probeEngine', 'probeModels', 'probeThinking', 'probeCovert', 'fillSummary', '__chipCalls'];

function freshWork(dead) {
  const nodes = new Map();
  const document = {
    getElementById: (id) => {
      if (!IDS.has(id)) return null;
      if (!nodes.has(id)) nodes.set(id, makeNode(id));
      return nodes.get(id);
    },
  };
  const fetch = async (target) => {
    const route = String(target).split('?')[0];
    if (dead.indexOf(route) !== -1) throw new Error('UNREACHABLE');
    return { ok: true, status: 200, text: async () => '{}', json: async () => ({ status: 'ok', tools: [] }) };
  };
  const performance = { now: () => 0 };
  const source = prefixOf(WORK, "if (document.readyState === 'loading')").replace(/^import .*$/gm, '');
  const factory = new Function('document', 'fetch', 'performance', WORK_STUBS + ' ' + source + ' ' + exportTail(WORK_EXPORTS));
  return { mod: factory(document, fetch, performance), nodes: nodes };
}

test('the capability chip names the routes it could not read and never invents a timeout', async () => {
  const run = freshWork(['/api/capabilities', '/api/workstation/toolbus']);
  await run.mod.feedChip();
  const text = panelText(run.nodes, ['chip-m', 'chip-host']);
  assert.ok(namesRoute(text, '/api/capabilities'), 'the chip section must name /api/capabilities when it cannot be read - rendered: ' + text);
  assert.ok(namesRoute(text, '/api/workstation/toolbus'), 'the chip section must name /api/workstation/toolbus when it cannot be read - rendered: ' + text);
  assert.ok(failureWord(text), 'the chip section must carry a failure word - rendered: ' + text);
  const toolbus = run.mod.__chipCalls.filter((call) => call[0] === 'setToolBus').pop();
  assert.ok(toolbus, 'the chip must be told what the tool bus reported');
  assert.notEqual(toolbus[1].status, 'timeout', 'a route that could not be read is not a timeout');
});

test('GUARD a healthy chip reports the tool bus it read', async () => {
  const run = freshWork([]);
  await run.mod.feedChip();
  const text = panelText(run.nodes, ['chip-m', 'chip-host']);
  assert.equal(text.indexOf('the daemon did not answer'), -1, 'a healthy chip must not claim a dead daemon - rendered: ' + text);
  const toolbus = run.mod.__chipCalls.filter((call) => call[0] === 'setToolBus').pop();
  assert.ok(toolbus && toolbus[1].status === 'ok', 'a readable tool bus must be reported as ok');
});

test('the RECORD probes name the route they could not read', async () => {
  const cases = [
    { route: '/api/status', render: 'probeStatus', ids: ['sys-m', 'sys-rows'] },
    { route: '/api/engine', render: 'probeEngine', ids: ['eng-m', 'eng-rows'] },
    { route: '/api/models', render: 'probeModels', ids: ['ros-m', 'ros-rows'] },
    { route: '/api/thinking', render: 'probeThinking', ids: ['thk-m', 'thk-rows'] },
    { route: '/api/covert/status', render: 'probeCovert', ids: ['covert-rows', 'covert-badge'] },
  ];
  const failures = [];
  for (const entry of cases) {
    const run = freshWork([entry.route]);
    await run.mod[entry.render]();
    const text = panelText(run.nodes, entry.ids);
    if (!namesRoute(text, entry.route)) failures.push(entry.render + ': does not name ' + entry.route + ' - rendered: ' + text.slice(0, 300));
    if (!failureWord(text)) failures.push(entry.render + ': carries no failure word - rendered: ' + text.slice(0, 300));
  }
  assert.deepEqual(failures, [], 'every RECORD probe must name the route it could not read');
});