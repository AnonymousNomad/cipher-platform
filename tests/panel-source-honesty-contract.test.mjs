// THE PANEL SOURCE-HONESTY CONTRACT.
//
// The fault-injection walkthrough (scripts/fault-injection-walkthrough.mjs, v4,
// run 2026-12-05) proved two defects on the shipped WORK surface. With
// /api/goals dead the mission rail still read NO GOAL RECORDED and
// SOURCE /api/goals - THE GOAL LEDGER IS EMPTY. With /api/plan/current dead the
// objective panel still read NO OBJECTIVE RECORDED and NO PLAN OF RECORD.
//
// A panel that could not read its own route was stating a fact about the
// ledger behind it. An unreadable ledger is not an empty ledger, and a plan
// route that did not answer is not a plan that does not exist.
//
// This contract evaluates the REAL shipped module - the file the daemon serves,
// not a copy and not a re-implementation - against a minimal DOM, so it cannot
// pass against a duplicate.
//
// RED-first: every case that names an unreadable source failed against commit
// bd4e835c3a1ef04a0571eef33f010328a65a306c before the fix existed, and the
// control case (every route answered) passed both before and after.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const FILE = new URL('../src/ui/desktop/command-centre.js', import.meta.url);
const SOURCE = fs.readFileSync(FILE, 'utf8');

// The words that name a failure. A panel that cannot read its source must
// carry one of them, and the instrument's own FAILURE_WORDS list is the
// reason: a render that gains no failure word is reported as a defect.
const FAILURE = /UNREACHABLE|REFUSED|MISSING|NOT AUTHORIZED|COULD NOT|DID NOT|UNREADABLE/i;

// The module boots on DOMContentLoaded. Loading it with readyState 'loading'
// and a no-op listener means start() never runs, so no timer and no fetch is
// created and the render functions can be driven directly.
function loadModule() {
  const nodes = new Map();
  const makeNode = (id) => ({
    id: id,
    textContent: '',
    innerHTML: '',
    className: '',
    attributes: {},
    style: { setProperty() {}, removeProperty() {} },
    setAttribute(name, value) { this.attributes[name] = String(value); },
    getAttribute(name) {
      return Object.prototype.hasOwnProperty.call(this.attributes, name) ? this.attributes[name] : null;
    },
    addEventListener() {},
    querySelector() { return null; },
    closest() { return null; },
  });
  const document = {
    readyState: 'loading',
    getElementById(id) {
      if (!nodes.has(id)) nodes.set(id, makeNode(id));
      return nodes.get(id);
    },
    addEventListener() {},
  };
  const factory = new Function(
    'document', 'performance', 'fetch', 'EventSource', 'setInterval',
    SOURCE + '\nreturn { state: state, httpStatus: httpStatus,'
      + ' renderMissionRail: renderMissionRail, renderObjective: renderObjective,'
      + ' renderGates: renderGates, renderCurrent: renderCurrent };'
  );
  const api = factory(
    document,
    { now: () => 0 },
    () => { throw new Error('this contract never fetches'); },
    undefined,
    () => 0
  );
  const text = (id) => {
    const node = nodes.get(id);
    return node ? String(node.textContent || '') : '';
  };
  const html = (id) => {
    const node = nodes.get(id);
    return node ? String(node.innerHTML || '') : '';
  };
  return { api: api, text: text, html: html };
}

// THE MISSION RAIL - the region that declares data-route="/api/goals".
function railText(loaded) {
  return loaded.html('cc-mission-list') + ' ' + loaded.text('cc-rail-foot');
}

// THE OBJECTIVE PANEL - the region that declares data-route="/api/plan/current".
function objectiveText(loaded) {
  return [
    loaded.text('cc-objective-text'),
    loaded.text('cc-plan-state'),
    loaded.text('cc-goal-id'),
    loaded.text('cc-workspace'),
    loaded.text('cc-plan-id'),
    loaded.text('cc-plan-source'),
    loaded.text('cc-objective-note'),
    loaded.text('cc-say-objective'),
  ].join(' ');
}

// THE CURRENT PANEL - the second region that declares data-route="/api/goals".
function currentText(loaded) {
  return [
    loaded.text('cc-current-step'),
    loaded.text('cc-current-count'),
    loaded.text('cc-current-stops'),
    loaded.text('cc-say-current'),
  ].join(' ');
}

const GOAL = {
  id: 'g1',
  title: 'A REAL GOAL',
  status: 'open',
  workspace: 'E:/pc-manager',
  updated_at: '2026-12-05T00:00:00.000Z',
};

test('the mission rail names an unreadable goal ledger instead of calling it empty', () => {
  const loaded = loadModule();
  loaded.api.httpStatus['/api/goals'] = 0;
  loaded.api.state.goals = [];
  loaded.api.renderMissionRail();
  const rendered = railText(loaded);
  assert.match(rendered, /\/api\/goals/, 'the rail must name the route it reads');
  assert.match(rendered, FAILURE, 'a goal ledger that could not be read must be named as unreadable');
  assert.equal(/LEDGER IS EMPTY/.test(rendered), false,
    'an unreadable ledger is not an empty ledger, so the rail must not claim it is empty');
});

test('a goal ledger that answered and holds nothing is still reported as empty', () => {
  const loaded = loadModule();
  loaded.api.httpStatus['/api/goals'] = 200;
  loaded.api.state.goals = [];
  loaded.api.renderMissionRail();
  assert.equal(loaded.html('cc-mission-list').includes('NO GOAL RECORDED'), true);
  assert.equal(loaded.text('cc-rail-foot'), 'SOURCE /api/goals - THE GOAL LEDGER IS EMPTY');
});

test('the mission rail does not present a last-known list as a fresh reading', () => {
  const loaded = loadModule();
  loaded.api.httpStatus['/api/goals'] = 0;
  loaded.api.state.goals = [GOAL];
  loaded.api.renderMissionRail();
  const foot = loaded.text('cc-rail-foot');
  assert.equal(foot.includes('1 RECORDED'), true, 'the list it did read is still reported');
  assert.match(foot, FAILURE, 'a list read before the route died must not be presented as a current reading');
});

test('the objective panel names an unreadable plan route instead of calling the plan absent', () => {
  const loaded = loadModule();
  loaded.api.httpStatus['/api/plan/current'] = 0;
  loaded.api.httpStatus['/api/goals'] = 0;
  loaded.api.state.plan = null;
  loaded.api.state.goal = null;
  loaded.api.renderObjective();
  const rendered = objectiveText(loaded);
  assert.match(rendered, /\/api\/plan\/current/, 'the panel must name the route it reads');
  assert.match(rendered, FAILURE, 'a plan route that did not answer must be named as unreadable');
  assert.equal(/NO PLAN OF RECORD/.test(rendered), false,
    'a route that did not answer is not a plan that does not exist');
  assert.equal(/NO OBJECTIVE RECORDED/.test(rendered), false,
    'an unreadable plan and goal cannot support the claim that no objective is recorded');
  assert.equal(/NO GOAL RECORDED/.test(rendered), false,
    'an unreadable goal route cannot support the claim that no goal is recorded');
  assert.equal(/NO WORKSPACE RECORDED/.test(rendered), false,
    'an unreadable goal route cannot support the claim that no workspace is recorded');
});

test('the objective panel does not present a last-known plan as a fresh reading', () => {
  const loaded = loadModule();
  loaded.api.httpStatus['/api/plan/current'] = 0;
  loaded.api.httpStatus['/api/goals/:id'] = 200;
  loaded.api.state.selectedGoalId = 'g1';
  loaded.api.state.plan = {
    id: 'p1',
    version: 2,
    status: 'approved',
    objective: 'A REAL OBJECTIVE',
    acceptance: ['a', 'b'],
    steps: [{ id: 'PROFILE', objective: 'profile' }],
    created_at: '2026-12-05T00:00:00.000Z'
  };
  loaded.api.state.goal = { id: 'g1', objective: 'A REAL OBJECTIVE', status: 'open', created_at: '2026-12-05T00:00:00.000Z' };
  loaded.api.renderObjective();
  const note = loaded.text('cc-objective-note');
  assert.equal(note.includes('PLAN OF RECORD'), true, 'the plan it did read is still reported');
  assert.match(note, FAILURE, 'a plan read before the route died must not be presented as a current reading');
});

test('the current panel does not present a last-known goal as a fresh reading', () => {
  const loaded = loadModule();
  loaded.api.httpStatus['/api/goals/:id'] = 0;
  loaded.api.state.selectedGoalId = 'g1';
  loaded.api.state.goal = { id: 'g1', status: 'open', created_at: '2026-12-05T00:00:00.000Z', stops: 2 };
  loaded.api.renderCurrent();
  assert.match(currentText(loaded), FAILURE, 'a goal read before the route died must not be presented as a current reading');
});

test('the gate ladder names an unreadable goal route instead of claiming no attempt was recorded', () => {
  const loaded = loadModule();
  loaded.api.httpStatus['/api/plan/current'] = 200;
  loaded.api.httpStatus['/api/goals/:id'] = 0;
  loaded.api.state.selectedGoalId = 'g1';
  loaded.api.state.goal = null;
  loaded.api.state.plan = { id: 'p1', version: 1, status: 'approved', steps: [{ id: 'PROFILE', objective: 'profile' }] };
  loaded.api.renderGates();
  const rendered = loaded.html('cc-gates');
  assert.match(rendered, FAILURE, 'a gate whose attempts could not be read must say so');
  assert.equal(/NO ATTEMPT RECORDED/.test(rendered), false,
    'the ladder cannot claim no attempt was recorded when the goal route did not answer');
});

test('the objective panel still shows an objective it did read from the goal route', () => {
  const loaded = loadModule();
  loaded.api.httpStatus['/api/plan/current'] = 0;
  loaded.api.httpStatus['/api/goals/:id'] = 200;
  loaded.api.state.plan = null;
  loaded.api.state.goal = { id: 'g1', objective: 'A REAL OBJECTIVE', status: 'open', created_at: '2026-12-05T00:00:00.000Z' };
  loaded.api.renderObjective();
  assert.equal(loaded.text('cc-objective-text'), 'A REAL OBJECTIVE');
  assert.match(loaded.text('cc-objective-note'), FAILURE, 'the plan route fault must still be named');
});

test('the gate ladder names an unreadable plan route instead of claiming no step names each gate', () => {
  const loaded = loadModule();
  loaded.api.httpStatus['/api/plan/current'] = 0;
  loaded.api.state.plan = null;
  loaded.api.renderGates();
  const rendered = loaded.html('cc-gates');
  assert.match(rendered, FAILURE, 'a gate ladder built on an unreadable plan must say the plan could not be read');
  assert.equal(/NO STEP NAMED/.test(rendered), false,
    'no step can be shown to be unnamed when the plan that would name it could not be read');
});

test('the current panel names an unreadable goal route instead of claiming there is no run', () => {
  const loaded = loadModule();
  loaded.api.httpStatus['/api/goals'] = 0;
  loaded.api.state.selectedGoalId = null;
  loaded.api.state.goal = null;
  loaded.api.renderCurrent();
  const rendered = currentText(loaded);
  assert.match(rendered, FAILURE, 'a goal route that did not answer must be named as unreadable');
  assert.equal(/There is no run to show/.test(rendered), false,
    'the panel cannot claim there is no run when it could not read the goal route');
});

test('the current panel names an unreadable selected-goal route', () => {
  const loaded = loadModule();
  loaded.api.httpStatus['/api/goals/:id'] = 0;
  loaded.api.state.selectedGoalId = 'g1';
  loaded.api.state.goal = null;
  loaded.api.renderCurrent();
  const rendered = currentText(loaded);
  assert.match(rendered, FAILURE, 'a selected goal that could not be read must be named as unreadable');
});

test('control: with every route answered no panel invents a failure', () => {
  const loaded = loadModule();
  loaded.api.httpStatus['/api/goals'] = 200;
  loaded.api.httpStatus['/api/goals/:id'] = 200;
  loaded.api.httpStatus['/api/plan/current'] = 200;
  loaded.api.state.goals = [];
  loaded.api.state.plan = null;
  loaded.api.state.goal = null;
  loaded.api.state.selectedGoalId = null;
  loaded.api.renderMissionRail();
  loaded.api.renderObjective();
  loaded.api.renderGates();
  loaded.api.renderCurrent();
  const rendered = railText(loaded) + ' ' + objectiveText(loaded) + ' ' + loaded.html('cc-gates') + ' ' + currentText(loaded);
  assert.equal(FAILURE.test(rendered), false,
    'a surface whose routes all answered must not carry a failure word anywhere: ' + rendered);
  assert.equal(loaded.text('cc-rail-foot'), 'SOURCE /api/goals - THE GOAL LEDGER IS EMPTY');
  assert.equal(loaded.text('cc-objective-text'), 'NO OBJECTIVE RECORDED');
});
