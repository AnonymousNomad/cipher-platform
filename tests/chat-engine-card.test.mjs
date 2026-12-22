// The CHAT engine card is a READER of /api/engine.
//
// This test executes the REAL shipped app.js against a stub DOM and a stubbed
// same-origin fetch, then reads the three fields the operator reads on screen.
//
// It exists because the card once bound the transport envelope ({ body, ms })
// instead of the projection body. Every field it read was then undefined, so
// the card painted NOT READY / "no model loaded" / "build not observed" while a
// model was loaded and answering turns. No string-matching test can see that:
// only running the shipped file against a real route body can.
//
// No network. Every fetch is intercepted and the test asserts the exact set of
// same-origin routes the page asked for, so it can never reach 8741 or 8788.
import test from 'node:test';
import assert from 'node:assert/strict';

const APP = new URL('../src/ui/desktop/app.js', import.meta.url);
const realSetTimeout = globalThis.setTimeout;

class FakeElement {
  constructor(tag, id) {
    this.tagName = String(tag || 'div').toUpperCase();
    this.id = id || '';
    this.className = '';
    this.textContent = '';
    this.innerHTML = '';
    this.hidden = false;
    this.tabIndex = -1;
    this.value = '';
    this.dataset = {};
    this.children = [];
    this.attrs = {};
    this.listeners = [];
    this.style = { cssText: '', setProperty() {} };
    const set = new Set();
    this.classList = {
      add: (c) => { set.add(c); },
      remove: (c) => { set.delete(c); },
      contains: (c) => set.has(c),
      toggle: (c, on) => {
        const want = on === undefined ? !set.has(c) : Boolean(on);
        if (want) set.add(c); else set.delete(c);
        return want;
      },
    };
  }
  addEventListener(type, fn) { this.listeners.push({ type, fn }); }
  removeEventListener() {}
  dispatchEvent() { return true; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; }
  removeAttribute(k) { delete this.attrs[k]; }
  appendChild(node) { this.children.push(node); return node; }
  append(...nodes) { for (const n of nodes) this.children.push(n); }
  replaceChildren(...nodes) { this.children = nodes.slice(); }
  remove() {}
  querySelector() { return null; }
  querySelectorAll() { return []; }
  closest() { return null; }
  focus() {}
  blur() {}
  scrollTo() {}
  getBoundingClientRect() { return { top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 }; }
}

// The stub returns a node for EVERY id, where the real page returns null for a
// missing one. That is deliberate: this test is about what the card reads from
// the route, not about null-guards in the markup.
function makeWorld(engineAnswer) {
  const nodes = new Map();
  const document = {
    readyState: 'complete',
    body: new FakeElement('body'),
    documentElement: new FakeElement('html'),
    getElementById(id) {
      if (!nodes.has(id)) nodes.set(id, new FakeElement('div', id));
      return nodes.get(id);
    },
    createElement(tag) { return new FakeElement(tag); },
    createTextNode(text) { const n = new FakeElement('#text'); n.textContent = String(text); return n; },
    addEventListener() {},
    removeEventListener() {},
    querySelector() { return null; },
    querySelectorAll() { return []; },
  };
  const calls = [];
  const routes = {
    '/api/session': { authenticated: true, csrf: 'fixture-csrf' },
    '/api/chat/history': { turns: [] },
    '/api/turn': { live: false, phase: null, outcome: null },
  };
  const fetch = async (path) => {
    const p = String(path);
    calls.push(p);
    const key = p.split('?')[0];
    let status = 200;
    let text;
    if (key === '/api/engine') {
      const answer = typeof engineAnswer === 'function' ? engineAnswer() : engineAnswer;
      // __raw lets a test answer with a body that is not JSON at all.
      text = answer && typeof answer === 'object' && typeof answer.__raw === 'string'
        ? answer.__raw
        : JSON.stringify(answer);
    } else if (Object.prototype.hasOwnProperty.call(routes, key)) {
      text = JSON.stringify(routes[key]);
    } else {
      status = 404;
      text = JSON.stringify({ error: 'ROUTE_NOT_SERVED' });
    }
    return { ok: status >= 200 && status < 300, status, text: async () => text };
  };
  class EventSource {
    constructor(url) { this.url = url; }
    addEventListener() {}
    close() {}
  }
  return { nodes, document, fetch, EventSource, calls };
}

function readCard(world) {
  const get = (id) => {
    const node = world.nodes.get(id);
    return node ? String(node.textContent) : '';
  };
  return { badge: get('eng-text'), model: get('ec-model'), detail: get('ec-detail') };
}

async function bootCard(tag, engineAnswer, drive) {
  const world = makeWorld(engineAnswer);
  const saved = {
    document: globalThis.document,
    window: globalThis.window,
    fetch: globalThis.fetch,
    EventSource: globalThis.EventSource,
    setInterval: globalThis.setInterval,
    setTimeout: globalThis.setTimeout,
    clearTimeout: globalThis.clearTimeout,
  };
  globalThis.document = world.document;
  globalThis.window = {};
  globalThis.fetch = world.fetch;
  globalThis.EventSource = world.EventSource;
  globalThis.setInterval = () => 0;
  globalThis.setTimeout = () => 0;
  globalThis.clearTimeout = () => {};
  try {
    // A fresh module instance per scenario: the page keeps its state in module
    // scope, so one import cannot represent two different engines.
    await import(APP.href + '?card=' + encodeURIComponent(tag));
    // The page does not await its own bootstrap. Drain the real event loop
    // until the engine route has been read and the card has stopped changing.
    let previous = null;
    let stable = 0;
    for (let i = 0; i < 80; i += 1) {
      await new Promise((resolve) => realSetTimeout(resolve, 0));
      if (!world.calls.includes('/api/engine')) continue;
      const now = readCard(world);
      const key = now.badge + '|' + now.model + '|' + now.detail;
      if (now.badge && key === previous) {
        stable += 1;
        if (stable >= 2) break;
      } else {
        stable = 0;
        previous = key;
      }
    }
    // A drive runs while the stub world is still installed, because the module
    // resolves fetch and document from the globals at call time.
    if (drive) await drive({ world, seam: globalThis.window.__cipherFace });
  } finally {
    globalThis.document = saved.document;
    globalThis.window = saved.window;
    globalThis.fetch = saved.fetch;
    globalThis.EventSource = saved.EventSource;
    globalThis.setInterval = saved.setInterval;
    globalThis.setTimeout = saved.setTimeout;
    globalThis.clearTimeout = saved.clearTimeout;
  }
  return { world, card: readCard(world) };
}

const SYSTEM_LOADED = {
  engine: {
    model: 'LFM3-Omni-2B-Q4_K_M.gguf',
    model_loaded: true,
    session_phase: 'READY',
    build_id: 'FIXTURE-BUILD-ID',
    arch_family: 'lfm3',
  },
  config: { model_path: 'E:/models/LFM3-Omni-2B-Q4_K_M.gguf' },
};

// The shape /api/engine actually returns: providerHealth spread into the route
// body, plus the supervisor and the turn liveness the face needs.
const READY = {
  ok: true,
  reachable: true,
  probe_timeout: false,
  provider: 'covert-engine',
  provider_authorized: 'covert-engine',
  identity_source: 'engine /v1/system',
  build_id_observed: 'FIXTURE-BUILD-ID',
  build_id_expected: 'FIXTURE-BUILD-ID',
  identity_mismatch: false,
  ready: true,
  evaluated: true,
  busy: false,
  stale: false,
  stale_age_ms: null,
  certified: true,
  reason: null,
  system: SYSTEM_LOADED,
  supervisor: { running: true },
  turns: { live: false, phase: null },
};

// A probe that aborted while a turn was live: nothing was evaluated, and the
// last real observation is retained with its age.
const BUSY = Object.assign({}, READY, {
  reachable: false,
  probe_timeout: true,
  ready: false,
  certified: false,
  evaluated: false,
  busy: true,
  stale: true,
  stale_age_ms: 4200,
  reason: 'ENGINE_BUSY_PROBE_TIMEOUT',
});

const UNREACHABLE = Object.assign({}, READY, {
  reachable: false,
  probe_timeout: false,
  ready: false,
  certified: false,
  evaluated: true,
  busy: false,
  stale: false,
  stale_age_ms: null,
  build_id_observed: null,
  reason: 'ECONNREFUSED',
  system: {},
});

const NO_MODEL = Object.assign({}, READY, {
  ready: false,
  certified: false,
  reason: 'MODEL_NOT_LOADED',
  system: {
    engine: { model_loaded: false, session_phase: null, build_id: 'FIXTURE-BUILD-ID' },
    config: {},
  },
});

test('CHAT engine card: a loaded, ready engine reads READY with the observed model and build', async () => {
  const { world, card } = await bootCard('ready', READY);
  assert.equal(card.badge, 'READY');
  assert.equal(card.model, 'LFM3-Omni-2B-Q4_K_M.gguf');
  assert.ok(card.detail.includes('FIXTURE-BUILD-ID'), 'the observed build must be named: ' + card.detail);
  assert.equal(card.detail.includes('build not observed'), false);
  // No egress, and no second engine probe: the page asked for exactly these
  // same-origin routes. /api/thinking is the thinking-preference read added to
  // boot with the THINKING switch.
  const asked = Array.from(new Set(world.calls.map((p) => p.split('?')[0]))).sort();
  assert.deepEqual(asked, ['/api/chat/history', '/api/engine', '/api/session', '/api/thinking', '/api/turn']);
  assert.equal(world.calls.filter((p) => p === '/api/engine').length, 1);
});

test('CHAT engine card: a probe that aborts on a live turn reads BUSY and keeps the stale reading with its age', async () => {
  const { card } = await bootCard('busy', BUSY);
  assert.equal(card.badge, 'BUSY');
  assert.equal(card.model, 'LFM3-Omni-2B-Q4_K_M.gguf - observed 4 s ago');
  assert.equal(card.detail, 'FIXTURE-BUILD-ID - observed 4 s ago - ENGINE_BUSY_PROBE_TIMEOUT');
});

test('CHAT engine card: an engine that did not answer is UNREACHABLE, and the pin is never printed as an observation', async () => {
  const { card } = await bootCard('unreachable', UNREACHABLE);
  assert.equal(card.badge, 'UNREACHABLE');
  assert.equal(card.model, 'engine not answered');
  assert.equal(card.detail, 'engine not answered - ECONNREFUSED');
  assert.equal(card.detail.includes('FIXTURE-BUILD-ID'), false);
});

test('CHAT engine card: an answered engine with no model loaded says so instead of claiming a model', async () => {
  const { card } = await bootCard('no-model', NO_MODEL);
  assert.equal(card.badge, 'NOT READY');
  assert.equal(card.model, 'no model loaded');
  assert.equal(card.detail, 'FIXTURE-BUILD-ID - MODEL_NOT_LOADED');
});

test('CHAT engine card: a body that is not the projection paints no verdict', async () => {
  const { card } = await bootCard('malformed', { __raw: '<html>gateway</html>' });
  assert.equal(card.badge, 'UNREACHABLE');
  assert.equal(card.model, 'engine not answered');
  assert.equal(card.detail, 'engine not answered');
});

test('CHAT engine card: an empty answer paints no verdict', async () => {
  const { card } = await bootCard('empty', { __raw: '' });
  assert.equal(card.badge, 'UNREACHABLE');
  assert.equal(card.model, 'engine not answered');
  assert.equal(card.detail, 'engine not answered');
});

// The engine-kill fault run measured the card painting READY for 9.5 s after
// the engine was dead, because the card only polls every 10 s. A turn that
// closes as a fault is the moment the brain may have gone, so it must
// re-read the engine at once instead of waiting for the next poll.
test('CHAT engine card: a turn that closes as a fault re-reads the engine at once', async () => {
  let dead = false;
  const answer = () => (dead ? UNREACHABLE : READY);
  const { card } = await bootCard('turn-fault', answer, async ({ world, seam }) => {
    assert.equal(readCard(world).badge, 'READY');
    const before = world.calls.filter((p) => p === '/api/engine').length;
    dead = true;
    seam.applyTurn({ live: false, outcome: 'fault' });
    for (let i = 0; i < 20; i += 1) {
      await new Promise((resolve) => realSetTimeout(resolve, 0));
    }
    const after = world.calls.filter((p) => p === '/api/engine').length;
    assert.ok(after > before, 'a turn fault must re-read the engine without waiting for the poll');
  });
  assert.equal(card.badge, 'UNREACHABLE');
  assert.equal(card.model, 'engine not answered');
});

test('CHAT state rail: a turn that is open lights 02 WORKING and nothing else', async () => {
  const { world } = await bootCard('rail-working', READY, async ({ world: w, seam }) => {
    seam.setState('working');
    const lit = ['st-idle', 'st-work', 'st-think', 'st-done', 'st-error']
      .filter((id) => { const n = w.nodes.get(id); return Boolean(n) && n.classList.contains('lx-on'); });
    assert.deepEqual(lit, ['st-work']);
  });
  // The chip exists in the markup; the defect was that nothing ever bound it,
  // so setState('working') cleared every lit chip and added none. A live
  // capture caught it: a turn in flight beside an entirely dark rail.
  assert.ok(world.nodes.get('st-work'), 'the WORKING chip must be bound');
});

test('CHAT engine lamp: the lamp and the light pipe carry the verdict, not a static colour', async () => {
  const ready = await bootCard('lamp-ready', READY);
  assert.equal(ready.world.nodes.get('ec-dot').className, 'dot');
  assert.equal(ready.world.nodes.get('engine-card').dataset.answered, 'true');

  const absent = await bootCard('lamp-absent', UNREACHABLE);
  assert.equal(absent.world.nodes.get('ec-dot').className, 'dot bad');
  assert.equal(absent.world.nodes.get('engine-card').dataset.answered, 'false');

  const busy = await bootCard('lamp-busy', BUSY);
  assert.equal(busy.world.nodes.get('ec-dot').className, 'dot warn');
});

test('CHAT presence tag: LIVE is claimed only while a turn is open', async () => {
  await bootCard('presence-tag', READY, async ({ world, seam }) => {
    seam.applyTurn({ live: true, phase: null });
    await new Promise((resolve) => realSetTimeout(resolve, 0));
    assert.equal(world.nodes.get('presence-word').textContent, 'LIVE');
    assert.equal(world.nodes.get('presence-tag').classList.contains('on'), true);
    seam.applyTurn({ live: false, outcome: 'ok' });
    await new Promise((resolve) => realSetTimeout(resolve, 0));
    assert.equal(world.nodes.get('presence-word').textContent, '');
    assert.equal(world.nodes.get('presence-tag').classList.contains('on'), false);
  });
});

