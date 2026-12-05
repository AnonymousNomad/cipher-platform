// THE DECK PANE-HONESTY CONTRACT.
//
// The fault-injection walkthrough proved this on the shipped legacy control
// deck: with /api/memory dead, the clean and broken renders were identical
// apart from the clock, and the Memory pane still read "No memories yet."
// Every refresher in src/ui/app.js swallows a failed read and keeps whatever
// the pane last held - on a cold load that is the static placeholder shipped
// in src/ui/index.html, which states a fact the pane cannot support. "No
// memories yet." is a claim about the ledger, and a ledger that could not be
// read is not an empty ledger.
//
// This contract evaluates the REAL shipped refreshers, extracted from the file
// the daemon serves, against the REAL shipped placeholders, so it cannot pass
// against a copy or a re-implementation.
//
// RED-first: every case that kills a route failed against commit b47977b
// before the fix existed; the guards and the control passed both before and
// after.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const SOURCE = fs.readFileSync(new URL('../src/ui/app.js', import.meta.url), 'utf8');
const INDEX = fs.readFileSync(new URL('../src/ui/index.html', import.meta.url), 'utf8');

// Words that name an unreadable source. A pane that cannot read its route
// must carry one of them AND name the route it could not read.
const FAILURE = /COULD NOT|DID NOT|UNREACHABLE|TIMED OUT|NOT ANSWERED|UNREADABLE/i;

// The pane markup the browser actually starts with.
function placeholderOf(id) {
  const open = INDEX.indexOf('<div id="' + id + '"');
  if (open < 0) return '';
  const start = INDEX.indexOf('>', open) + 1;
  const end = INDEX.indexOf('</div>', start);
  return INDEX.slice(start, end).trim();
}

// A top-level function or an async one, taken from the shipped source by
// balanced braces. A function the file does not define extracts as '' so the
// behavioural assertion fails on the real defect rather than on the extractor.
function extractFunction(name) {
  const lines = SOURCE.split(/\r?\n/);
  const start = lines.findIndex((l) => l.startsWith('function ' + name + '(') || l.startsWith('async function ' + name + '('));
  if (start < 0) return '';
  let depth = 0;
  const taken = [];
  for (let i = start; i < lines.length; i += 1) {
    taken.push(lines[i]);
    for (const character of lines[i]) {
      if (character === '{') depth += 1;
      else if (character === '}') depth -= 1;
    }
    if (depth === 0) break;
  }
  return taken.join('\n');
}

function extractLine(needle) {
  const line = SOURCE.split(/\r?\n/).find((l) => l.includes(needle));
  return line || '';
}

// Every route the six refreshers read, answering with a real payload.
const OK = {
  '/api/status': { ok: { name: 'cipher', version: '1.0.0', uptime_s: 120, memory: { long_term: 2 }, open_tasks: 1 } },
  '/api/memory': { ok: { records: [{ ts: '2026-12-05T00:00:00.000Z', form: 'note', text: 'A REAL MEMORY' }] } },
  '/api/tasks': { ok: { tasks: [{ status: 'open', created: '2026-12-05T00:00:00.000Z', owner: 'operator', text: 'A REAL TASK' }] } },
  '/api/device': { ok: { host: 'THIS-HOST', cpu: { cores: 8 }, mem: { free_gb: 4 } } },
  '/api/engine': { ok: { ready: true, provider: 'covert-engine' } },
  '/api/adb/status': { ok: { available: true } },
  '/api/adb/devices': { ok: { devices: [] } },
  '/api/browser/status': { ok: { available: true } },
  '/api/capabilities': { ok: { capabilities: [{ name: 'fs_read', desc: 'read a file', class: 1 }] } },
  '/api/authority': { ok: { grants: [{ name: 'grant-one', scope: 'read' }], recent: [] } }
};

function loadDeck(routes) {
  const live = Object.assign({}, routes);
  const nodes = new Map();
  for (const id of ['ctx-body', 'mem-body', 'task-body', 'ws-body', 'tools-body', 'auth-body']) {
    nodes.set('#' + id, { innerHTML: placeholderOf(id), textContent: '' });
  }
  // Stands in for the module's own selector helper; the selector itself is
  // not under test, the pane content is.
  const $ = (selector) => {
    if (!nodes.has(selector)) nodes.set(selector, { innerHTML: '', textContent: '' });
    return nodes.get(selector);
  };
  const jget = async (route) => {
    const entry = live[route];
    if (!entry) throw new Error('the contract did not stub ' + route);
    if (entry.fail) throw new Error(entry.fail);
    return entry.ok;
  };
  const body = [
    extractLine('const paneHeld'),
    extractFunction('esc'),
    extractFunction('statLine'),
    extractFunction('unwrap'),
    extractFunction('paneReason'),
    extractFunction('paneUnreadable'),
    extractFunction('paneRendered'),
    extractFunction('refreshContext'),
    extractFunction('refreshMemories'),
    extractFunction('refreshTasks'),
    extractFunction('refreshWorkstation'),
    extractFunction('refreshAbilities'),
    extractFunction('refreshAuthority'),
    'return { refreshContext: refreshContext, refreshMemories: refreshMemories,'
      + ' refreshTasks: refreshTasks, refreshWorkstation: refreshWorkstation,'
      + ' refreshAbilities: refreshAbilities, refreshAuthority: refreshAuthority };'
  ].join('\n\n');
  const api = new Function('$', 'jget', body)($, jget);
  return {
    api: api,
    html: (selector) => String(nodes.get(selector).innerHTML),
    setRoute: (route, entry) => { live[route] = entry; }
  };
}

const dead = (route, message) => Object.assign({}, OK, { [route]: { fail: message || 'Failed to fetch' } });

test('the Memory pane names an unreadable /api/memory instead of claiming there are no memories', async () => {
  const loaded = loadDeck(dead('/api/memory'));
  await loaded.api.refreshMemories();
  const pane = loaded.html('#mem-body');
  assert.match(pane, /\/api\/memory/, 'the pane must name the route it could not read');
  assert.match(pane, FAILURE, 'a memory route that did not answer must be named as unreadable');
  assert.equal(pane.includes('No memories yet.'), false,
    'an unreadable ledger is not an empty ledger, so the pane must not claim it is empty');
});

test('a memory ledger that answered and holds nothing still reads as empty', async () => {
  const loaded = loadDeck(Object.assign({}, OK, { '/api/memory': { ok: { records: [] } } }));
  await loaded.api.refreshMemories();
  const pane = loaded.html('#mem-body');
  assert.equal(pane.includes('No memories yet.'), true);
  assert.equal(FAILURE.test(pane), false);
});

test('a memory ledger that answered shows its records and no failure', async () => {
  const loaded = loadDeck(OK);
  await loaded.api.refreshMemories();
  const pane = loaded.html('#mem-body');
  assert.equal(pane.includes('A REAL MEMORY'), true);
  assert.equal(FAILURE.test(pane), false);
});

test('the Open tasks pane names an unreadable /api/tasks instead of claiming nothing is pending', async () => {
  const loaded = loadDeck(dead('/api/tasks'));
  await loaded.api.refreshTasks();
  const pane = loaded.html('#task-body');
  assert.match(pane, /\/api\/tasks/, 'the pane must name the route it could not read');
  assert.match(pane, FAILURE);
  assert.equal(pane.includes('Nothing pending.'), false,
    'a task route that did not answer cannot support the claim that nothing is pending');
});

test('a task list that answered and holds nothing still reads as nothing pending', async () => {
  const loaded = loadDeck(Object.assign({}, OK, { '/api/tasks': { ok: { tasks: [] } } }));
  await loaded.api.refreshTasks();
  const pane = loaded.html('#task-body');
  assert.equal(pane.includes('Nothing pending.'), true);
  assert.equal(FAILURE.test(pane), false);
});

test('the Authority pane names an unreadable /api/authority and shows no grant count', async () => {
  const loaded = loadDeck(dead('/api/authority'));
  await loaded.api.refreshAuthority();
  const pane = loaded.html('#auth-body');
  assert.match(pane, /\/api\/authority/);
  assert.match(pane, FAILURE);
  assert.equal(pane.includes('Grants'), false, 'a grant count the pane never read must not be shown');
});

test('the Abilities pane names an unreadable /api/capabilities', async () => {
  const loaded = loadDeck(dead('/api/capabilities'));
  await loaded.api.refreshAbilities();
  const pane = loaded.html('#tools-body');
  assert.match(pane, /\/api\/capabilities/);
  assert.match(pane, FAILURE);
});

test('the Context pane names an unreadable /api/status', async () => {
  const loaded = loadDeck(dead('/api/status'));
  await loaded.api.refreshContext();
  const pane = loaded.html('#ctx-body');
  assert.match(pane, /\/api\/status/);
  assert.match(pane, FAILURE);
});

test('the Workstation pane does not call an unreadable /api/adb/status unavailable', async () => {
  const loaded = loadDeck(dead('/api/adb/status'));
  await loaded.api.refreshWorkstation();
  const pane = loaded.html('#ws-body');
  assert.match(pane, /could not read \/api\/adb\/status/, 'the row that route feeds must name the failure');
  assert.equal(/unavailable/i.test(pane), false,
    'a route that did not answer is not a workstation feature that is unavailable');
});

test('the Workstation pane renders its real rows when every route answers', async () => {
  const loaded = loadDeck(OK);
  await loaded.api.refreshWorkstation();
  const pane = loaded.html('#ws-body');
  assert.equal(pane.includes('THIS-HOST'), true);
  assert.equal(pane.includes('8 cores'), true);
  assert.equal(/could not read/i.test(pane), false);
});

test('control: with every route answered no pane invents a failure', async () => {
  const loaded = loadDeck(OK);
  await loaded.api.refreshContext();
  await loaded.api.refreshMemories();
  await loaded.api.refreshTasks();
  await loaded.api.refreshWorkstation();
  await loaded.api.refreshAbilities();
  await loaded.api.refreshAuthority();
  for (const selector of ['#ctx-body', '#mem-body', '#task-body', '#ws-body', '#tools-body', '#auth-body']) {
    assert.equal(FAILURE.test(loaded.html(selector)), false,
      selector + ' must carry no failure word when its route answered: ' + loaded.html(selector));
  }
});

test('a pane keeps the reading it took and labels it when the route later dies', async () => {
  const loaded = loadDeck(OK);
  await loaded.api.refreshMemories();
  assert.equal(loaded.html('#mem-body').includes('A REAL MEMORY'), true);
  loaded.setRoute('/api/memory', { fail: 'Failed to fetch' });
  await loaded.api.refreshMemories();
  const pane = loaded.html('#mem-body');
  assert.match(pane, /\/api\/memory/);
  assert.match(pane, FAILURE);
  assert.equal(pane.includes('A REAL MEMORY'), true, 'the reading it did take must not be thrown away');
  assert.match(pane, /LAST READING/, 'a retained reading must be labelled, never presented as current');
});
