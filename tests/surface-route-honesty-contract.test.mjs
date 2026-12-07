// THE SURFACE ROUTE-HONESTY CONTRACT - SECOND BATCH.
//
// The ten-surface fault-injection walkthrough measured 164 reviews. The first
// batch closed the two stream-loss lies and the circuit unreadable-route law.
// This batch closes the remaining 36 rows, all of one kind: a surface that could
// not read a route rendered a failure word, or a weak word, or nothing at all -
// and never named the route it could not read.
//
// THE LAW
//   When a route cannot be read, the render names that route. It does not
//   present a state nobody reported (NOTHING, UNKNOWN, UNVERIFIED, NONE,
//   NOT READ) and it does not stay silent.
//
// HOW THIS IS MEASURED
//   The shipped functions are extracted from the shipped files and RUN with a
//   stubbed transport and a recording DOM, so this is behaviour and not a
//   spelling check. Every group carries a control case: when the route answers,
//   the surface must NOT cry fault - a surface that always names a route is as
//   dishonest as one that never does.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../', import.meta.url));
const read = (p) => fs.readFileSync(path.join(REPO, p), 'utf8');

const DECK = read('src/ui/app.js');
const HTTP = read('src/ui/http-client.js');
const DCHAT = read('src/ui/desktop/app.js');
const DCLOUD = read('src/ui/desktop/cloud.js');
const CCHAT = read('src/ui/constellation/cipher-chat.js');
const CRES = read('src/ui/constellation/cipher-resources.js');
const CSHELL = read('src/ui/constellation/cipher-shell.js');
const CPEND = read('src/ui/constellation/cipher-pending.js');
const PAIR = read('src/ui/nextgen/pair.js');
const CIRCUIT = read('src/ui/circuit/app.js');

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
    const text = taken.join('\n');
    return text.replace(/^export\s+/, '');
  });
}

function declaration(source, name) {
  const line = source.split(/\r?\n/).find((l) => l.startsWith('const ' + name + ' = '));
  return line || '';
}

// A recording DOM node: enough of the real interface for the shipped code to
// write into it, and every visible string is kept for the assertions.
function node(tag = 'div') {
  const n = {
    tagName: String(tag).toUpperCase(),
    children: [],
    _text: '',
    innerHTML: '',
    hidden: false,
    className: '',
    dataset: {},
    style: { cssText: '' },
    attrs: {},
    disabled: false,
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    setAttribute(k, v) { this.attrs[k] = String(v); },
    getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; },
    removeAttribute(k) { delete this.attrs[k]; },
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
  return n;
}

// What a reader can actually see: text nodes plus markup with its tags removed.
function visible(n) {
  if (!n) return '';
  const parts = [String(n._text || ''), String(n.innerHTML || '').replace(/<[^>]*>/g, ' ')];
  for (const child of n.children || []) parts.push(visible(child));
  return parts.filter(Boolean).join(' ');
}

function recordingQuery() {
  const nodes = [];
  const bySelector = new Map();
  const $ = (selector) => {
    if (!bySelector.has(selector)) {
      const n = node();
      n.selector = selector;
      nodes.push(n);
      bySelector.set(selector, n);
    }
    return bySelector.get(selector);
  };
  return { $, nodes, text: () => nodes.map(visible).join(' ') };
}

function fault(code, route) {
  const e = new Error(code);
  e.code = code;
  e.path = route;
  e.route = route;
  return e;
}

/* ------------------------------------------------- the shared HTTP client */

const [FETCH_JSON] = extract(HTTP, 'fetchJson');

function runFetchJson(fetchStub, route) {
  const factory = new AsyncFunction(
    'fetch', 'AbortController', 'setTimeout', 'clearTimeout', 'route',
    FETCH_JSON + '\nreturn await fetchJson(route);',
  );
  return factory(fetchStub, AbortController, () => 0, () => {}, route);
}

test('the shared client was found', () => {
  assert.ok(FETCH_JSON.includes('async function fetchJson('), 'the contract must run the real client');
});

test('a transport failure carries the route it could not read', async () => {
  await assert.rejects(
    () => runFetchJson(async () => { throw new Error('Failed to fetch'); }, '/api/projects'),
    (error) => {
      assert.equal(error.route, '/api/projects', 'a failed read must be able to name its route');
      return true;
    },
  );
});

test('a refused read carries the route it could not read', async () => {
  const stub = async () => ({ ok: false, json: async () => ({ error: 'HTTP_500' }) });
  await assert.rejects(
    () => runFetchJson(stub, '/api/memory'),
    (error) => {
      assert.equal(error.route, '/api/memory');
      assert.equal(error.message, 'HTTP_500', 'the refusal code must survive');
      return true;
    },
  );
});

test('control: a read that answers returns its data and raises nothing', async () => {
  const stub = async () => ({ ok: true, json: async () => ({ ok: true, records: [] }) });
  const data = await runFetchJson(stub, '/api/memory');
  assert.deepEqual(data, { ok: true, records: [] });
});

/* ------------------------------------------------------- the deck panels */

const [OPEN_SURFACE, PANE_REASON, DECK_ESC] = extract(DECK, 'openSurface', 'paneReason', 'esc');

async function runOpenSurface(loader) {
  const dom = recordingQuery();
  const body = dom.$('#panel-body');
  const factory = new AsyncFunction(
    'LOADERS', '$', 'bindPanelActions',
    PANE_REASON + '\n' + DECK_ESC + '\n' + OPEN_SURFACE + '\nreturn await openSurface(\'projects\');',
  );
  await factory({ projects: loader }, dom.$, () => {}, );
  return { body, text: visible(body) };
}

test('the deck panel opener was found', () => {
  assert.ok(OPEN_SURFACE.includes('async function openSurface('), 'the contract must run the real opener');
});

test('a deck panel that could not read its route names that route', async () => {
  const { text } = await runOpenSurface(async () => {
    const e = new Error('Failed to fetch');
    e.route = '/api/projects';
    throw e;
  });
  assert.ok(text.includes('/api/projects'), 'the panel must name the route it could not read, got: ' + text);
});

test('a deck panel that failed for no route does not invent one', async () => {
  const { text } = await runOpenSurface(async () => { throw new Error('panel exploded'); });
  assert.ok(!text.includes('undefined'), 'a missing route must never render as undefined: ' + text);
  assert.ok(text.includes('panel exploded'), 'the real reason must survive');
});

test('control: a deck panel that reads its route renders the panel', async () => {
  const { text } = await runOpenSurface(async () => '<div class="group">PROJECTS PANEL OK</div>');
  assert.ok(text.includes('PROJECTS PANEL OK'));
  assert.ok(!/could not read/i.test(text), 'a healthy panel must not cry fault: ' + text);
});

/* --------------------------------------------------------- the deck stream */

const [DECK_CONNECT, DECK_SETLINK, DECK_SAY] = extract(DECK, 'connect', 'setLink', 'say');

test('the deck names the stream it lost', async () => {
  assert.ok(DECK_CONNECT.includes('function connect('), 'the contract must run the real connector');
  const dom = recordingQuery();
  const said = [];
  const states = [];
  let created = null;
  class FakeEventSource {
    constructor(url) { this.url = url; this.listeners = {}; created = this; }
    addEventListener(type, fn) { this.listeners[type] = fn; }
    close() {}
  }
  const documentStub = { createElement: (tag) => node(tag) };
  const factory = new AsyncFunction(
    'EventSource', '$', 'document', 'setState', 'jget', 'setTimeout', 'appendLive',
    'appendTraceEvent', 'ensureLiveTracePanel', 'openDeck', 'orb', 'droidToOrb',
    'let es = null; let accessEnded = false; let linkUp = false; let sending = false;'
      + '\n' + DECK_SAY + '\n' + DECK_SETLINK + '\n' + DECK_CONNECT
      + '\nreturn connect();',
  );
  factory(
    FakeEventSource, dom.$, documentStub,
    (name, detail) => states.push(String(name) + ' ' + String(detail == null ? '' : detail)),
    async () => { throw new Error('Failed to fetch'); },
    () => 0,
    () => {}, () => {}, () => {}, () => {},
    { setState() {}, setVoice() {}, pulse() {} },
    (s) => String(s || 'idle'),
  );
  assert.ok(created, 'connect must open a stream');
  const handler = created.onerror || created.listeners.error;
  assert.ok(typeof handler === 'function', 'the connector must handle a lost stream');
  await handler();
  const all = dom.text() + ' ' + said.join(' ') + ' ' + states.join(' ');
  assert.ok(all.includes('/api/events'), 'a lost stream must name the stream it lost, got: ' + all);
});

/* ---------------------------------------------------------- desktop chat */

const [DCHAT_BOOT, DCHAT_ENGINE, DCHAT_ENGINE_ANSWERED, DCHAT_ENGINE_FILE, DCHAT_PRELOAD, DCHAT_SHOWPAIR, DCHAT_EVENTS] =
  extract(DCHAT, 'boot', 'refreshEngine', 'engineAnswered', 'engineFile', 'preload', 'showPair', 'connectEvents');

async function runDesktopBoot(historyResult, turnResult) {
  const notes = [];
  const api = {
    history: async () => { if (historyResult instanceof Error) throw historyResult; return { body: historyResult, ms: 1 }; },
    turn: async () => { if (turnResult instanceof Error) throw turnResult; return { body: turnResult, ms: 1 }; },
  };
  const factory = new AsyncFunction(
    'S', 'el', 'api', 'note', 'setHistState', 'renderHistory', 'setBusy', 'showPair', 'hidePair',
    'dayDivider', 'connectEvents', 'applyTurn', 'setState',
    DCHAT_BOOT + '\nreturn await boot();',
  );
  await factory(
    { csrf: 'csrf', paired: true },
    { col: node() },
    api,
    (text) => notes.push(String(text)),
    () => {},
    () => {},
    () => {}, () => {}, () => {}, () => {}, () => {}, () => {}, () => {},
  );
  return notes.join(' | ');
}

test('the desktop chat boot was found', () => {
  assert.ok(DCHAT_BOOT.includes('async function boot('), 'the contract must run the real boot');
});

test('desktop chat names the history route it could not read', async () => {
  const text = await runDesktopBoot(fault('HTTP_500', '/api/chat/history?limit=20'), { live: false });
  assert.ok(text.includes('/api/chat/history'), 'the failure must name the route, got: ' + text);
});

test('desktop chat names the turn route it could not read', async () => {
  const text = await runDesktopBoot({ turns: [] }, fault('HTTP_500', '/api/turn'));
  assert.ok(text.includes('/api/turn'), 'the failure must name the route, got: ' + text);
});

test('control: desktop chat says nothing about unreadable routes when both answer', async () => {
  const text = await runDesktopBoot({ turns: [] }, { live: false });
  assert.ok(!text.includes('/api/chat/history'), 'a healthy boot must not cry fault: ' + text);
  assert.ok(!text.includes('/api/turn'), 'a healthy boot must not cry fault: ' + text);
});

async function runDesktopEngine(engineResult) {
  const el = { ecModel: node(), ecDetail: node(), engineCard: node(), ecDot: node() };
  const factory = new AsyncFunction(
    'S', 'el', 'api', 'setEngine', 'setEngineLamp', 'setEngineCardAnswered', 'resolveFace',
    DCHAT_ENGINE_ANSWERED + '\n' + DCHAT_ENGINE_FILE + '\n' + DCHAT_ENGINE + '\nreturn await refreshEngine();',
  );
  await factory(
    { csrf: 'csrf' },
    el,
    { engine: async () => { if (engineResult instanceof Error) throw engineResult; return { body: engineResult, ms: 1 }; } },
    () => {}, () => {}, () => {}, () => {},
  );
  return visible(el.ecModel) + ' ' + visible(el.ecDetail);
}

test('desktop chat names the engine route when the probe fails', async () => {
  const text = await runDesktopEngine(fault('HTTP_500', '/api/engine'));
  assert.ok(text.includes('/api/engine'), 'the card must name the route it could not read, got: ' + text);
  assert.ok(!/no model loaded/i.test(text), 'an unreadable route is not a machine with no model: ' + text);
});

test('control: the engine card reports the engine when the route answers', async () => {
  const text = await runDesktopEngine({ provider: 'local', ready: true, build_id_observed: 'build-1' });
  assert.ok(text.includes('build-1'), 'a healthy probe must show the observed build: ' + text);
  assert.ok(!text.includes('/api/engine'), 'a healthy probe must not cry fault: ' + text);
});

async function runDesktopSession(sessionResult) {
  const dom = recordingQuery();
  const notes = [];
  const states = [];
  const factory = new AsyncFunction(
    'S', 'api', '$', 'el', 'note', 'setEngine', 'setState', 'setBusy',
    DCHAT_PRELOAD + '\n' + DCHAT_SHOWPAIR + '\nreturn await preload();',
  );
  const reach = await factory(
    { csrf: null, paired: false },
    { session: async () => { if (sessionResult instanceof Error) throw sessionResult; return { body: sessionResult, ms: 1 }; } },
    dom.$,
    { col: node() },
    (text) => notes.push(String(text)),
    () => {},
    (name, detail) => states.push(String(name) + ' ' + String(detail == null ? '' : detail)),
    () => {},
  );
  const pairFactory = new AsyncFunction(
    'S', 'api', '$', 'el', 'note', 'setEngine', 'setState', 'setBusy',
    DCHAT_PRELOAD + '\n' + DCHAT_SHOWPAIR + '\nreturn showPair();',
  );
  pairFactory(
    { csrf: null, paired: false },
    { session: async () => { if (sessionResult instanceof Error) throw sessionResult; return { body: sessionResult, ms: 1 }; } },
    dom.$,
    { col: node() },
    (text) => notes.push(String(text)),
    () => {},
    (name, detail) => states.push(String(name) + ' ' + String(detail == null ? '' : detail)),
    () => {},
  );
  return { reach, text: dom.text() + ' ' + notes.join(' ') + ' ' + states.join(' ') };
}

test('desktop chat names the session route when the daemon cannot be reached', async () => {
  const { reach, text } = await runDesktopSession(fault('DAEMON_UNREACHABLE', '/api/session'));
  assert.equal(reach, 'offline');
  assert.ok(text.includes('/api/session'), 'the fault must name the route, got: ' + text);
});

test('desktop chat names the session route when no session is granted', async () => {
  const { reach, text } = await runDesktopSession({ authenticated: false });
  assert.equal(reach, 'unpaired');
  assert.ok(text.includes('/api/session'), 'the refusal must name the route, got: ' + text);
});

test('desktop chat names the stream it lost', async () => {
  assert.ok(DCHAT_EVENTS.includes('function connectEvents('), 'the contract must run the real connector');
  const el = { streamChip: node(), streamText: node() };
  let created = null;
  class FakeEventSource {
    constructor(url) { this.url = url; this.listeners = {}; created = this; }
    addEventListener(type, fn) { this.listeners[type] = fn; }
    close() {}
  }
  const factory = new AsyncFunction(
    'EventSource', 'S', 'el', 'pushTrace', 'applyTurn',
    DCHAT_EVENTS + '\nreturn connectEvents();',
  );
  factory(FakeEventSource, { es: null }, el, () => {}, () => {});
  assert.ok(created, 'connectEvents must open a stream');
  const handler = created.listeners.error;
  assert.ok(typeof handler === 'function', 'the connector must handle a lost stream');
  await handler({});
  assert.ok(visible(el.streamText).includes('/api/events'),
    'the stream chip must name the stream it lost, got: ' + visible(el.streamText));
});

/* --------------------------------------------------------- desktop cloud */

const [DCLOUD_REFRESH, DCLOUD_BOOT] = extract(DCLOUD, 'refresh', 'boot');

async function runCloudRefresh(result) {
  const notes = [];
  const el = { routeText: node(), routeChip: node(), note: node() };
  const factory = new AsyncFunction(
    'call', 'renderState', 'note', 'el',
    DCLOUD_REFRESH + '\nreturn await refresh();',
  );
  await factory(
    async () => { if (result instanceof Error) throw result; return result; },
    () => {},
    (text) => { notes.push(String(text)); el.note.textContent = String(text); },
    el,
  );
  return visible(el.routeText) + ' ' + visible(el.note) + ' ' + notes.join(' ');
}

test('the cloud surface was found', () => {
  assert.ok(DCLOUD_REFRESH.includes('async function refresh('), 'the contract must run the real refresh');
  assert.ok(DCLOUD_BOOT.includes('async function boot('), 'the contract must run the real boot');
});

test('the cloud surface names the projection route it could not read', async () => {
  const text = await runCloudRefresh(fault('HTTP_500', '/api/cloud/state'));
  assert.ok(text.includes('/api/cloud/state'), 'the page must name the route, got: ' + text);
});

test('control: the cloud surface reports no fault when the projection answers', async () => {
  const text = await runCloudRefresh({ ok: true });
  assert.ok(!text.includes('/api/cloud/state'), 'a healthy projection must not cry fault: ' + text);
});

async function runCloudBoot(sessionResult) {
  const notes = [];
  const el = { routeText: node(), routeChip: node(), note: node() };
  let refreshed = 0;
  const factory = new AsyncFunction(
    'call', 'S', 'note', 'el', 'refresh', 'setInterval',
    DCLOUD_BOOT + '\nreturn await boot();',
  );
  await factory(
    async () => { if (sessionResult instanceof Error) throw sessionResult; return sessionResult; },
    { csrf: null },
    (text) => { notes.push(String(text)); el.note.textContent = String(text); },
    el,
    async () => { refreshed += 1; },
    () => 0,
  );
  return { refreshed, text: visible(el.routeText) + ' ' + visible(el.note) + ' ' + notes.join(' ') };
}

test('the cloud surface names the session route it could not read', async () => {
  const { refreshed, text } = await runCloudBoot(fault('HTTP_500', '/api/session'));
  assert.equal(refreshed, 0, 'no projection may be read without a session');
  assert.ok(text.includes('/api/session'), 'the page must name the route, got: ' + text);
});

test('control: the cloud surface reads the projection when a session is granted', async () => {
  const { refreshed, text } = await runCloudBoot({ csrf: 'csrf' });
  assert.equal(refreshed, 1);
  assert.ok(!text.includes('/api/session'), 'a healthy session must not cry fault: ' + text);
});

/* ---------------------------------------------------------- constellation */

const [C_HISTORY, C_STATE, C_EXTRACT_MODEL, C_THINKING, C_SESSION] =
  extract(CCHAT, 'loadHistory', 'loadState', 'extractModel', 'refreshThinking', 'connectSession');

async function runConstellationHistory(result) {
  const rows = [];
  const factory = new AsyncFunction(
    'jget', 'thread', 'addSystemRow', 'formatHistoryTurn', 'scrollBottom', 'log',
    'let pinned = true;'
      + '\n' + C_HISTORY + '\nreturn await loadHistory();',
  );
  await factory(
    async () => { if (result instanceof Error) throw result; return result; },
    node(),
    (text) => rows.push(String(text)),
    () => {},
    () => {},
    () => {},
  );
  return rows.join(' | ');
}

test('constellation names the history route it could not read', async () => {
  const text = await runConstellationHistory(fault('HTTP_500', '/api/chat/history?limit=30'));
  assert.ok(text.includes('/api/chat/history'), 'the row must name the route, got: ' + text);
});

test('control: constellation reports no fault when history answers', async () => {
  const text = await runConstellationHistory({ turns: [] });
  assert.ok(!text.includes('/api/chat/history'), 'a healthy read must not cry fault: ' + text);
});

async function runConstellationState(statusResult, engineResult) {
  const logs = [];
  const modelName = node();
  const dom = recordingQuery();
  const documentStub = new EventTarget();
  documentStub.createElement = (tag) => node(tag);
  documentStub.title = '';
  const factory = new AsyncFunction(
    'jget', 'document', '$', 'modelName', 'log',
    C_EXTRACT_MODEL + '\n' + C_STATE + '\nreturn await loadState();',
  );
  await factory(
    async (route) => {
      if (route === '/api/status') { if (statusResult instanceof Error) throw statusResult; return statusResult; }
      if (engineResult instanceof Error) throw engineResult;
      return engineResult;
    },
    documentStub,
    dom.$,
    modelName,
    (message, attention) => logs.push(String(message)),
  );
  return { logs: logs.join(' | '), model: visible(modelName) };
}

test('constellation names the status route it could not read', async () => {
  const { logs } = await runConstellationState(fault('HTTP_500', '/api/status'), { models: { loaded: { name: 'm' } } });
  assert.ok(logs.includes('/api/status'), 'the log must name the route, got: ' + logs);
});

test('constellation names the engine route instead of falling back to UNVERIFIED', async () => {
  const { model } = await runConstellationState({ name: 'cipher' }, fault('HTTP_500', '/api/engine'));
  assert.ok(model.includes('/api/engine'), 'the model pill must name the route, got: ' + model);
});

test('control: constellation shows the model when the engine route answers', async () => {
  const { logs, model } = await runConstellationState({ name: 'cipher' }, { models: { loaded: { name: 'gemma' } } });
  assert.ok(model.includes('gemma'), 'a healthy read must show the model: ' + model);
  assert.ok(!model.includes('/api/engine'), 'a healthy read must not cry fault: ' + model);
  assert.ok(!logs.includes('/api/status'), 'a healthy read must not cry fault: ' + logs);
});

async function runConstellationThinking(result) {
  const thinkButton = node();
  const thinkStatus = node();
  const factory = new AsyncFunction(
    'thinkButton', 'thinkStatus', 'jget',
    'let authorized = true; let busy = false;'
      + '\n' + C_THINKING + '\nreturn await refreshThinking();',
  );
  await factory(
    thinkButton,
    thinkStatus,
    async () => { if (result instanceof Error) throw result; return result; },
  );
  return visible(thinkButton) + ' ' + visible(thinkStatus);
}

test('constellation names the thinking route it could not read', async () => {
  const text = await runConstellationThinking(fault('HTTP_500', '/api/thinking'));
  assert.ok(text.includes('/api/thinking'), 'the control must name the route, got: ' + text);
});

test('control: constellation shows the thinking state when the route answers', async () => {
  const text = await runConstellationThinking({ enabled: true, available: true });
  assert.ok(!text.includes('/api/thinking'), 'a healthy read must not cry fault: ' + text);
});

async function runConstellationSession(result) {
  const connections = [];
  const rows = [];
  const logs = [];
  const factory = new AsyncFunction(
    'jget', 'setConnection', 'updateControls', 'setModelPickerCsrf', 'loadHistory',
    'loadState', 'refreshThinking', 'connectActivityStream', 'addSystemRow', 'log',
    'let authorized = false; let csrf = \'\';'
      + '\n' + C_SESSION + '\nreturn await connectSession();',
  );
  await factory(
    async () => { if (result instanceof Error) throw result; return result; },
    (message) => connections.push(String(message)),
    () => {}, () => {}, async () => {}, async () => {}, async () => {}, () => {},
    (text) => rows.push(String(text)),
    (message) => logs.push(String(message)),
  );
  return connections.join(' | ') + ' ' + rows.join(' | ') + ' ' + logs.join(' | ');
}

test('constellation names the session route it could not read', async () => {
  const text = await runConstellationSession(fault('HTTP_500', '/api/session'));
  assert.ok(text.includes('/api/session'), 'the surface must name the route, got: ' + text);
});

test('control: constellation reports no fault when the session answers', async () => {
  const text = await runConstellationSession({ authenticated: true, role: 'operator', csrf: 'csrf' });
  assert.ok(!text.includes('/api/session'), 'a healthy session must not cry fault: ' + text);
});

const [R_RESROW, R_DIAL, R_RENDER, R_LOAD] = extract(CRES, 'resRow', 'renderDial', 'renderResources', 'loadResources');

async function runResources(fetchStub) {
  const dom = recordingQuery();
  const factory = new AsyncFunction(
    'fetch', '$',
    R_RESROW + '\n' + R_DIAL + '\n' + R_RENDER + '\n' + R_LOAD + '\nreturn await loadResources();',
  );
  await factory(fetchStub, dom.$);
  return dom.text();
}

test('constellation names the device route when the read fails', async () => {
  const text = await runResources(async () => { throw new Error('Failed to fetch'); });
  assert.ok(text.includes('/api/device'), 'the panel must name the route, got: ' + text);
});

test('constellation names the device route when the daemon refuses', async () => {
  const text = await runResources(async () => ({ ok: false, status: 503, json: async () => ({}) }));
  assert.ok(text.includes('/api/device'), 'the panel must name the route, got: ' + text);
});

test('control: constellation shows the machine when the device route answers', async () => {
  const device = { host: 'workstation', mem: { used_pct: 40, free_gb: 8, total_gb: 16 }, cpu: { model: 'i7', cores: 6 }, loadavg: [1, 1, 1], disks: [], uptime_s: 60, platform: 'win32' };
  const text = await runResources(async () => ({ ok: true, status: 200, json: async () => device }));
  assert.ok(text.toUpperCase().includes('WORKSTATION'), 'a healthy read must show the host: ' + text);
  assert.ok(!text.includes('/api/device'), 'a healthy read must not cry fault: ' + text);
});

const [S_TASK, S_NORM, S_MEMORY] = extract(CSHELL, 'renderTask', 'normMemory', 'refreshMemory');

async function runShellTask(result) {
  const dom = recordingQuery();
  const displays = [];
  const factory = new AsyncFunction(
    '$', 'el', 'jget', 'display',
    S_TASK + '\nreturn await renderTask();',
  );
  await factory(
    dom.$,
    (tag, cls, text) => { const n = node(tag); n.className = cls || ''; n.textContent = text; return n; },
    async () => { if (result instanceof Error) throw result; return result; },
    (id, value) => displays.push(String(id) + '=' + String(value)),
  );
  return dom.text() + ' ' + displays.join(' ');
}

test('constellation names the task route it could not read', async () => {
  const text = await runShellTask(fault('HTTP_500', '/api/tasks'));
  assert.ok(text.includes('/api/tasks'), 'the ledger must name the route, got: ' + text);
});

test('control: constellation shows the ledger when the task route answers', async () => {
  const text = await runShellTask({ tasks: [] });
  assert.ok(!text.includes('/api/tasks'), 'a healthy read must not cry fault: ' + text);
});

async function runShellMemory(result) {
  const dom = recordingQuery();
  const displays = [];
  const factory = new AsyncFunction(
    '$', 'el', 'jget', 'display', 'buildLens',
    'let memoryRequest = 0, memoryItems = [], memoryLoaded = false, lensOpen = false;'
      + '\n' + S_NORM + '\n' + S_MEMORY + '\nreturn await refreshMemory();',
  );
  await factory(
    dom.$,
    (tag, cls, text) => { const n = node(tag); n.className = cls || ''; n.textContent = text; return n; },
    async () => { if (result instanceof Error) throw result; return result; },
    (id, value) => displays.push(String(id) + '=' + String(value)),
    () => {},
  );
  return dom.text() + ' ' + displays.join(' ');
}

test('constellation names the memory route it could not read', async () => {
  const text = await runShellMemory(fault('HTTP_500', '/api/memory'));
  assert.ok(text.includes('/api/memory'), 'the panel must name the route, got: ' + text);
});

test('control: constellation shows the records when the memory route answers', async () => {
  const text = await runShellMemory({ records: [] });
  assert.ok(!text.includes('/api/memory'), 'a healthy read must not cry fault: ' + text);
});

const [P_EL, P_RENDER, P_REFRESH] = extract(CPEND, 'el', 'renderPending', 'refreshPending');

async function runPending(result) {
  const dom = recordingQuery();
  const documentStub = { createElement: (tag) => node(tag) };
  const factory = new AsyncFunction(
    'apiGet', '$', '$$', 'document',
    'let current = [];'
      + '\n' + P_EL + '\n' + P_RENDER + '\n' + P_REFRESH + '\nreturn await refreshPending();',
  );
  await factory(
    async () => { if (result instanceof Error) throw result; return result; },
    dom.$,
    () => [],
    documentStub,
  );
  return dom.text();
}

test('constellation names the pending route instead of showing an empty queue', async () => {
  const text = await runPending(fault('HTTP_500', '/api/pending'));
  assert.ok(text.includes('/api/pending'), 'the panel must name the route, got: ' + text);
  assert.ok(!/NOTHING WAITING ON YOU/.test(text),
    'an unreadable queue is not an empty queue: ' + text);
});

test('control: constellation shows the empty queue when the route answers', async () => {
  const text = await runPending({ pending: [] });
  assert.ok(/NOTHING WAITING ON YOU/.test(text), 'an answered empty queue is genuinely empty: ' + text);
  assert.ok(!text.includes('/api/pending'), 'a healthy read must not cry fault: ' + text);
});

/* ------------------------------------------------------------ nextgen pair */

const [PAIR_STATE, PAIR_OFFER] = extract(PAIR, 'setState', 'loadOffer');

async function runPairOffer(fetchStub) {
  const dom = recordingQuery();
  const factory = new AsyncFunction(
    'fetch', '$',
    PAIR_STATE + '\n' + PAIR_OFFER + '\nreturn await loadOffer();',
  );
  await factory(fetchStub, dom.$);
  return dom.text();
}

test('the pairing page was found', () => {
  assert.ok(PAIR_OFFER.includes('async function loadOffer('), 'the contract must run the real page');
});

test('the pairing page names the offer route when the offer cannot be reached', async () => {
  const text = await runPairOffer(async (url) => {
    if (String(url).indexOf('/api/session') === 0) return { status: 200, json: async () => ({ csrf: 'TOKEN' }) };
    throw new Error('Failed to fetch');
  });
  assert.ok(text.includes('/api/pairing/offer'), 'the page must name the route, got: ' + text);
});

test('the pairing page names the offer route when pairing is unavailable', async () => {
  const text = await runPairOffer(async () => ({ status: 200, json: async () => ({ available: false, reason: 'PAIRING_UNAVAILABLE' }) }));
  assert.ok(text.includes('/api/pairing/offer'), 'the page must name the route, got: ' + text);
});

test('control: the pairing page shows the code when the offer answers', async () => {
  const text = await runPairOffer(async () => ({ status: 200, json: async () => ({ available: true, qr: 'data:image/png;base64,AA', address: '127.0.0.1:8741' }) }));
  assert.ok(/Code is live/i.test(text), 'a healthy offer must show the code: ' + text);
  assert.ok(!text.includes('/api/pairing/offer'), 'a healthy offer must not cry fault: ' + text);
});

/* --------------------------------------------------------- circuit schedule */

const [K_PAN, K_SCHEDULE] = extract(CIRCUIT, 'pan', 'viewSchedule');
const K_ESC = declaration(CIRCUIT, 'esc');
const K_TIERS = declaration(CIRCUIT, 'TIERS');

async function runSchedule(S) {
  const factory = new AsyncFunction(
    'S',
    K_ESC + '\n' + K_TIERS + '\n' + K_PAN + '\n' + K_SCHEDULE + '\nreturn viewSchedule();',
  );
  return await factory(S);
}

test('the circuit schedule lens was found', () => {
  assert.ok(K_SCHEDULE.includes('function viewSchedule('), 'the contract must run the real lens');
});

test('the schedule lens names the registry route it could not read', async () => {
  const out = await runSchedule({ registry: null, unreadable: ['/api/workshop/registry'] });
  assert.ok(out.includes('/api/workshop/registry'), 'the lens must name the route, got: ' + out.slice(0, 400));
  assert.ok(!/NO REGISTRY/.test(out), 'an unreadable registry is not an empty registry');
  assert.ok(!/>NONE</.test(out), 'an unreadable registry is not a registry with no categories');
});

test('control: the schedule lens renders the registry when it was read', async () => {
  const out = await runSchedule({
    registry: {
      entries: [{ name: 'alpha', status: 'READY', authority_tier: 0, capabilities: ['read'], category: 'core', kind: 'tool' }],
      categories: [{ id: 'core', ready: 1 }],
    },
    unreadable: [],
  });
  assert.ok(out.includes('CAPABILITIES'), 'a healthy registry must render: ' + out.slice(0, 400));
  assert.ok(!out.includes('/api/workshop/registry'), 'a healthy registry must not cry fault');
});
