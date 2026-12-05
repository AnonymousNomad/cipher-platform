// THE DECK BOOT-SESSION HONESTY CONTRACT.
//
// The fault-injection walkthrough proved this on the shipped legacy control
// deck. With /api/session dead the rendered body fell from 1305 to 747
// characters, the link chip read CONNECTING BLOCKED and the visible summary
// read "CONTEXT No context loaded." - a statement of fact about a context that
// was never read. The boot in src/ui/app.js catches ANY failure of
// /api/session, says "This window is not authenticated", and returns before
// any pane is refreshed, so every pane keeps the static placeholder shipped in
// src/ui/index.html.
//
// The distinction the product must keep is between a session route that
// ANSWERED and said the window is not authenticated - a fact - and a session
// route that could not be read at all, which says nothing about
// authentication.
//
// This contract evaluates the REAL shipped boot, extracted from the file the
// daemon serves, against the REAL shipped placeholders, so it cannot pass
// against a copy or a re-implementation.
//
// RED-first: the unreadable-session case fails against commit 5cdd58c; the two
// guards pass before and after.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const SOURCE = fs.readFileSync(new URL('../src/ui/app.js', import.meta.url), 'utf8');
const INDEX = fs.readFileSync(new URL('../src/ui/index.html', import.meta.url), 'utf8');

const FAILURE = /COULD NOT|DID NOT|UNREACHABLE|TIMED OUT|NOT ANSWERED|UNREADABLE/i;
const PANES = ['ctx-body', 'mem-body', 'task-body', 'ws-body', 'tools-body', 'auth-body'];

function placeholderOf(id) {
  const open = INDEX.indexOf('<div id="' + id + '"');
  if (open < 0) return '';
  const start = INDEX.indexOf('>', open) + 1;
  const end = INDEX.indexOf('</div>', start);
  return INDEX.slice(start, end).trim();
}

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

// The boot is an immediately-invoked async arrow, so it is taken by balanced
// braces from the boot marker. A boot the file does not define extracts as ''
// so the behavioural assertion fails on the real defect.
function extractBoot() {
  const marker = SOURCE.indexOf('boot */');
  if (marker < 0) return '';
  const lines = SOURCE.slice(marker).split(/\r?\n/);
  const start = lines.findIndex((l) => l.trim() === '(async () => {');
  if (start < 0) return '';
  let depth = 0;
  const taken = [];
  for (let i = start; i < lines.length; i += 1) {
    taken.push(lines[i]);
    for (const character of lines[i]) {
      if (character === '{') depth += 1;
      else if (character === '}') depth -= 1;
    }
    if (depth === 0 && i > start) break;
  }
  return taken.join('\n');
}

function makeNode() {
  return { innerHTML: '', textContent: '', hidden: false, disabled: false, value: '', title: '', focus() {} };
}

async function boot(routes) {
  const nodes = new Map();
  for (const id of PANES) nodes.set('#' + id, Object.assign(makeNode(), { innerHTML: placeholderOf(id) }));
  const node = (selector) => {
    if (!nodes.has(selector)) nodes.set(selector, makeNode());
    return nodes.get(selector);
  };
  const said = [];
  const calls = { connect: 0, refreshPanels: 0, loadHistory: 0, initCommission: 0, refreshLetterEntry: 0, states: [] };
  const jget = async (route) => {
    const entry = routes[route];
    if (entry && entry.fail) throw new Error(entry.fail);
    return entry && entry.ok ? entry.ok : {};
  };
  const document = { querySelector: (selector) => node(selector) };
  const body = [
    extractFunction('esc'),
    extractFunction('unwrap'),
    extractFunction('paneReason'),
    extractFunction('paneUnreadable'),
    extractFunction('paneRendered'),
    extractLine('const paneHeld'),
    extractBoot().replace('(async () => {', 'const __boot = (async () => {'),
    'return __boot;',
  ].join('\n\n');
  const factory = new Function('$', 'jget', 'setState', 'say', 'connect', 'refreshPanels', 'loadHistory', 'initCommission', 'refreshLetterEntry', 'setInterval', 'document', body);
  await factory(
    node,
    jget,
    (name) => { calls.states.push(name); },
    (who, text) => { said.push(String(text)); },
    () => { calls.connect += 1; },
    async () => { calls.refreshPanels += 1; },
    async () => { calls.loadHistory += 1; },
    async () => { calls.initCommission += 1; },
    async () => { calls.refreshLetterEntry += 1; },
    () => 0,
    document,
  );
  return { nodes: nodes, said: said, calls: calls };
}

test('a session route that cannot be read is not reported as an unauthenticated window', async () => {
  const run = await boot({ '/api/session': { fail: 'Failed to fetch' } });
  const spoken = run.said.join(' ');
  assert.doesNotMatch(spoken, /not authenticated/i, 'the window asserted an authentication state it could not read: ' + spoken);
  assert.match(spoken, /\/api\/session/, 'the window must name the route it could not read: ' + spoken);
  assert.match(spoken, FAILURE, 'the window must say the route could not be read: ' + spoken);
});

test('no pane keeps its shipped placeholder when the session route could not be read', async () => {
  const run = await boot({ '/api/session': { fail: 'Failed to fetch' } });
  for (const id of PANES) {
    const placeholder = placeholderOf(id);
    if (!placeholder) continue;
    const shown = run.nodes.get('#' + id).innerHTML;
    assert.ok(!shown.includes(placeholder), 'pane ' + id + ' still shows its shipped placeholder, which states a fact the window never read: ' + shown);
    assert.match(shown, /\/api\/session/, 'pane ' + id + ' must say why it holds no reading: ' + shown);
  }
});

test('nothing is loaded when the session route could not be read', async () => {
  const run = await boot({ '/api/session': { fail: 'Failed to fetch' } });
  assert.equal(run.calls.refreshPanels, 0, 'a window that never opened its workspace must not pretend to have loaded panes');
  assert.equal(run.calls.connect, 0);
});

test('GUARD a session that answers and says it is not authenticated is still reported as such', async () => {
  const run = await boot({ '/api/session': { ok: { authenticated: false, role: 'guest' } } });
  assert.match(run.said.join(' '), /not authenticated/i, 'an answered session is a known fact and must still be reported as one');
  assert.equal(run.nodes.get('#input').disabled, true, 'an unauthenticated window must still be closed for input');
  assert.equal(run.calls.refreshPanels, 0);
});

test('GUARD an operator session still boots the window', async () => {
  const run = await boot({ '/api/session': { ok: { authenticated: true, role: 'operator' } } });
  assert.equal(run.calls.connect, 1, 'an operator session must open the live link');
  assert.equal(run.calls.refreshPanels, 1, 'an operator session must load its panes');
  assert.equal(run.calls.loadHistory, 1);
});
