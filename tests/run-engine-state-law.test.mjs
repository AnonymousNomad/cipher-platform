// THE RUN SURFACE MUST NOT INVENT A VERDICT FROM A PROBE THAT NEVER ANSWERED.
//
// src/ui/desktop/command-centre.js classifies /api/engine by its reason string
// alone. The route's own projection reports reachability directly, and a probe
// that missed its deadline carries reason PROBE_TIMEOUT - which the anchored
// transport regex does not match. The surface therefore reads 'the engine
// answered and is not ready' when nothing was evaluated, and it paints a BUSY
// engine (a probe that aborted while a turn was live) as NOT READY as well.
//
// This test executes the REAL shipped file against a stub DOM and a stubbed
// same-origin fetch, then reads the text the operator reads on screen. A
// string-matching test cannot see this: only running the shipped file against a
// real route body can.
//
// No network. Every fetch is intercepted and the test asserts that the page
// asked only for same-origin /api routes, so it can never reach 8741 or 8788.
import test from 'node:test';
import assert from 'node:assert/strict';

const MODULE = new URL('../src/ui/desktop/command-centre.js', import.meta.url);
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
    this.style = { cssText: '', setProperty() {}, removeProperty() {} };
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
  matches() { return false; }
  contains() { return false; }
  insertAdjacentHTML() {}
  scrollIntoView() {}
}

// The stub returns a node for EVERY id, where the real page returns null for a
// missing one. That is deliberate: this test is about what the surface reads
// from the route, not about null-guards in the markup.
function makeWorld(engineBody, turnBody) {
  const nodes = new Map();
  const document = {
    readyState: 'complete',
    body: new FakeElement('body'),
    documentElement: new FakeElement('html'),
    getElementById(id) {
      idOrder.push(id);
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
  const idOrder = [];
  const fetch = async (path) => {
    const p = String(path);
    calls.push(p);
    const key = p.split('?')[0];
    let status = 200;
    let text;
    if (key === '/api/engine') text = JSON.stringify(engineBody);
    else if (key === '/api/turn') text = JSON.stringify(turnBody);
    else if (key === '/api/goals') text = JSON.stringify({ goals: [] });
    else if (key === '/api/status') text = JSON.stringify({});
    else { status = 404; text = JSON.stringify({ error: 'ROUTE_NOT_SERVED' }); }
    return { ok: status >= 200 && status < 300, status, text: async () => text };
  };
  class EventSource {
    constructor(url) { this.url = url; }
    addEventListener() {}
    close() {}
  }
  return { nodes, document, fetch, EventSource, calls, idOrder };
}

function readSurface(world) {
  const get = (id) => {
    const node = world.nodes.get(id);
    return node ? String(node.textContent) : '';
  };
  const chipNode = world.nodes.get('eng');
  return {
    chip: get('eng-text'),
    chipClass: chipNode ? String(chipNode.className) : '',
    pulse: get('cc-pulse-big'),
    pulseLabel: get('cc-pulse-label'),
    lamp: get('cc-act-word'),
    line: get('cc-status-line'),
    model: get('cc-model-name'),
    tps: get('cc-tps'),
    ttft: get('cc-ttft'),
  };
}

async function bootRun(tag, engineBody, turnBody) {
  const world = makeWorld(engineBody, turnBody);
  const saved = {
    document: globalThis.document,
    window: globalThis.window,
    fetch: globalThis.fetch,
    EventSource: globalThis.EventSource,
    setInterval: globalThis.setInterval,
  };
  globalThis.document = world.document;
  globalThis.window = {};
  globalThis.fetch = world.fetch;
  globalThis.EventSource = world.EventSource;
  globalThis.setInterval = () => 0;
  try {
    // A fresh module instance per scenario: the surface keeps its state in
    // module scope, so one import cannot represent two different engines.
    await import(MODULE.href + '?run=' + encodeURIComponent(tag));
    let previous = null;
    let stable = 0;
    for (let i = 0; i < 120; i += 1) {
      await new Promise((resolve) => realSetTimeout(resolve, 0));
      if (!world.calls.some((p) => p.split('?')[0] === '/api/engine')) continue;
      const now = readSurface(world);
      const key = now.chip + '|' + now.pulse + '|' + now.lamp;
      if (now.chip && key === previous) {
        stable += 1;
        if (stable >= 2) break;
      } else {
        stable = 0;
        previous = key;
      }
    }
  } finally {
    globalThis.document = saved.document;
    globalThis.window = saved.window;
    globalThis.fetch = saved.fetch;
    globalThis.EventSource = saved.EventSource;
    globalThis.setInterval = saved.setInterval;
  }
  return { world, surface: readSurface(world) };
}

// The shape /api/engine really returns: providerHealth spread into the route
// body, plus the supervisor and the turn liveness (src/server.mjs).
const SYSTEM_LOADED = {
  service: 'covert-engine',
  engine: {
    model: 'LFM3-Omni-2B-Q4_K_M.gguf',
    model_loaded: true,
    session_phase: 'READY',
    build_id: 'FIXTURE-BUILD-ID',
    arch_family: 'lfm3',
    certified: true,
    gate_reason: 'CERTIFIED',
  },
  config: { model_path: 'E:/models/LFM3-Omni-2B-Q4_K_M.gguf' },
};

const READY = {
  provider: 'covert-engine',
  provider_authorized: 'covert-engine',
  identity_source: 'engine /v1/system',
  reachable: true,
  probe_timeout: false,
  reason: null,
  build_id_observed: 'FIXTURE-BUILD-ID',
  build_id_expected: 'FIXTURE-BUILD-ID',
  identity_mismatch: false,
  ready: true,
  evaluated: true,
  busy: false,
  stale: false,
  stale_age_ms: null,
  certified: true,
  system: SYSTEM_LOADED,
  supervisor: { running: true },
  turns: { live: false, phase: null },
};

// A probe that missed its deadline with no turn live: the engine did NOT
// answer, and nothing was evaluated.
const PROBE_TIMEOUT = Object.assign({}, READY, {
  reachable: false,
  probe_timeout: true,
  reason: 'PROBE_TIMEOUT',
  ready: false,
  certified: false,
  evaluated: true,
  busy: false,
  stale: false,
  stale_age_ms: null,
  build_id_observed: null,
  identity_mismatch: false,
  system: { service: 'covert-engine', engine: { certified: false, gate_reason: 'PROBE_TIMEOUT' } },
  turns: { live: false, phase: null },
});

// A probe that aborted while a turn was live: a BUSY engine, not an absent
// one, and the last real observation is retained with its age.
const BUSY = Object.assign({}, READY, {
  reachable: false,
  probe_timeout: true,
  reason: 'ENGINE_BUSY_PROBE_TIMEOUT',
  ready: false,
  certified: false,
  evaluated: false,
  busy: true,
  stale: true,
  stale_age_ms: 4200,
  turns: { live: true, phase: 'decode' },
});

const TURN_IDLE = { live: false, phase: null, outcome: null };
const TURN_DECODING = { live: true, phase: 'decode', outcome: null };

function assertRendered(surface, world) {
  const tail = (world && world.idOrder ? world.idOrder : []).slice(-30);
  const filled = [...((world && world.nodes) ? world.nodes.entries() : [])]
    .filter(([, node]) => String(node.textContent) !== '' || String(node.innerHTML) !== '')
    .map(([id]) => id);
  assert.notEqual(
    surface.pulseLabel,
    '',
    'the surface never rendered its engine panel; last ids requested: ' + tail.join(',') + ' | ids with content: ' + filled.join(','),
  );
}

test('a ready engine still reads READY on the RUN surface', async () => {
  const { world, surface } = await bootRun('ready', READY, TURN_IDLE);
  assertRendered(surface, world);
  assert.equal(surface.chip, 'READY');
  assert.equal(surface.pulse, 'READY');
});

test('a probe that never answered is UNREACHABLE, not NOT READY', async () => {
  const { world, surface } = await bootRun('probe-timeout', PROBE_TIMEOUT, TURN_IDLE);
  assertRendered(surface, world);
  assert.equal(surface.chip, 'UNREACHABLE', 'the topbar chip must not call an unanswered probe not-ready');
  assert.equal(surface.pulse, 'UNREACHABLE', 'the pulse card must not call an unanswered probe not-ready');
  assert.equal(surface.lamp, 'FAULT', 'the lamp must name the engine not answering');
  assert.equal(surface.line, 'The engine is not answering.');
});

test('a probe that aborted on a live turn is BUSY, not a verdict', async () => {
  const { world, surface } = await bootRun('busy', BUSY, TURN_DECODING);
  assertRendered(surface, world);
  assert.equal(surface.chip, 'BUSY', 'a busy engine must not wear a not-ready verdict');
  assert.equal(surface.pulse, 'BUSY', 'a busy engine must not wear a not-ready verdict');
  assert.equal(surface.lamp, 'REPLYING', 'the lamp must follow the live turn, never a fault');
  assert.equal(surface.chipClass.includes('err'), false, 'a busy engine must not wear the fault style');
});

test('a busy engine is never called a fault even when the turn route reads idle', async () => {
  const { world, surface } = await bootRun('busy-idle-turn', BUSY, TURN_IDLE);
  assertRendered(surface, world);
  assert.equal(surface.lamp, 'BUSY');
  assert.equal(surface.line, 'The engine is busy answering a turn.');
});

test('a closed turn renders the measured tps published by the turn route', async () => {
  const measured = { ...TURN_IDLE, outcome: 'ok', tps: 7.27, tps_source: 'engine', ttft_ms: 9456.0767 };
  const { world, surface } = await bootRun('measured-closed-tps', READY, measured);
  assertRendered(surface, world);
  assert.equal(surface.tps, '7.3');
  assert.equal(surface.ttft, '9456 ms');
});

test('the RUN surface asks only for same-origin api routes', async () => {
  const { world } = await bootRun('routes', READY, TURN_IDLE);
  assert.ok(world.calls.length > 0, 'the surface made no request at all');
  assert.ok(world.calls.some((p) => p.split('?')[0] === '/api/engine'), 'the engine route was never read');
  for (const call of world.calls) {
    assert.ok(call.startsWith('/api/'), 'the surface asked for a non-api path: ' + call);
    assert.equal(/8741|8788/.test(call), false, 'the surface must never name a production port: ' + call);
  }
});
