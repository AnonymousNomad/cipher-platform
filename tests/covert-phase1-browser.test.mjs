import test from 'node:test';
import assert from 'node:assert/strict';
import { captureWork, closeBrowserRun } from '../scripts/covert-phase1-browser.mjs';

function statusBody(state) {
  return {
    schema: 'cipher.covert.status/1',
    at: new Date().toISOString(),
    available: state !== 'UNAVAILABLE',
    state,
    reason: state === 'UNAVAILABLE' ? 'READ_FAILED' : 'COVERT_SUBSYSTEM_DEGRADED',
    facade: 'http://127.0.0.1:4780',
    ui: 'http://127.0.0.1:4174',
    health: { observed: state !== 'UNAVAILABLE', state: state === 'UNAVAILABLE' ? null : 'DEGRADED', error: null },
    workspace: { observed: false, entry_count: null, error: null },
    git: { observed: false, git_repo: null, branch: null, oid: null, change_count: null, error: null },
    lsp: { observed: false, servers: [], error: null },
    authority: { session_established: state !== 'UNAVAILABLE', read_only: true, mutation: 'DISABLED' },
  };
}

// The fixture models the page API captureWork actually uses, including the
// approved two-state command centre: #covert-sec is a subordinate RECORD-state
// panel, so it starts hidden and only becomes visible once the RECORD tab label
// is clicked. A screenshot or waitFor against a still-hidden panel fails the way
// Playwright's own visibility timeout does, so a harness that skips the reveal
// cannot pass these controls.
function delayedUnavailableRun(switchAfterMs, { recordTabReveals = true } = {}) {
  const switchAt = Date.now() + switchAfterMs;
  const currentBody = () => statusBody(Date.now() >= switchAt ? 'UNAVAILABLE' : 'DEGRADED');
  const pageShots = [];
  const sectionShots = [];
  const sectionCalls = [];
  let sectionVisible = false;
  const page = {
    goto: async () => {},
    // captureWork takes the full-viewport and full-page artifacts before the
    // section crop, so the fixture must model the page API it actually uses.
    screenshot: async (options) => { pageShots.push(String(options?.path || '')); },
    // Playwright 1.63.0's injected wait task fulfills with the async predicate's
    // Promise. Promise assimilation can therefore return false instead of waiting.
    waitForFunction: async (fn, arg) => {
      const value = await fn(arg);
      return { jsonValue: async () => value };
    },
    evaluate: async (fn) => {
      const source = fn.toString();
      if (source.includes("fetch('/api/covert/status'")) return fn();
      if (source.includes("getElementById('covert-badge')")) return { badge: currentBody().state, rows: '' };
      if (source.includes('PAIRING CODE')) return { text: false, fields: [] };
      throw new Error('Unexpected page evaluation in captureWork fixture.');
    },
    locator: (selector) => ({
      count: async () => selector === '#covert-rows a' ? 0 : assert.fail(`Unexpected locator count: ${selector}`),
      isVisible: async () => {
        sectionCalls.push(`isVisible ${selector}`);
        if (selector !== '#covert-sec') assert.fail(`Unexpected visibility probe: ${selector}`);
        return sectionVisible;
      },
      click: async () => {
        sectionCalls.push(`click ${selector}`);
        if (selector !== 'label.tab-record[for="tab-record"]') assert.fail(`Unexpected click: ${selector}`);
        if (recordTabReveals) sectionVisible = true;
      },
      waitFor: async (options) => {
        sectionCalls.push(`waitFor ${selector} ${options?.state}`);
        if (selector !== '#covert-sec') assert.fail(`Unexpected waitFor: ${selector}`);
        if (!sectionVisible) throw new Error(`locator.waitFor: Timeout ${options?.timeout}ms exceeded: element is not visible`);
      },
      screenshot: async (options) => {
        sectionCalls.push(`screenshot ${selector}`);
        if (selector !== '#covert-sec') assert.fail(`Unexpected section screenshot: ${selector}`);
        if (!sectionVisible) throw new Error('locator.screenshot: Timeout 30000ms exceeded: element is not visible');
        sectionShots.push(String(options?.path || ''));
      },
    }),
  };
  return {
    context: { newPage: async () => page },
    cipher: 'http://127.0.0.1:8799',
    wire: () => ({ label: 'unavailable' }),
    currentBody,
    pageShots,
    sectionShots,
    sectionCalls,
  };
}

test('captureWork awaits a real UNAVAILABLE response instead of accepting an async predicate false settlement', async () => {
  const run = delayedUnavailableRun(100);
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => ({ status: 200, json: async () => run.currentBody() });
  try {
    const capture = await captureWork(run, 'unavailable', process.cwd(), 'UNAVAILABLE');
    assert.equal(capture.status.state, 'UNAVAILABLE');
    assert.equal(capture.status.available, false);
    assert.equal(run.pageShots.length, 2, 'both surface captures must be requested');
    assert.match(run.pageShots[0], /unavailable\.png$/);
    assert.match(run.pageShots[1], /unavailable-fullpage\.png$/);
    assert.equal(run.sectionShots.length, 1, 'the section crop must be written after the panel is revealed');
    assert.match(run.sectionShots[0], /unavailable-section\.png$/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('captureWork reveals the RECORD-state panel the way an operator does before the section crop', async () => {
  const run = delayedUnavailableRun(0);
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => ({ status: 200, json: async () => run.currentBody() });
  try {
    const capture = await captureWork(run, 'unavailable', process.cwd(), 'UNAVAILABLE');
    assert.equal(capture.status.state, 'UNAVAILABLE');
    assert.deepEqual(run.sectionCalls, [
      'isVisible #covert-sec',
      'click label.tab-record[for="tab-record"]',
      'waitFor #covert-sec visible',
      'screenshot #covert-sec',
    ]);
    assert.equal(run.sectionShots.length, 1);
    assert.match(run.sectionShots[0], /unavailable-section\.png$/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('captureWork fails when the COVERT panel stays hidden after the RECORD tab is selected', async () => {
  const run = delayedUnavailableRun(0, { recordTabReveals: false });
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => ({ status: 200, json: async () => run.currentBody() });
  try {
    await assert.rejects(
      () => captureWork(run, 'unavailable', process.cwd(), 'UNAVAILABLE'),
      /element is not visible/,
    );
    assert.equal(run.sectionShots.length, 0, 'no crop may be written for a panel that never became visible');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('closeBrowserRun closes the context, the browser and the launch server in that order', async () => {
  const calls = [];
  const uiLedger = [{ path: '/api/health' }, { path: '/api/workspace' }];
  await closeBrowserRun({
    context: { close: async () => { calls.push('context'); } },
    browser: { close: async () => { calls.push('browser'); } },
    server: { kill: async options => { calls.push(`server:${options?.timeout}`); } },
    uiLedger,
  }, 1000);
  assert.deepEqual(calls, ['context', 'browser', 'server:10000']);
  assert.ok(uiLedger.every(row => typeof row.browser_close_at === 'string'));
});

test('closeBrowserRun bounds every step so a stuck teardown cannot hang a finished run', async () => {
  const calls = [];
  await closeBrowserRun({
    context: { close: () => new Promise(() => {}) },
    browser: { close: async () => { calls.push('browser'); } },
    server: { kill: async () => { calls.push('server'); } },
    uiLedger: [],
  }, 50);
  assert.deepEqual(calls, ['browser', 'server']);
});
