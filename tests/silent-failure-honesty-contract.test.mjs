// THE SILENT-FAILURE HONESTY CONTRACT.
//
// The full ten-surface walkthrough of 2026-12-05 returned REVIEW on fifteen
// rows whose only difference between the clean and the broken render was the
// free-RAM figure the deck prints from host telemetry. The instrument reads
// innerText, so a failure written into a hidden panel is invisible to it by
// design - but reading the handlers those rows pointed at found five places
// where the shipped code SWALLOWS a failed read instead of naming it:
//
//   F1 loadHistory()     catch { /* an empty history is not an error */ }
//   F2 the boot senses   catch { /* ignore */ } over three routes, and a dead
//                        /api/senses stops the other two from being read
//   F3 initCommission()  catch { return; }
//   F4 thinking control  the failure is written only into the title attribute
//   F5 pair.js           a dead /api/session is reported as a dead
//                        /api/pairing/offer, a route that was never reached
//
// THE LAW. A route that could not be read is named in the visible render, and
// a control whose route could not be read never keeps the state shipped in the
// page - that state is a claim nobody reported.
//
// This contract evaluates the REAL shipped code, extracted from the files the
// daemon serves, against a recording DOM, so it cannot pass against a copy or a
// re-implementation.
//
// RED-first: every fault case below fails against the tree of 2026-12-05
// (branch feature/plum-circuit-r5-hands, HEAD 18b6412); the controls pass
// before and after.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../', import.meta.url));
const read = (p) => fs.readFileSync(path.join(REPO, p), 'utf8');

const APP = read('src/ui/app.js');
const INDEX = read('src/ui/index.html');
const THINK = read('src/ui/thinking-control.js');
const PAIR = read('src/ui/nextgen/pair.js');

const FAILURE = /COULD NOT|DID NOT|UNREACHABLE|TIMED OUT|NOT ANSWERED|UNREADABLE|UNAVAILABLE/i;

const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

function extract(source, ...names) {
  const all = source.split(/\r?\n/);
  return names.map((name) => {
    const re = new RegExp('^(export\\s+)?(async\\s+)?function\\s+' + name + '\\s*\\(');
    const start = all.findIndex((line) => re.test(line));
    if (start < 0) return '';
    let depth = 0;
    const taken = [];
    for (let i = start; i < all.length; i += 1) {
      taken.push(all[i]);
      for (const character of all[i]) {
        if (character === '{') depth += 1;
        else if (character === '}') depth -= 1;
      }
      if (depth === 0) break;
    }
    return taken.join('\n').replace(/^export\s+/, '');
  });
}

// The markup the browser actually starts with, so a control that keeps it is
// caught as keeping a state nobody reported.
function innerOf(tag, id) {
  const open = INDEX.indexOf('<' + tag + ' id="' + id + '"');
  if (open < 0) return '';
  const start = INDEX.indexOf('>', open) + 1;
  const end = INDEX.indexOf('</' + tag + '>', start);
  return INDEX.slice(start, end).trim();
}

function visible(node) {
  if (!node) return '';
  const parts = [String(node.textContent || ''), String(node.innerHTML || '').replace(/<[^>]*>/g, ' ')];
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

function makeNode() {
  return { innerHTML: '', textContent: '', hidden: false, disabled: false, value: '', title: '', focus() {} };
}

// The boot is an immediately-invoked async arrow, taken by balanced braces from
// the LAST boot marker so the real block is the one under test.
function extractBoot() {
  const marker = APP.lastIndexOf('boot */');
  if (marker < 0) return '';
  const lines = APP.slice(marker).split(/\r?\n/);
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

const BOOT = extractBoot();

async function boot(routes) {
  const nodes = new Map();
  nodes.set('#mute', Object.assign(makeNode(), { innerHTML: innerOf('button', 'mute') }));
  nodes.set('#privacy', Object.assign(makeNode(), { textContent: innerOf('span', 'privacy') }));
  nodes.set('#vision-mode', makeNode());
  nodes.set('#vision-wrap', makeNode());
  const node = (selector) => {
    if (!nodes.has(selector)) nodes.set(selector, makeNode());
    return nodes.get(selector);
  };
  const said = [];
  const asked = [];
  const calls = { connect: 0, refreshPanels: 0, loadHistory: 0, initCommission: 0, refreshLetterEntry: 0 };
  const jget = async (route) => {
    asked.push(route);
    const entry = routes[route];
    if (entry && entry.fail) throw new Error(entry.fail);
    return entry && entry.ok ? entry.ok : {};
  };
  const body = [
    extract(APP, 'esc')[0],
    extract(APP, 'unwrap')[0],
    extract(APP, 'paneReason')[0],
    extract(APP, 'paneUnreadable')[0],
    extract(APP, 'paneRendered')[0],
    APP.split(/\r?\n/).find((l) => l.startsWith('const paneHeld')) || '',
    BOOT.replace('(async () => {', 'const __boot = (async () => {'),
    'return __boot;',
  ].join('\n\n');
  const factory = new Function('$', 'jget', 'setState', 'say', 'connect', 'refreshPanels', 'loadHistory',
    'initCommission', 'refreshLetterEntry', 'setInterval', 'document', body);
  await factory(
    node, jget, () => {}, (who, text) => { said.push(String(text)); },
    () => { calls.connect += 1; },
    async () => { calls.refreshPanels += 1; },
    async () => { calls.loadHistory += 1; },
    async () => { calls.initCommission += 1; },
    async () => { calls.refreshLetterEntry += 1; },
    () => 0,
    { querySelector: (selector) => node(selector) },
  );
  return { nodes: nodes, said: said, asked: asked, calls: calls };
}

const healthy = () => ({
  '/api/session': { ok: { authenticated: true, role: 'operator' } },
  '/api/status': { ok: { name: 'Cipher', home: 'L:/HOME' } },
  '/api/senses': { ok: { result: { organs: { vision: { admitted: true } } } } },
  '/api/vision/mode': { ok: { mode: 'ON_DEMAND' } },
  '/api/voice/profile': { ok: { result: { muted: true } } },
});
const dead = (route) => Object.assign(healthy(), { [route]: { fail: 'Failed to fetch' } });

function loadHistoryWith(jget) {
  const said = [];
  const body = [extract(APP, 'paneReason')[0], extract(APP, 'loadHistory')[0], 'return loadHistory;'].join('\n\n');
  const loadHistory = new Function('jget', 'say', 'buildExecutionTracePanel', 'buildMark', '$', body)(
    jget,
    (who, text) => { said.push(String(text)); return { after() {} }; },
    () => null,
    () => null,
    () => ({ append() {} }),
  );
  return { loadHistory: loadHistory, said: said };
}

function initCommissionWith(jget) {
  const nodes = new Map();
  const node = (selector) => {
    if (!nodes.has(selector)) nodes.set(selector, makeNode());
    return nodes.get(selector);
  };
  const said = [];
  const body = [extract(APP, 'paneReason')[0], extract(APP, 'initCommission')[0], 'return initCommission;'].join('\n\n');
  const initCommission = new Function('jget', '$', 'say', 'localStorage', 'commissionProgress', 'pollCommissionUi',
    'renderBriefing', body)(
    jget, node, (who, text) => { said.push(String(text)); },
    { getItem: () => null }, () => {}, () => {}, () => {},
  );
  return { initCommission: initCommission, nodes: nodes, said: said };
}

function makeButton() {
  return {
    type: '', id: '', className: '', disabled: false, textContent: '', title: '',
    setAttribute() {}, addEventListener() {},
  };
}

function buildThinkingWith(jget) {
  const body = extract(THINK, 'buildThinkingModeControl')[0] + '\nreturn buildThinkingModeControl;';
  return new Function('jget', 'jpost', 'document', body)(jget, async () => ({}), { createElement: () => makeButton() });
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

const [PAIR_STATE, PAIR_OFFER] = extract(PAIR, 'setState', 'loadOffer');

function recordingDom() {
  const nodes = new Map();
  const $ = (id) => {
    if (!nodes.has(id)) {
      nodes.set(id, {
        className: '', textContent: '', src: '', disabled: false, value: '',
        classList: { add() {}, remove() {} },
      });
    }
    return nodes.get(id);
  };
  return { $: $, text: () => Array.from(nodes.values()).map((n) => String(n.textContent || '')).join(' ') };
}

async function runPair(fetchStub) {
  const dom = recordingDom();
  const factory = new AsyncFunction('fetch', '$', PAIR_STATE + '\n' + PAIR_OFFER + '\nreturn await loadOffer();');
  await factory(fetchStub, dom.$);
  return dom.text();
}

test('the shipped code under test was found', () => {
  assert.ok(BOOT.includes('(async () => {'), 'the contract must run the real boot block');
  assert.ok(extract(APP, 'loadHistory')[0].includes('async function loadHistory('), 'the real loadHistory must be extracted');
  assert.ok(extract(APP, 'initCommission')[0].includes('async function initCommission('), 'the real initCommission must be extracted');
  assert.ok(extract(THINK, 'buildThinkingModeControl')[0].includes('function buildThinkingModeControl('),
    'the real thinking control must be extracted');
  assert.ok(PAIR_OFFER.includes('async function loadOffer('), 'the real pairing page must be extracted');
  assert.ok(innerOf('button', 'mute').includes('Voice'), 'the shipped mute label must be read from index.html');
  assert.equal(innerOf('span', 'privacy'), 'private', 'the shipped privacy state must be read from index.html');
});

/* ------------------------------------------------------------------- F2 */

test('F2: a dead /api/senses does not stop the vision mode and the voice profile from being read', async () => {
  const run = await boot(dead('/api/senses'));
  assert.ok(run.asked.includes('/api/vision/mode'),
    'a dead /api/senses must not stop /api/vision/mode from being read: ' + run.asked.join(','));
  assert.ok(run.asked.includes('/api/voice/profile'),
    'a dead /api/senses must not stop /api/voice/profile from being read: ' + run.asked.join(','));
  assert.equal(run.nodes.get('#vision-mode').value, 'ON_DEMAND', 'the vision mode that WAS read must still be applied');
  assert.match(run.nodes.get('#mute').innerHTML, /Muted/, 'the voice profile that WAS read must still be applied');
});

test('F2: a vision mode that could not be read is named and the control stops claiming a mode', async () => {
  const run = await boot(dead('/api/vision/mode'));
  const privacy = visible(run.nodes.get('#privacy'));
  assert.match(privacy, /\/api\/vision\/mode/, 'the window must name the route it could not read: ' + privacy);
  assert.match(privacy, FAILURE, 'the window must say the route could not be read: ' + privacy);
  assert.equal(run.nodes.get('#vision-mode').disabled, true,
    'a control whose route could not be read must not stay usable on a mode nobody reported');
});

test('F2: a voice profile that could not be read never leaves the button claiming the voice is live', async () => {
  const run = await boot(dead('/api/voice/profile'));
  const mute = visible(run.nodes.get('#mute'));
  assert.match(mute, /\/api\/voice\/profile/, 'the button must name the route it could not read: ' + mute);
  assert.match(mute, FAILURE, 'the button must say the route could not be read: ' + mute);
  assert.equal(run.nodes.get('#mute').disabled, true);
  assert.doesNotMatch(mute, /^\s*◈\s*Voice\s*$/,
    'the shipped label claims the voice is live and must not survive a failed read: ' + mute);
});

test('F2 control: a healthy boot applies every sense reading and cries no fault', async () => {
  const run = await boot(healthy());
  assert.equal(run.nodes.get('#vision-mode').value, 'ON_DEMAND');
  assert.match(run.nodes.get('#mute').innerHTML, /Muted/);
  assert.equal(visible(run.nodes.get('#privacy')), 'private', 'a healthy boot must not cry fault');
  assert.doesNotMatch(run.said.join(' '), /could not read/i);
});

/* ------------------------------------------------------------------- F1 */

test('F1: a chat history that could not be read is named in the window', async () => {
  const h = loadHistoryWith(async () => { throw new Error('Failed to fetch'); });
  await h.loadHistory();
  const spoken = h.said.join(' ');
  assert.match(spoken, /\/api\/chat\/history/, 'the window must name the route it could not read: ' + spoken);
  assert.match(spoken, FAILURE, 'the window must say the route could not be read: ' + spoken);
});

test('F1 control: a healthy history renders its turns and cries no fault', async () => {
  const h = loadHistoryWith(async () => ({ turns: [{ operator: 'a real question', reply: 'a real answer' }] }));
  await h.loadHistory();
  const spoken = h.said.join(' ');
  assert.match(spoken, /a real question/);
  assert.match(spoken, /a real answer/);
  assert.doesNotMatch(spoken, /could not read/i);
});

/* ------------------------------------------------------------------- F3 */

test('F3: a survey route that could not be read is named instead of silently showing no survey', async () => {
  const c = initCommissionWith(async () => { throw new Error('Failed to fetch'); });
  await c.initCommission();
  const spoken = c.said.join(' ');
  assert.match(spoken, /\/api\/commission/, 'the window must name the route it could not read: ' + spoken);
  assert.match(spoken, FAILURE, 'the window must say the route could not be read: ' + spoken);
  assert.equal(c.nodes.has('#commission') ? c.nodes.get('#commission').hidden : true, true,
    'a route that could not be read is not a survey that is needed, so the dialog must stay closed');
});

test('F3 control: an answered survey route opens the block and cries no fault', async () => {
  const c = initCommissionWith(async () => ({ status: 'not_commissioned' }));
  await c.initCommission();
  assert.equal(c.nodes.get('#commission').hidden, false);
  assert.doesNotMatch(c.said.join(' '), /could not read/i);
});

/* ------------------------------------------------------------------- F4 */

test('F4: a thinking setting that could not be read is stated in visible text', async () => {
  const build = buildThinkingWith(async () => { throw new Error('Failed to fetch'); });
  const button = build();
  await tick();
  assert.match(button.textContent, /\/api\/thinking/, 'the control must name the route it could not read: ' + button.textContent);
  assert.match(button.textContent, FAILURE, 'the control must say the route could not be read: ' + button.textContent);
  assert.equal(button.disabled, true);
});

test('F4 control: a thinking setting that answered keeps its label', async () => {
  const build = buildThinkingWith(async () => ({ enabled: false, available: true }));
  const button = build();
  await tick();
  assert.equal(button.textContent, 'Instant');
  assert.doesNotMatch(button.textContent, /\/api\/thinking/);
});

/* ------------------------------------------------------------------- F5 */

test('F5: a dead /api/session is named, and the offer route is not blamed for it', async () => {
  const text = await runPair(async (url) => {
    if (String(url).indexOf('/api/session') === 0) throw new Error('Failed to fetch');
    return { status: 200, json: async () => ({ available: true, qr: 'data:image/png;base64,AA', address: '127.0.0.1:8741' }) };
  });
  assert.ok(text.includes('/api/session'), 'the page must name the route that failed: ' + text);
  assert.ok(!text.includes('/api/pairing/offer'), 'the page must not name a route it never reached: ' + text);
  assert.ok(!/Code is live/i.test(text), 'no offer was requested, so no code may be shown: ' + text);
});

test('F5 control: a dead offer route is still named as the offer route', async () => {
  const text = await runPair(async (url) => {
    if (String(url).indexOf('/api/session') === 0) return { status: 200, json: async () => ({ csrf: 'TOKEN' }) };
    throw new Error('Failed to fetch');
  });
  assert.ok(text.includes('/api/pairing/offer'), 'the page must name the route that failed: ' + text);
  assert.ok(!text.includes('/api/session'), 'a healthy session read must not cry fault: ' + text);
});
