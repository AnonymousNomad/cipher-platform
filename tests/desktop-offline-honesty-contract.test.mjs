// THE DESKTOP-CHAT OFFLINE CONTRACT - BATCH 3.
//
// The post-fix ten-surface walkthrough found, in the RENDERED SCREENSHOT and in
// no contract, that a dead daemon left this surface lying four ways:
//   - the presence panel said "The turn closed with a failure" although no
//     turn was ever sent;
//   - the state note named no route and hardcoded the production port;
//   - the history rail stayed on CONNECTING and the 04 ENGINE card stayed on
//     "checking" while the app had already concluded the daemon was down;
//   - the thread was completely empty, with no fault card at all.
//
// THE LAW
//   A daemon that did not answer is not a turn that failed. The render names
//   the route that proved it, names the origin it actually asked, leaves no
//   placeholder behind, and never claims a turn closed.
//
// HOW THIS IS MEASURED
//   The shipped functions are extracted from the shipped file and RUN with a
//   stubbed transport and a recording DOM, so this is behaviour and not a
//   spelling check. The placeholders are seeded from the shipped HTML, so a
//   case can prove the placeholder was REPLACED. Two controls guard the other
//   direction: a daemon that answers must not cry fault, and a turn that
//   really failed must keep its own copy.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../', import.meta.url));
const read = (p) => fs.readFileSync(path.join(REPO, p), 'utf8');
const SRC = read('src/ui/desktop/app.js');
const HTML = read('src/ui/desktop/index.html');

const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

function block(source, re) {
  const lines = source.split(/\r?\n/);
  const start = lines.findIndex((l) => re.test(l));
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
  return taken.join('\n').replace(/^export\s+/, '');
}
const fn = (name) => block(SRC, new RegExp('^(export\\s+)?(async\\s+)?function\\s+' + name + '\\s*\\('));
const cst = (name) => block(SRC, new RegExp('^const\\s+' + name + '\\s*=\\s*\\{'));
const line = (name) => SRC.split(/\r?\n/).find((l) => l.startsWith('const ' + name + ' = ')) || '';

const PIECES = {
  MAP: line('MAP'),
  escapeText: line('escapeText'),
  esc: line('esc'),
  VIEW: cst('VIEW'),
  CHIP: cst('CHIP'),
  S: cst('S'),
  fault: fn('fault'),
  note: fn('note'),
  setEngine: fn('setEngine'),
  setEngineLamp: fn('setEngineLamp'),
  setEngineCardAnswered: fn('setEngineCardAnswered'),
  setState: fn('setState'),
  applyPresence: fn('applyPresence'),
  resolveFace: fn('resolveFace'),
  setHistState: fn('setHistState'),
  setBusy: fn('setBusy'),
  preload: fn('preload'),
  paintOffline: fn('paintOffline'),
  start: fn('start'),
  recover: fn('recover'),
  showPair: fn('showPair'),
};

const BODY = Object.keys(PIECES).map((k) => PIECES[k]).join('\n');

// The placeholder the operator sees at load comes from the shipped markup, so
// the recording DOM starts from the real bytes rather than from an empty node.
function seed(id) {
  const m = HTML.match(new RegExp('id="' + id + '"[^>]*>([^<]*)<'));
  return m ? m[1] : '';
}

function node(tag) {
  return {
    tagName: String(tag || 'div').toUpperCase(),
    children: [],
    _text: '',
    innerHTML: '',
    hidden: false,
    className: '',
    dataset: {},
    style: { cssText: '', setProperty() {} },
    attrs: {},
    disabled: false,
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    setAttribute(k, v) { this.attrs[k] = String(v); },
    getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; },
    appendChild(child) { this.children.push(child); return child; },
    append(...kids) { for (const kid of kids) this.children.push(kid); },
    replaceChildren(...kids) { this.children = [...kids]; this.innerHTML = ''; this._text = ''; },
    addEventListener() {},
    removeEventListener() {},
    querySelector() { return null; },
    querySelectorAll() { return []; },
    closest() { return null; },
    focus() {},
    scrollIntoView() {},
    remove() {},
    after() {},
    get lastChild() { return this.children[this.children.length - 1] || null; },
    get textContent() { return this._text; },
    set textContent(v) { this._text = String(v == null ? '' : v); },
  };
}

// What a reader can actually see: text nodes plus markup with its tags removed.
function visible(n) {
  if (!n) return '';
  const parts = [String(n._text || ''), String(n.innerHTML || '').replace(/<[^>]*>/g, ' ')];
  for (const child of n.children || []) parts.push(visible(child));
  return parts.filter(Boolean).join(' ');
}

function surface(el) {
  return [
    visible(el.stateNote), visible(el.col), visible(el.ecModel), visible(el.ecDetail),
    visible(el.rail), visible(el.histCount), visible(el.orbSub), visible(el.orbName),
    visible(el.orbState), visible(el.engText),
  ].filter(Boolean).join(' | ');
}

// The real page asks the origin it was served from. The isolated daemon in the
// walkthrough was on 8799, so a hardcoded 8741 is a lie the contract must catch.
const ORIGIN = 'http://127.0.0.1:8799';

function makeRunner(sessionImpl) {
  const ids = ['orb', 'orb-state', 'orb-name', 'orb-sub', 'st-idle', 'st-work', 'st-think',
    'st-done', 'st-error', 'pslot', 'heart', 'beat-src', 'state-act', 'presence-tag',
    'presence-word', 'hist-count', 'rail-sess', 'rail', 'state-note', 'eng', 'eng-text',
    'ec-model', 'ec-detail', 'ec-dot', 'engine-card', 'composer', 'send', 'hint', 'message',
    'mode-instant', 'mode-thinking', 'new-thread', 'col', 'scroll', 'pair', 'pair-state',
    'pair-where', 'trace-list', 'trace-count', 'foot-mode'];
  const byId = new Map();
  for (const id of ids) {
    const n = node();
    n.selector = id;
    byId.set(id, n);
  }
  const el = {};
  const NAMES = {
    orb: 'orb', orbState: 'orb-state', orbName: 'orb-name', orbSub: 'orb-sub',
    stIdle: 'st-idle', stWork: 'st-work', stThink: 'st-think', stDone: 'st-done',
    stError: 'st-error', cluster: 'pslot', heart: 'heart', beatSrc: 'beat-src',
    stateAct: 'state-act', presenceTag: 'presence-tag', presenceWord: 'presence-word',
    histCount: 'hist-count', railSess: 'rail-sess', rail: 'rail', stateNote: 'state-note',
    eng: 'eng', engText: 'eng-text', ecModel: 'ec-model', ecDetail: 'ec-detail',
    ecDot: 'ec-dot', engineCard: 'engine-card', composer: 'composer', send: 'send',
    hint: 'hint', message: 'message', modeInstant: 'mode-instant',
    modeThinking: 'mode-thinking', newThread: 'new-thread', col: 'col', scroll: 'scroll',
  };
  for (const key of Object.keys(NAMES)) el[key] = byId.get(NAMES[key]);
  el.histCount.textContent = seed('hist-count');
  el.ecModel.textContent = seed('ec-model');
  el.railSess.textContent = seed('rail-sess');
  const pairWhere = byId.get('pair-where');
  pairWhere.textContent = seed('pair-where');

  const $ = (id) => {
    if (!byId.has(id)) { const n = node(); n.selector = id; byId.set(id, n); }
    return byId.get(id);
  };
  const document = {
    createElement: (tag) => node(tag),
    getElementById: (id) => $(id),
    body: node('body'),
    readyState: 'complete',
    addEventListener() {},
    removeEventListener() {},
  };
  const location = { origin: ORIGIN, host: '127.0.0.1:8799', href: ORIGIN + '/' };
  const timers = { intervals: [], cleared: [], timeouts: [] };
  const calls = { boot: 0, refreshEngine: 0, session: 0 };
  const api = {
    session: async () => { calls.session += 1; return await sessionImpl(calls.session); },
  };
  const setInterval = (f, ms) => { const id = 'i' + (timers.intervals.length + 1); timers.intervals.push({ id, f, ms }); return id; };
  const clearInterval = (id) => { timers.cleared.push(id); };
  const setTimeout = (f, ms) => { timers.timeouts.push({ f, ms }); return 't' + timers.timeouts.length; };
  const clearTimeout = () => {};

  const factory = new AsyncFunction(
    'el', '$', 'document', 'location', 'api', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout',
    'renderHistory', 'refreshEngine', 'boot', 'connectEvents', 'dayDivider', 'applyTurn', 'setEnginePreference',
    BODY + '\nreturn { S: S, el: el, start: start, recover: recover, showPair: showPair, setState: setState, resolveFace: resolveFace, fault: fault };',
  );
  return {
    el, $, document, location, timers, calls, api,
    async build() {
      return await factory(el, $, document, location, api, setInterval, clearInterval, setTimeout, clearTimeout,
        () => {}, () => { calls.refreshEngine += 1; }, () => { calls.boot += 1; },
        () => null, () => {}, () => {}, () => {});
    },
  };
}

const dead = (calls) => { throw Object.assign(new Error('DAEMON_UNREACHABLE'), { code: 'DAEMON_UNREACHABLE', path: '/api/session' }); };
const alive = () => ({ body: { authenticated: true, csrf: 'csrf-token' }, ms: 1 });

test('the shipped pieces were found', () => {
  for (const name of Object.keys(PIECES)) {
    assert.ok(PIECES[name].length > 0, 'the contract must run the real ' + name);
  }
});

test('the shipped markup really does ship the placeholders', () => {
  assert.equal(seed('hist-count'), 'CONNECTING', 'the rail placeholder is the one the operator sees');
  assert.equal(seed('ec-model'), 'checking', 'the engine card placeholder is the one the operator sees');
  assert.ok(HTML.includes('id="pair-where"'), 'the pair panel must carry the origin line it is given');
});

test('a dead daemon names the route that proved it', async () => {
  const r = makeRunner(dead);
  const m = await r.build();
  let thrown = null;
  try { await m.start(); } catch (e) { thrown = e; }
  assert.equal(thrown, null, 'the offline path must not throw: ' + (thrown && thrown.message));
  const text = surface(r.el);
  assert.ok(text.includes('/api/session'), 'the render must name the route it could not read, got: ' + text);
});

test('a dead daemon never claims a turn closed', async () => {
  const r = makeRunner(dead);
  const m = await r.build();
  try { await m.start(); } catch { /* the assertions below judge the render */ }
  const text = surface(r.el);
  assert.equal(text.includes('The turn closed with a failure'), false, 'no turn was sent, so none closed: ' + text);
  assert.ok(text.includes('No turn was sent'), 'the render must say no turn was sent, got: ' + text);
});

test('a dead daemon names the origin it asked, never a hardcoded port', async () => {
  const r = makeRunner(dead);
  const m = await r.build();
  try { await m.start(); } catch { /* the assertions below judge the render */ }
  const text = surface(r.el);
  assert.ok(text.includes('127.0.0.1:8799'), 'the render must name the origin it asked, got: ' + text);
  assert.equal(text.includes('8741'), false, 'a hardcoded production port is a lie: ' + text);
});

test('a dead daemon leaves no CONNECTING placeholder on the rail', async () => {
  const r = makeRunner(dead);
  const m = await r.build();
  try { await m.start(); } catch { /* the assertions below judge the render */ }
  assert.equal(visible(r.el.histCount).includes('CONNECTING'), false, 'the rail must not keep its placeholder');
  assert.ok(visible(r.el.histCount).length > 0, 'the rail must say something true');
});

test('a dead daemon leaves no checking placeholder on the engine card', async () => {
  const r = makeRunner(dead);
  const m = await r.build();
  try { await m.start(); } catch { /* the assertions below judge the render */ }
  assert.equal(visible(r.el.ecModel).includes('checking'), false, 'the engine card must not keep its placeholder');
  assert.ok(visible(r.el.ecModel).length > 0, 'the engine card must say something true');
});

test('a dead daemon does not leave the thread empty', async () => {
  const r = makeRunner(dead);
  const m = await r.build();
  try { await m.start(); } catch { /* the assertions below judge the render */ }
  const thread = visible(r.el.col);
  assert.ok(thread.trim().length > 0, 'the thread must carry a fault card, not an empty column');
  assert.ok(thread.includes('/api/session'), 'the fault card must name the route, got: ' + thread);
});

test('CONTROL a daemon that answers does not cry fault', async () => {
  const r = makeRunner(alive);
  const m = await r.build();
  let thrown = null;
  try { await m.start(); } catch (e) { thrown = e; }
  assert.equal(thrown, null, 'the live path must not throw: ' + (thrown && thrown.message));
  const text = surface(r.el);
  assert.equal(text.includes('did not answer'), false, 'a daemon that answered must not be called dead: ' + text);
  assert.equal(visible(r.el.histCount).includes('NO DAEMON'), false, 'the rail must not claim the daemon is down');
  assert.equal(r.calls.boot, 1, 'the live path must boot the thread');
  assert.equal(r.calls.refreshEngine, 1, 'the live path must probe the engine');
});

test('CONTROL a turn that really failed keeps its own copy', async () => {
  const r = makeRunner(alive);
  const m = await r.build();
  m.setState('fault');
  assert.ok(visible(r.el.orbSub).includes('The turn closed with a failure'), 'the fault copy must survive');
});

test('a recovered daemon stops polling and renders the thread once', async () => {
  const r = makeRunner((n) => (n === 1 ? dead(n) : alive(n)));
  const m = await r.build();
  try { await m.start(); } catch { /* the offline branch is judged above */ }
  assert.equal(r.timers.intervals.length, 1, 'the offline branch must arm exactly one retry');
  const armed = r.timers.intervals[0].id;
  await m.recover();
  assert.ok(r.timers.cleared.includes(armed), 'recovery must clear the retry it armed');
  assert.equal(m.S.recoverTimer, null, 'the retry handle must be dropped');
  assert.equal(r.calls.boot, 1, 'recovery must render the thread exactly once');
  const before = r.calls.session;
  await m.recover();
  assert.equal(r.calls.session, before, 'a recovered daemon must not keep polling');
  assert.equal(r.calls.boot, 1, 'a recovered daemon must not re-render the thread');
});

test('the pair panel names the origin it asked, never a hardcoded port', async () => {
  const r = makeRunner(alive);
  const m = await r.build();
  m.showPair();
  const where = visible(r.$('pair-where'));
  assert.ok(where.includes('127.0.0.1:8799'), 'the pair panel must name the origin, got: ' + where);
  assert.equal(where.includes('8741'), false, 'a hardcoded production port is a lie: ' + where);
});
