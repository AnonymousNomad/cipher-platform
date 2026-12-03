import test from 'node:test';
import assert from 'node:assert/strict';
import { captureWork } from '../scripts/covert-phase1-browser.mjs';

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

function delayedUnavailableRun(switchAfterMs) {
  const switchAt = Date.now() + switchAfterMs;
  const currentBody = () => statusBody(Date.now() >= switchAt ? 'UNAVAILABLE' : 'DEGRADED');
  const pageShots = [];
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
      screenshot: async () => assert.equal(selector, '#covert-sec'),
    }),
  };
  return {
    context: { newPage: async () => page },
    cipher: 'http://127.0.0.1:8799',
    wire: () => ({ label: 'unavailable' }),
    currentBody,
    pageShots,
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
  } finally {
    globalThis.fetch = originalFetch;
  }
});
