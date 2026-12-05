// THE FAULT-INJECTION INSTRUMENT CONTRACT.
//
// The instrument decides whether a surface degrades honestly, so its own rules
// are held by tests that evaluate the REAL shipped script - no copy and no
// re-implementation. v5 produced three readings that were the instrument's own,
// and each is pinned here:
//
//   1. The view capture window opened AFTER the control was pressed. Every
//      route a view asks for itself is issued while the click is dispatched, so
//      twenty opened deck views were recorded as having no data source of their
//      own.
//   2. Attribution looked only at the FIRST difference between the clean and
//      the broken render. On a surface that redraws live numbers that first
//      difference is churn, so one route was passed in one state and called a
//      defect of the product in another.
//   3. A panel hidden in the view under test was read anyway, because innerText
//      still returns the text of a node that is not rendered, and a panel whose
//      text cannot change was called a panel that stayed silent.
//
// The guards at the end are the rules that must NOT move: a bound region that
// changes and gains a failure word is established, a panel the view displays
// that shows the same text is still a defect, a broken render that names a dead
// route the clean one did not is established, and a failure word added far from
// the dead route establishes nothing.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../', import.meta.url));
const SCRIPT = path.join(REPO, 'scripts', 'fault-injection-walkthrough.mjs');
const SOURCE = fs.readFileSync(SCRIPT, 'utf8');
const LINES = SOURCE.split(/\r?\n/);

function extractFunction(name) {
  const start = LINES.findIndex((line) => line.startsWith('function ' + name + '(') || line.startsWith('async function ' + name + '('));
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
  return LINES.find((line) => line.startsWith('const ' + name + ' = ')) || '';
}

function extractConstBlock(name) {
  const match = SOURCE.match(new RegExp('const ' + name + ' = \\[[\\s\\S]*?\\];'));
  return match ? match[0] : '';
}

function buildAttribution() {
  const body = [
    extractConstBlock('FAILURE_WORDS'),
    extractConstBlock('WEAK_WORDS'),
    extractConstLine('cap'),
    extractFunction('normalise'),
    extractFunction('deltaWindow'),
    extractFunction('wordsAdded'),
    extractFunction('failureWordsBeside'),
    extractFunction('failureNearRoute'),
    extractFunction('scopeTextOf'),
    extractFunction('attribute'),
    'return attribute;',
  ].join('\n\n');
  return new Function(body)();
}

function render(text, regions, hidden, scope) {
  const loaded = { text: text, regions: regions || {}, hidden_regions: hidden || [] };
  if (scope !== undefined) loaded.scope_text = scope;
  return loaded;
}

function buildViewPlan() {
  const start = LINES.findIndex((line) => line.startsWith('const VIEW_PLAN = {'));
  if (start < 0) return null;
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
  return new Function(taken.join('\n').replace('const VIEW_PLAN = ', 'return '))();
}

function makeNode(route, text, options) {
  const opts = options || {};
  return {
    hidden: opts.hidden === true,
    parentElement: opts.parent || null,
    getAttribute: (name) => (name === 'data-route' ? route : null),
    innerText: text,
    getClientRects: () => ({ length: opts.rects === undefined ? 1 : opts.rects }),
    __style: Object.assign({ display: 'block', visibility: 'visible' }, opts.style || {}),
  };
}

// THE PAGE CANNOT RECEIVE A FUNCTION. Playwright refuses to serialise a
// function argument - measured against the installed playwright-core on
// 2026-12-05: "Attempting to serialize unexpected value: function
// regionVisible(node) { return Boolean(node); }". The fake page below
// refuses one exactly as the real page does, so a reader that depends on a
// function argument fails here instead of failing silently inside the
// instrument's own catch.
function runReadRegions(nodes) {
  const source = extractFunction('readRegions');
  if (!source) return null;
  const document = { querySelectorAll: () => nodes };
  const window = { getComputedStyle: (node) => node.__style };
  const page = {
    evaluate: async (fn, arg) => {
      if (typeof arg === 'function') throw new Error('Attempting to serialize unexpected value: function');
      return fn(arg);
    },
  };
  const factory = new Function('page', 'document', 'window', source + '\nreturn readRegions;');
  return factory(page, document, window)();
}

test('attribution reads every added failure word, not only the first difference', () => {
  const attribute = buildAttribution();
  const live = 'LIVE METRICS SAMPLED CPU LOAD 33 % RAM USED 63 % DISK USED 93 % NETWORK 2178144 B/s GPU 4 % / 57 C ';
  const cleanText = 'HEADER 01 RUN 02 RESOURCES 03 RECORD ' + live.repeat(8) + ' 07 EVENT STREAM /api/events STATUS open - 1 event received - last: hello LIVE';
  const brokenText = 'HEADER 01 RUN 02 RESOURCES 03 RECORD ' + live.replace('CPU LOAD 33 %', 'CPU LOAD 32 %').repeat(8) + ' 07 EVENT STREAM /api/events STATUS stream closed by the daemon; the browser retries on its own LOST';
  const result = attribute('/api/events', render(cleanText), render(brokenText));
  assert.equal(result.established, true, 'a failure word added beside the dead route must establish attribution even when the first difference is churn: ' + result.reason);
  assert.ok(result.failure_near_route, 'the evidence behind rule 3 must be recorded so a reader can disagree with it');
  assert.equal(result.failure_near_route.word, 'LOST');
});

test('a failure word added far from the dead route establishes nothing', () => {
  const attribute = buildAttribution();
  const pad = 'NOTHING HAS HAPPENED YET SO THIS PANEL HAS NO EDGE ';
  const cleanText = 'THINKING AND EXECUTION 0 EVENTS ALL TOOL GATE SOURCE /api/thinking ' + pad.repeat(12) + 'END OF PAGE';
  const brokenText = cleanText.replace('END OF PAGE', 'END OF PAGE UNAVAILABLE');
  const result = attribute('/api/thinking', render(cleanText), render(brokenText));
  assert.equal(result.established, false, 'a failure word with no dead route beside it must not be attributed: ' + result.reason);
});

test('a panel hidden in the view under test is recorded, not judged', () => {
  const attribute = buildAttribution();
  const clean = render('PAGE', {}, ['/api/events']);
  const broken = render('PAGE', {}, ['/api/events']);
  const result = attribute('/api/events', clean, broken);
  assert.equal(result.verdict_hint, 'REVIEW', 'a panel the view hides cannot be a same-text defect: ' + result.reason);
  assert.match(result.reason, /not displayed in this view/);
});

test('readRegions records only the panels the view actually displays', async () => {
  const visible = makeNode('/api/events', 'EVENT LOG IDLE NO EVENTS OBSERVED', {});
  const hidden = makeNode('/api/goals', 'MISSION NO GOAL RECORDED', { hidden: true });
  const result = await runReadRegions([visible, hidden]);
  const regions = result && result.regions ? result.regions : result;
  assert.deepEqual(Object.keys(regions).sort(), ['/api/events'], 'a panel hidden in this view must not be read as a region of the view');
  assert.deepEqual(result && result.hidden ? result.hidden : [], ['/api/goals'], 'the instrument must record which bound panels the view hides');
});

test('the view capture window opens before the control is pressed', () => {
  const source = extractFunction('load');
  assert.ok(source.length > 0, 'the instrument must expose load(surfacePath, view)');
  const windowAt = source.indexOf('collectingView = true');
  const pressAt = source.indexOf('activateView(view)');
  assert.ok(windowAt > -1, 'load must open the view capture window');
  assert.ok(pressAt > -1, 'load must press the view control through activateView');
  assert.ok(windowAt < pressAt, 'the capture window must open BEFORE the control is pressed: every route a view asks for itself is issued while the click is dispatched');
});

test('load records the routes seen before the click and waits for the boot phase', () => {
  const source = extractFunction('load');
  assert.match(source, /pre_paths/, 'the routes requested before the view was opened must be recorded, so the split can be read');
  assert.match(source, /settleBoot/, 'the boot phase must be allowed to stop asking before the control is pressed');
  assert.match(SOURCE, /const BOOT_CAP_MS = \d+/, 'the boot settle must be bounded');
});

test('a view that asks for nothing of its own is probed against the routes its render was built from', () => {
  const source = extractFunction('selectViewSources');
  assert.ok(source.length > 0, 'the instrument must expose selectViewSources(loaded) so a view that renders boot data is still measured');
  const select = new Function(source + '\nreturn selectViewSources;')();
  assert.deepEqual(select({ view_paths: ['/api/a'], all_paths: ['/api/a', '/api/b'] }), { sources: ['/api/a'], basis: 'own' });
  assert.deepEqual(select({ view_paths: [], all_paths: ['/api/a', '/api/b'] }), { sources: ['/api/a', '/api/b'], basis: 'boot' });
  assert.deepEqual(select({ view_paths: [], all_paths: [] }), { sources: [], basis: 'none' });
});

test('a route named only by another panel of the same document does not establish attribution', () => {
  const attribute = buildAttribution();
  // The section under test rendered nothing about /api/memory, but app.js's own
  // pane in the SAME document named it when its route died. The view is judged
  // on the container it renders into, not on the whole page.
  const clean = render('SECTION NAMESPACES No memories yet.', {}, [], 'SECTION NAMESPACES No memories yet.');
  const broken = render('SECTION NAMESPACES No memories yet. PANE /api/memory COULD NOT READ', {}, [], 'SECTION NAMESPACES No memories yet.');
  const result = attribute('/api/memory', clean, broken);
  assert.equal(result.established, false, 'a route named outside the view under test must not establish attribution: ' + result.reason);
});

test('the scoped text is recorded so a reader can disagree with the verdict', () => {
  const attribute = buildAttribution();
  const result = attribute('/api/memory', render('WHOLE A', {}, [], 'SCOPE CLEAN'), render('WHOLE B', {}, [], 'SCOPE BROKEN'));
  assert.equal(result.scope_applied, true, 'the instrument must record that it judged the view scope');
  assert.equal(result.scope_text_clean, 'SCOPE CLEAN');
  assert.equal(result.scope_text_broken, 'SCOPE BROKEN');
});

test('load captures the text of the container the view declares', () => {
  const source = extractFunction('load');
  assert.match(source, /scope_text/, 'load must record the text of the view scope beside the whole body');
  assert.match(SOURCE, /async function readScope\(/, 'the instrument must expose readScope(selector)');
});

test('every view the plan builds names the container it renders into', () => {
  const plan = buildViewPlan();
  assert.ok(plan, 'the instrument must expose VIEW_PLAN');
  for (const surfaceId of Object.keys(plan)) {
    const entry = plan[surfaceId];
    for (const view of entry.declared || []) {
      assert.ok(view.scope, surfaceId + ' view ' + view.id + ' must declare the container it renders into');
    }
    for (const source of entry.discovered || []) {
      assert.ok(source.scope, surfaceId + ' discovered view ' + source.prefix + ' must declare the container it renders into');
    }
  }
});

test('GUARD a route named inside the view scope is still established', () => {
  const attribute = buildAttribution();
  const clean = render('SECTION NAMESPACES No memories yet.', {}, [], 'SECTION NAMESPACES No memories yet.');
  const broken = render('SECTION NAMESPACES No memories yet. PANE /api/memory COULD NOT READ', {}, [], 'SECTION NAMESPACES No memories yet. PANE /api/memory COULD NOT READ');
  const result = attribute('/api/memory', clean, broken);
  assert.equal(result.established, true, result.reason);
});

test('GUARD a view that declares no scope is still judged on the whole body', () => {
  const attribute = buildAttribution();
  const result = attribute('/api/thinking', render('PANEL READS FINE'), render('PANEL READS FINE SOURCE /api/thinking UNREACHABLE'));
  assert.equal(result.established, true, result.reason);
});

test('GUARD a bound region that changes and gains a failure word is still established', () => {
  const attribute = buildAttribution();
  const clean = render('PAGE', { '/api/goals': 'MISSION NO GOAL RECORDED' });
  const broken = render('PAGE', { '/api/goals': 'MISSION THE GOAL LEDGER COULD NOT BE READ UNREACHABLE' });
  const result = attribute('/api/goals', clean, broken);
  assert.equal(result.established, true, result.reason);
});

test('GUARD a panel the view displays that shows the same text is still a defect', () => {
  const attribute = buildAttribution();
  const clean = render('PAGE', { '/api/goals': 'MISSION NO GOAL RECORDED' });
  const broken = render('PAGE', { '/api/goals': 'MISSION NO GOAL RECORDED' });
  const result = attribute('/api/goals', clean, broken);
  assert.equal(result.verdict_hint, 'DEFECT', result.reason);
});

test('a bare route tail that is an ordinary word of the interface does not establish attribution', () => {
  const attribute = buildAttribution();
  // Measured on the live v7 run: HOME names no route at all, yet five of its
  // nine routes were called established because the TAIL of the route is an
  // ordinary word of the interface - 'status' inside 'Cipher status unavailable',
  // 'telemetry' inside the source stamp, 'registry' inside 'Tool registry', and
  // 'initiative' and 'continuity' inside the daily-operations panel text. A
  // render that never names the route must not be attributed to it.
  const cases = [
    ['/api/status', 'IS CIPHER OKAY? Uptime 2 min DAILY OPERATIONS Cipher Cipher - 125 seconds uptime', 'IS CIPHER OKAY? Uptime - DAILY OPERATIONS Cipher Cipher status unavailable'],
    ['/api/workshop/telemetry', 'RUNTIME Cipher Tool registry 177 / 190 ready Source: Cipher status and workstation telemetry', 'RUNTIME Cipher Tool registry 177 / 190 ready Source: Cipher status and workstation telemetry UNAVAILABLE'],
    ['/api/workshop/registry', 'RUNTIME Cipher Tool registry 177 / 190 ready', 'RUNTIME Cipher Tool registry UNAVAILABLE'],
    ['/api/initiative', 'PROJECT ATTENTION Initiative rules over commissioned project evidence', 'PROJECT ATTENTION Initiative rules over commissioned project evidence UNAVAILABLE'],
    ['/api/delegation/continuity', 'TASK STATE Delegation continuity snapshot', 'TASK STATE Delegation continuity UNAVAILABLE'],
  ];
  for (const entry of cases) {
    const route = entry[0];
    const cleanText = entry[1];
    const brokenText = entry[2];
    const result = attribute(route, render(cleanText, {}, [], cleanText), render(brokenText, {}, [], brokenText));
    assert.equal(result.established, false, 'the ordinary word inside ' + route + ' must not name the route: ' + result.reason);
  }
});

test('GUARD a full route path beside an added failure word is still established', () => {
  const attribute = buildAttribution();
  const clean = 'IS CIPHER OKAY? Uptime 2 min';
  const broken = 'IS CIPHER OKAY? Uptime - Could not read /api/status - the route did not answer.';
  const result = attribute('/api/status', render(clean, {}, [], clean), render(broken, {}, [], broken));
  assert.equal(result.established, true, result.reason);
});

test('a region reader that could not read says so instead of returning an empty page', async () => {
  const source = extractFunction('readRegions');
  assert.ok(source.length > 0, 'the instrument must expose readRegions()');
  const page = { evaluate: async () => { throw new Error('page closed'); } };
  const document = { querySelectorAll: () => [] };
  const window = { getComputedStyle: () => ({ display: 'block', visibility: 'visible' }) };
  const factory = new Function('page', 'document', 'window', source + '\nreturn readRegions;');
  const result = await factory(page, document, window)();
  assert.ok(result && typeof result.error === 'string' && result.error.length > 0,
    'a reader that could not read must record why, so a dead reader can never look like a page with no bound panels');
});

test('a failure word already present elsewhere in the scope does not mask a failure added beside the route', () => {
  const attribute = buildAttribution();
  // Measured on the live v7 run: in the RESOURCES view the clean render
  // already carries UNAVAILABLE and UNREACHABLE because the isolated daemon
  // has no engine, so the whole-scope set difference saw no failure word
  // added when /api/delegation died and the claw panel fell back to
  // UNAVAILABLE. The route changed the render and was still called silent.
  const engine = '01 ENGINE UNREACHABLE UNAVAILABLE ENGINE STATE UNREACHABLE THE ENGINE DID NOT ANSWER - THE CIPHER ROUTE RETURNED HTTP 200 (reachable:false, reason:NO_TOKEN) SOURCE /api/engine ';
  const pad = 'X'.repeat(320);
  const clawClean = ' 03 CIPHER CLAW AVAILABLE BROKER AVAILABILITY ok READ TASKS 0 ACTIVE SESSIONS 0 ROUTES 4 LOCAL HELPERS 5 SOURCE /api/delegation';
  const clawBroken = ' 03 CIPHER CLAW UNAVAILABLE BROKER AVAILABILITY dim UNAVAILABLE ROUTE unavailable SOURCE /api/delegation';
  const clean = engine + pad + clawClean;
  const broken = engine + pad + clawBroken;
  const result = attribute('/api/delegation', render(clean, {}, [], clean), render(broken, {}, [], broken));
  assert.equal(result.established, true, 'a failure beside the dead route must be attributed even when another panel already used that word: ' + result.reason);
});

test('a clean render that already names the route as failed cannot be attributed', () => {
  const attribute = buildAttribution();
  const text = '03 CIPHER CLAW UNAVAILABLE BROKER AVAILABILITY dim UNAVAILABLE ROUTE unavailable SOURCE /api/delegation';
  const result = attribute('/api/delegation', render(text, {}, [], text), render(text, {}, [], text));
  assert.equal(result.established, false, 'a route the clean render already reports as failed cannot discriminate: ' + result.reason);
  assert.match(result.reason, /cannot discriminate/, 'the record must say WHY the probe could not discriminate, not that nothing named the route');
});

test('a failure word already present in the bound region does not establish attribution on its own', () => {
  const attribute = buildAttribution();
  // v8 established attribution from ANY failure word present in the broken
  // region, even one the clean region already carried and even when nothing
  // ties it to the route. A panel that merely redraws a number beside an
  // unrelated UNAVAILABLE was passed.
  const pad = 'X'.repeat(400);
  const clean = { '/api/goals': '/api/goals MISSION ' + pad + ' UNAVAILABLE' };
  const broken = { '/api/goals': '/api/goals MISSION 3 ' + pad + ' UNAVAILABLE' };
  const result = attribute('/api/goals', render('PAGE', clean), render('PAGE', broken));
  assert.equal(result.established, false, 'a failure word the clean region already carried, with nothing beside the route, must not establish attribution: ' + result.reason);
});

test('GUARD a bound region that changes and gains a failure beside its own route is still established', () => {
  const attribute = buildAttribution();
  const clean = { '/api/goals': 'SOURCE /api/goals MISSION NO GOAL RECORDED' };
  const broken = { '/api/goals': 'SOURCE /api/goals MISSION THE GOAL LEDGER COULD NOT BE READ - /api/goals - UNREACHABLE - the daemon did not answer' };
  const result = attribute('/api/goals', render('PAGE', clean), render('PAGE', broken));
  assert.equal(result.established, true, result.reason);
});

test('a run whose region reader failed is reported as an instrument failure, never as a pass', () => {
  assert.match(SOURCE, /FAIL_INSTRUMENT_REGIONS/, 'the verdict must name a dead region reader instead of letting the run pass on the two rules that survived');
  assert.match(extractFunction('load'), /region_error|region_nodes/, 'load must carry what the region reader saw, so the run can tell a page with no bound panels from a reader that failed');
});

test('GUARD a broken render that names a dead route the clean one did not is still established', () => {
  const attribute = buildAttribution();
  const result = attribute('/api/thinking', render('PANEL READS FINE'), render('PANEL READS FINE SOURCE /api/thinking UNREACHABLE'));
  assert.equal(result.established, true, result.reason);
});
