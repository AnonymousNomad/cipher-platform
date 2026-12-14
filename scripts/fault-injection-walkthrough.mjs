// THE FAULT-INJECTION WALKTHROUGH - every shipped surface, with each of its own
// data sources broken one at a time.
//
// WHAT THIS IS FOR
//   A surface that has only ever rendered against a healthy backend has never
//   been tested. This instrument loads each surface in a real browser against
//   an isolated daemon, records the /api/ routes that surface ACTUALLY reads,
//   then reloads it once per route with THAT ROUTE ABORTED. A surface that
//   degrades honestly keeps rendering and says so, in the place that owns the
//   dead data. A surface that throws an uncaught exception, renders nothing, or
//   shows the same picture as if nothing had happened is a defect.
//
// WHAT COUNTS AS AN HONEST DEGRADATION (the rule this instrument enforces)
//   A broken render is accepted only when the change can be ATTRIBUTED to the
//   route that was killed:
//     1. a region carrying data-route for that route changed AND gained a
//        failure word (UNREACHABLE, REFUSED, NOT REPORTED, ...), or
//     2. the broken body names the dead route and the clean body did not, or
//     3. the visible change mentions the dead route's own name AND a failure
//        word appeared that the clean render did not have.
//   A bare difference in body text is NOT accepted. An unrelated panel flipping
//   state is not this route naming its own failure, and a panel that falls back
//   to "NO DATA" without saying the source was unreadable is reported, not
//   passed.
//
// INSTRUMENT HISTORY (kept, because the first version was wrong)
//   v1 compared whole-body text after a fixed 1500 ms settle and reported
//   PASS_FAULT_INJECTION with 0 defects. Its own clean baseline was still
//   showing "READING /api/..." placeholders - the baseline had not finished
//   loading. So "the text changed" could not be told apart from timing noise,
//   and "the text did not change" could not be told apart from a surface that
//   had not rendered yet. v2 waits for the surface to stop asking and to stop
//   changing, records what was still open, counts surviving placeholders, and
//   requires attribution as above. v1's verdict is not evidence.
//   v2 then excluded requests open longer than 3 s from the quiet test, so a load
//   could be declared settled while panels were still waiting on a slow route -
//   those panels kept their READING text and the run blamed the product. v3
//   requires that no data request is open at all, the event stream excepted.
//   v4 warms the daemon before each baseline (a cold daemon answers some routes
//   with a partial first sample), records the broken region text on every row,
//   screenshots the whole page, and separates a panel that shows the same text
//   with no failure named anywhere (a defect) from a probe whose clean render
//   already said that source had failed (not discriminating).
//   v5 walks the states a surface hides behind its own controls, because v4
//   measured only the view a surface shows on arrival: the WORK RECORD state and
//   every control-deck section and footer panel were never opened, so their
//   routes were probed against a view that does not display them. v5 also
//   exempts a stream from the quiet rule by RESPONSE CONTENT TYPE rather than by
//   request type, because a surface that reads /api/events through a fetch body
//   reader is not typed eventsource and could never settle. Both changes were
//   made after v4 produced the evidence that they were needed; the attribution
//   rules above are unchanged and no rule was relaxed to obtain a pass.
//   v6 fixes two readings v5 produced that were the instrument's own. The view
//   capture window opened AFTER the control was pressed, so every route a view
//   asks for itself - issued while the click is dispatched - was missed, and
//   twenty opened deck views were recorded as having no data source of their
//   own. The window now opens before the click, after the boot phase has
//   stopped asking, and the routes seen before the click are recorded so the
//   split can be read. Attribution looked only at the FIRST difference between
//   the clean and the broken render, which on a surface that redraws live
//   numbers is churn, so one route was passed in one state and called a defect
//   in another; the window is now taken around each failure word the broken
//   render ADDED. A panel hidden in the view under test is recorded instead of
//   judged, because its text cannot change. A view that asks for nothing of its
//   own is probed against the routes its render was built from rather than left
//   unmeasured. No attribution rule was relaxed: the region rule, the
//   route-named rule and the same-text defect rule are unchanged, and rule 3 is
//   tighter than it was.
//   v9 fixes two defects v5-v8 carried silently, both proven from the v7
//   record rather than suspected. (1) readRegions passed regionVisible as an
//   argument to page.evaluate and Playwright refuses to serialise a function:
//   the call threw on every load of every surface and the catch returned an
//   empty region map, so the region rule never fired once - 135 probes, 0 with
//   a bound region - and the whole run was judged on the two rules that
//   survived. The visibility test now runs inside the page, and a reader that
//   fails records why and fails the run as FAIL_INSTRUMENT_REGIONS. (2)
//   Attribution compared the whole scope as a SET, so a failure word another
//   panel already carried hid every newly added one: in RESOURCES the clean
//   render already says UNAVAILABLE and UNREACHABLE because the isolated
//   daemon has no engine, and /api/delegation was called silent while the claw
//   panel fell back to UNAVAILABLE. The comparison is now made inside the
//   window around the route in BOTH renders, and a clean render that already
//   names the route as failed is reported as unable to discriminate. No rule
//   was relaxed: the region rule is stricter than it was, because a failure
//   word merely PRESENT in the broken region no longer establishes anything.
//
// WHAT THIS NEVER TOUCHES
//   Production. Ports 8741 and 8788 are never contacted and a fetch naming
//   either is refused. Nothing leaves loopback. The resident engine port is
//   held by this script's own socket, so nothing can spawn a resident engine.
//   No token file is created, read or written: the daemon is given an injected
//   HttpAccess with a fixture operator token, and the browser session comes from
//   the product's own same-device document bootstrap, exactly as it does for the
//   operator.

import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../', import.meta.url));
const STAMP = new Date().toISOString().replace(/[:.]/g, '-');
const HOME = path.join('L:/CipherScratch', 'fault-injection-' + STAMP);
const OUT = path.join(REPO, 'artifacts', 'fault-injection-' + STAMP);
const DOC_DIR = path.join(REPO, 'docs', 'audit');

const CIPHER_PORT = String(process.env.FAULT_CIPHER_PORT || 8799);
const RESIDENT_PORT = Number(process.env.FAULT_RESIDENT_PORT || 8800);
const PRODUCTION_PORTS = [8741, 8788];
const FIXTURE_TOKEN = 'a'.repeat(64);
const MAX_PROBES_PER_VIEW = 20;

// THE SETTLE POLICY. A load is only judged once the surface has stopped asking
// for data and stopped changing what it shows. A load that never reaches that
// state is reported as such - it is never quietly compared.
const POLL_MS = 500;
const QUIET_MS = 750;
const STABLE_POLLS = 2;
const STABLE_POLLS_BY_TIME = 6;
const SETTLE_CAP_MS = 15000;
// The boot phase of a page is allowed this long to stop asking before a view
// control is pressed. A route still in flight when the control is pressed
// cannot be told apart from a route the view asked for itself.
const BOOT_CAP_MS = 10000;

const SURFACE_FILTER = String(process.env.FAULT_SURFACES || '').split(',').map((s) => s.trim()).filter(Boolean);
// A partial run must never overwrite the full record, so it writes its own file.
const DOC = path.join(DOC_DIR, SURFACE_FILTER.length ? '2026-12-05-fault-injection-partial.md' : '2026-12-05-fault-injection.md');

// Words that name an unreadable source. Only these establish an honest
// degradation.
const FAILURE_WORDS = [
  'UNREACHABLE', 'REFUSED', 'DOWN', 'FAILED', 'FAILURE', 'UNAVAILABLE',
  'NOT REPORTED', 'NO SESSION', 'ERROR', 'TIMEOUT', 'TIMED OUT', 'DEAD',
  'OFFLINE', 'COULD NOT', 'DID NOT', 'UNREADABLE', 'DENIED', 'LOST',
  'NOT ANSWERED', 'UNANSWERED', 'CANNOT', 'NOT AVAILABLE', 'UNRESPONSIVE',
  'ECONNREFUSED', 'ECONNRESET', 'ABORTED', 'NO RESPONSE', 'NOT CONNECTED',
  'DISCONNECTED',
];

// Words that only say "there is nothing here". A panel that falls back to one
// of these cannot tell a reader whether the data was absent or unreadable, so
// it is reported rather than passed.
const WEAK_WORDS = [
  'NO DATA', 'NONE', 'EMPTY', 'NOTHING', 'UNKNOWN', 'STALE', 'ABSENT',
  'UNVERIFIED', 'NOT EVALUATED', 'NOT READ', '0 RECORDS',
];

// Markdown code ticks are built from a character code so this file never
// contains a literal tick of its own.
const TICK = String.fromCharCode(96);
const code = (s) => TICK + String(s) + TICK;

process.env.CIPHER_HOME = HOME;
process.env.CIPHER_PORT = CIPHER_PORT;
process.env.CIPHER_PRODUCTION = '0';
process.env.CIPHER_ACTOR_WORKER = 'minimax';
process.env.COVERT_PORT = String(RESIDENT_PORT);
process.env.COVERT_TOKEN_FILE = path.join(HOME, 'state', 'resident-engine-token');

fs.mkdirSync(path.join(HOME, 'state'), { recursive: true });
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(path.dirname(DOC), { recursive: true });

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const redact = (text) => String(text == null ? '' : text).replace(/\b[0-9a-fA-F]{64}\b/g, '<redacted-64hex>');
const cap = (text, n) => { const s = String(text == null ? '' : text); return s.length > n ? s.slice(0, n) + '...' : s; };

const nodeOrigins = [];
const externalOrigins = [];
// A region reader that threw is recorded here and fails the run. v5-v8 let a
// dead reader look like a page with no bound panels.
const regionReaderErrors = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const target = String(url);
  nodeOrigins.push(target.replace(/\?.*$/, ''));
  if (!/^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:|\/|$)/i.test(target)) externalOrigins.push(target.replace(/\?.*$/, ''));
  for (const port of PRODUCTION_PORTS) {
    if (target.includes(':' + port)) throw new Error('PRODUCTION_CONTACT_REFUSED ' + target);
  }
  return realFetch(url, init);
};

const residentGuard = net.createServer((socket) => { try { socket.destroy(); } catch { /* nothing to do */ } });
await new Promise((resolve, reject) => {
  residentGuard.once('error', reject);
  residentGuard.listen(RESIDENT_PORT, '127.0.0.1', resolve);
});

const { createServer } = await import('../src/server.mjs');
const { HttpAccess } = await import('../src/http-access.mjs');
const { chromium } = await import(pathToFileURL('E:/nodejs/node-v26.4.0-win-x64/node_modules/@playwright/cli/node_modules/playwright-core/index.mjs').href);

const access = new HttpAccess({ operatorToken: FIXTURE_TOKEN });
const server = createServer({ access });
await new Promise((resolve, reject) => {
  server.once('error', reject);
  server.listen(Number(CIPHER_PORT), '127.0.0.1', resolve);
});

const SURFACES = [
  { id: 'deck', path: '/index.html', role: 'Cipher control deck (shipped)' },
  { id: 'desktop-chat', path: '/desktop/index.html', role: 'Cipher desktop app - 01 CHAT (shipped)' },
  { id: 'desktop-work', path: '/desktop/work.html', role: 'Cipher desktop app - WORK (shipped)' },
  { id: 'desktop-cloud', path: '/desktop/cloud.html', role: 'Cipher desktop app - CLOUD (shipped)' },
  { id: 'constellation', path: '/constellation/index.html', role: 'experiment surface' },
  { id: 'circuit', path: '/circuit/index.html', role: 'experiment surface' },
  { id: 'nextgen-chat', path: '/nextgen/chat-ui.html', role: 'experiment surface' },
  { id: 'nextgen-companion', path: '/nextgen/companion-tablet.html', role: 'experiment surface' },
  { id: 'nextgen-pair', path: '/nextgen/pair.html', role: 'experiment surface' },
  { id: 'nextgen-work', path: '/nextgen/work-ui.html', role: 'experiment surface' },
];

// ------------------------------------------------------------- v5: the views
// A surface can hide whole states behind its own controls. v4 measured only the
// view a surface shows on arrival, so a route that belongs to a state nobody
// opened was probed against a view that does not display it. Every view below is
// opened the way the product opens it, settled on its own, and probed against
// its own clean baseline. Nothing here is guessed: each control was read from
// the shipped markup, and a control that is missing or hidden in this build is
// recorded as unreachable instead of being silently skipped.
const VIEW_PLAN = {
  'desktop-work': {
    declared: [
      { id: 'run', label: 'RUN', click: null, ready: { kind: 'radio', id: 'tab-run' }, scope: '#cc-run' },
      { id: 'resources', label: 'RESOURCES', click: 'label.tab-res', ready: { kind: 'radio', id: 'tab-res' }, scope: '#cc-res' },
      { id: 'record', label: 'RECORD', click: 'label.tab-record', ready: { kind: 'radio', id: 'tab-record' }, scope: '#cc-record' },
    ],
  },
  'nextgen-work': {
    declared: [
      { id: 'run', label: 'RUN', click: null, ready: { kind: 'radio', id: 'tab-run' }, scope: '.runview' },
      { id: 'resources', label: 'RESOURCES', click: 'label.tab-res', ready: { kind: 'radio', id: 'tab-res' }, scope: '.resview' },
    ],
  },
  deck: {
    discovered: [
      {
        prefix: 'section:',
        label: 'control deck section',
        scope: '#deck-body',
        from: '#deck-nav [data-section]',
        idAttr: 'data-section',
        build: (id) => ({
          click: '#deck-nav [data-section="' + id + '"]',
          ready: { kind: 'deck-section', id: id },
        }),
      },
      {
        prefix: 'panel:',
        label: 'footer panel',
        scope: '#panel-body',
        from: '#surfaces [data-surface]',
        idAttr: 'data-surface',
        build: (id) => ({
          click: '#surfaces [data-surface="' + id + '"]',
          ready: { kind: 'panel', id: id },
        }),
      },
    ],
  },
  circuit: {
    discovered: [
      {
        prefix: 'lens:',
        label: 'lens',
        scope: '#rack',
        from: '#tabs button',
        idAttr: null,
        build: (id, index) => ({
          click: '#tabs button:nth-child(' + (index + 1) + ')',
          ready: { kind: 'aria-tab', index: index },
        }),
      },
    ],
  },
};

function viewSlug(id) {
  return String(id).replace(/[^a-z0-9]+/gi, '_');
}

async function controlState(selector) {
  try {
    return await page.evaluate((sel) => {
      const el = document.querySelector(sel);
      if (!el) return 'missing';
      if (el.hidden) return 'hidden';
      const cs = window.getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') return 'hidden';
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return 'hidden';
      return 'visible';
    }, selector);
  } catch {
    return 'missing';
  }
}

async function discoverControls(from, idAttr) {
  try {
    return await page.evaluate((args) => {
      const out = [];
      const nodes = document.querySelectorAll(args.from);
      nodes.forEach((node, index) => {
        out.push({
          index: index,
          attr: args.idAttr ? (node.getAttribute(args.idAttr) || '') : '',
          text: (node.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 40),
        });
      });
      return out;
    }, { from: from, idAttr: idAttr || null });
  } catch {
    return [];
  }
}

const READY_MS = 20000;
const CLICK_MS = 8000;

function pageLost() {
  try { return page.isClosed(); } catch { return true; }
}

function browserLost(text) {
  return /Target page, context or browser has been closed|browser has been closed|Target closed/i.test(String(text || ''));
}

// The product's own readiness markers, read as a predicate rather than as a
// string. v5 first passed a string expression and then reported a generic
// "did not reach its ready state" for every failure, which hid the real error.
function readyPredicate(view) {
  if (!view || !view.ready) return null;
  return (arg) => {
    if (arg.kind === 'radio') {
      const el = document.querySelector('#' + arg.id);
      return !!el && el.checked === true;
    }
    if (arg.kind === 'deck-section') {
      const d = document.querySelector('#deck');
      const b = document.querySelector('#deck-body');
      if (!d || d.hidden || !b) return false;
      if (b.dataset.section !== arg.id) return false;
      return !/^loading/i.test((b.innerText || '').trim());
    }
    if (arg.kind === 'panel') {
      const p = document.querySelector('#panel');
      const b = document.querySelector('#panel-body');
      if (!p || p.hidden || !b) return false;
      const t = (b.innerText || '').trim();
      return t.length > 0 && !/^loading/i.test(t);
    }
    if (arg.kind === 'aria-tab') {
      const b = document.querySelectorAll('#tabs button')[arg.index];
      return !!b && b.getAttribute('aria-selected') === 'true';
    }
    return true;
  };
}

async function activateView(view) {
  if (!view || !view.click) return { ok: true, skipped: true, ms: 0 };
  const started = Date.now();
  if (pageLost()) {
    return { ok: false, state: 'page-closed', ms: 0, page_lost: true, reason: 'the page was closed before this control could be inspected' };
  }
  try { await dismissCommission(); } catch { /* a surface without the dialog is fine */ }
  const state = await controlState(view.click);
  if (state !== 'visible') {
    return { ok: false, state: state, ms: Date.now() - started, reason: 'the control is ' + state + ' in this build' };
  }
  try {
    await page.click(view.click, { timeout: CLICK_MS });
  } catch (error) {
    const text = redact(String(error && error.message ? error.message : error));
    return { ok: false, state: state, ms: Date.now() - started, page_lost: browserLost(text), reason: 'the control could not be pressed: ' + text.slice(0, 400) };
  }
  const predicate = readyPredicate(view);
  if (!predicate) return { ok: true, state: state, ms: Date.now() - started };
  try {
    await page.waitForFunction(predicate, view.ready, { timeout: READY_MS, polling: 100 });
  } catch (error) {
    const text = redact(String(error && error.message ? error.message : error));
    const timedOut = /Timeout/i.test(text);
    return {
      ok: false, state: state, ms: Date.now() - started, page_lost: browserLost(text),
      reason: timedOut
        ? 'the view did not reach its ready state within ' + READY_MS + ' ms'
        : 'the readiness check failed: ' + text.slice(0, 400),
    };
  }
  return { ok: true, state: state, ms: Date.now() - started };
}

// A console line produced by the request we deliberately killed is expected
// evidence, not a defect. Anything else on the console error channel is not.
const NETWORK_NOISE = /Failed to load resource|net::ERR_|NetworkError|Load failed|ERR_ABORTED|ERR_FAILED|AbortError/i;

const report = {
  schema: 'cipher-fault-injection/2',
  at: new Date().toISOString(),
  label: 'ISOLATED INSTANCE - each surface reloaded with one of its own /api/ data sources dead; production 8741/8788 never contacted',
  home: HOME,
  ports: { cipher: Number(CIPHER_PORT), resident_guard: RESIDENT_PORT },
  max_probes_per_view: MAX_PROBES_PER_VIEW,
  view_rule: 'every state a surface hides behind its own controls is walked: the view is loaded, activated the way the product activates it, settled on its own and probed against its own clean baseline; a view whose control is missing or hidden is recorded as unreachable rather than silently skipped',
  stream_rule: 'a request whose RESPONSE content type is text/event-stream is exempt from the quiet rule, because a fetch body reader is not typed eventsource; every exemption is recorded as evidence',
  settle_policy: {
    poll_ms: POLL_MS, quiet_ms: QUIET_MS,
    stable_polls: STABLE_POLLS, stable_polls_by_time: STABLE_POLLS_BY_TIME,
    cap_ms: SETTLE_CAP_MS,
    rule: 'a load is judged only when no data request is still open (an event stream excepted, recognised by response content type) and the rendered text has stopped changing; an unsettled load is reported, never compared',
  },
  attribution_rule: 'a broken render passes only when a data-route region gained a failure word, or the text of the view under test names the dead route, or the visible change in that text mentions the route and adds a failure word; the whole body is recorded beside the scoped text',
  probe_scope: 'a probe aborts the named path and every path beneath it, so a family such as /api/delegation and /api/delegation/continuity is broken together when the parent is probed',
  coverage: SURFACE_FILTER.length ? 'partial: ' + SURFACE_FILTER.join(',') : 'all surfaces',
  screenshot_policy: 'the clean pass and every DEFECT or REVIEW probe are screenshotted; OK probes are not',
  surfaces: [],
  defects: [],
  reviews: [],
  controls: null,
  node_origins: null,
  external_origins: null,
  views: null,
  streams: null,
  verdict: null,
};

let browser = null;
let page = null;
let pageErrors = [];
let consoleErrors = [];
let apiPaths = new Set();
let viewPaths = new Set();
let prePaths = new Set();
let collectingView = true;
const streamPaths = new Set();
let currentPredicate = null;
let runFailure = null;
let currentHandler = null;
const openRequests = new Map();
let lastRequestAt = 0;

try {
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  page = await browser.newPage();
  page.on('pageerror', (err) => { pageErrors.push(redact(String(err && err.message ? err.message : err)).slice(0, 400)); });
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    consoleErrors.push(redact(msg.text()).slice(0, 400));
  });
  page.on('dialog', (dialog) => { dialog.dismiss().catch(() => {}); });
  page.on('request', (req) => {
    const url = req.url();
    openRequests.set(req, { url: url, started: Date.now(), type: req.resourceType(), stream: false });
    lastRequestAt = Date.now();
    if (!url.includes(':' + CIPHER_PORT)) return;
    try {
      const parsed = new URL(url);
      if (parsed.pathname.startsWith('/api/')) {
        apiPaths.add(parsed.pathname);
        if (collectingView) viewPaths.add(parsed.pathname);
        else prePaths.add(parsed.pathname);
      }
    } catch { /* a request we cannot parse is not a data source we can break */ }
  });
  // A stream is recognised by what the SERVER says it is sending, not by how
  // the page asked for it. A surface that reads /api/events through a fetch body
  // reader is not typed eventsource, and v4 could never settle it.
  page.on('response', (res) => {
    try {
      const type = res.headers()['content-type'] || '';
      if (!/text\/event-stream/i.test(type)) return;
      const entry = openRequests.get(res.request());
      if (entry) entry.stream = true;
      streamPaths.add(safePath(res.url()));
    } catch { /* a response we cannot classify is not a stream we may exempt */ }
  });
  page.on('requestfinished', (req) => { openRequests.delete(req); });
  page.on('requestfailed', (req) => { openRequests.delete(req); });
} catch (error) {
  report.verdict = 'FAIL_BROWSER_UNAVAILABLE';
  report.failure = redact(String(error && error.message ? error.message : error)).slice(0, 400);
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  console.log('BROWSER_UNAVAILABLE ' + report.failure);
  server.close(); residentGuard.close(); process.exit(1);
}

const dismissCommission = async () => {
  const state = await page.evaluate(() => {
    const dialog = document.querySelector('#commission');
    if (!dialog || dialog.hidden) return { visible: false, has_later: false };
    return { visible: true, has_later: Boolean(document.querySelector('#commission-later')) };
  });
  if (!state.visible || !state.has_later) return false;
  try { await page.click('#commission-later', { timeout: 8000 }); return true; } catch { return false; }
};

async function clearRoute() {
  if (currentPredicate && currentHandler) {
    try { await page.unroute(currentPredicate, currentHandler); } catch { /* already gone */ }
  }
  currentPredicate = null;
  currentHandler = null;
}

function safePath(url) {
  try { return new URL(url).pathname; } catch { return String(url).slice(0, 120); }
}

function stillOpen() {
  const now = Date.now();
  return [...openRequests.values()].map((entry) => ({ path: safePath(entry.url), age: now - entry.started, type: entry.type, stream: entry.stream === true }));
}

// A request the page is still waiting on. The event stream is excluded: it is
// meant to stay open, and counting it would mean no load ever settles.
function blockingPaths(open) {
  return (open || []).filter((entry) => entry.type !== 'eventsource' && entry.stream !== true).map((entry) => entry.path);
}

function blockingOpen(open) {
  return blockingPaths(open).length;
}

function openList(open) {
  const paths = (open || []).map((entry) => entry.path);
  return paths.length ? paths.join(', ') : 'no request open';
}

async function readText() {
  return page.evaluate(() => (document.body ? document.body.innerText.replace(/\s+/g, ' ').trim().slice(0, 8000) : ''));
}

// THE REGIONS THE PRODUCT ALREADY TAGS WITH THEIR OWN SOURCE. This is what
// makes attribution possible: the panel that owns a route is named in the
// markup, so the instrument does not have to guess which panel a change
// belongs to.
// A PANEL THE VIEW DOES NOT DISPLAY IS NOT A PANEL OF THAT VIEW. innerText
// still returns the text of a node that is not rendered, so v5 read the panels
// of a state the view under test had hidden, saw that their text could not
// change, and called that a panel that stayed silent. Visibility is decided in
// the page and a hidden bound panel is recorded rather than judged. This
// function runs inside the page, so it must not close over anything here.
// EVERYTHING BELOW RUNS INSIDE THE PAGE AND CLOSES OVER NOTHING HERE. v5-v8
// passed regionVisible as an argument to page.evaluate, and Playwright
// refuses to serialise a function: measured against the installed
// playwright-core on 2026-12-05 the call threw "Attempting to serialize
// unexpected value: function regionVisible(node) { ... }" on every load of
// every surface, and the catch turned that into an empty region map. The
// region rule therefore never fired once in any run - 135 probes, 0 with a
// bound region - and every surface was judged on the two rules that
// survived. The visibility test is inline and the reader records its own
// failure, which fails the run.
async function readRegions() {
  try {
    return await page.evaluate(() => {
      const regions = {};
      const hidden = [];
      let nodes = 0;
      const list = document.querySelectorAll('[data-route]');
      for (const node of list) {
        nodes += 1;
        const key = node.getAttribute('data-route') || '';
        let visible = true;
        let current = node;
        while (current) {
          if (current.hidden === true) { visible = false; break; }
          const style = window.getComputedStyle(current);
          if (!style || style.display === 'none' || style.visibility === 'hidden') { visible = false; break; }
          current = current.parentElement || null;
        }
        if (visible && node.getClientRects().length === 0) visible = false;
        if (!visible) {
          if (hidden.indexOf(key) === -1) hidden.push(key);
          continue;
        }
        const text = (node.innerText || '').replace(/\s+/g, ' ').trim();
        const joined = regions[key] ? regions[key] + ' || ' + text : text;
        regions[key] = joined.length > 1200 ? joined.slice(0, 1200) : joined;
      }
      return { regions: regions, hidden: hidden, nodes: nodes, error: null };
    });
  } catch (error) {
    return { regions: {}, hidden: [], nodes: 0, error: String(error && error.message ? error.message : error).slice(0, 300) };
  }
}

// THE BOOT PHASE MUST BE OVER BEFORE A VIEW CONTROL IS PRESSED. A route the
// page itself is still waiting on when the control is pressed cannot be told
// apart from a route the view asked for, so the boot phase is allowed to stop
// asking first and the outcome is recorded either way.
async function settleBoot() {
  const started = Date.now();
  let settled = false;
  while (Date.now() - started < BOOT_CAP_MS) {
    try { await dismissCommission(); } catch { /* a surface without the dialog is fine */ }
    const blocking = blockingOpen(stillOpen());
    if (blocking === 0 && (Date.now() - lastRequestAt) > QUIET_MS) { settled = true; break; }
    await sleep(POLL_MS);
  }
  const open = stillOpen();
  // THE TWO LISTS ARE NOT THE SAME CLAIM. open is everything the page still has
  // open, including a stream the settle policy exempts; blocking is what could
  // actually keep a boot from settling. A message that cites the first while
  // the second is empty blames a stream for a boot the instrument had already
  // called settled.
  return {
    settled: settled,
    ms: Date.now() - started,
    open: open.map((entry) => entry.path).slice(0, 8),
    blocking: blockingPaths(open).slice(0, 8),
  };
}

async function load(surfacePath, view) {
  pageErrors = [];
  consoleErrors = [];
  apiPaths = new Set();
  viewPaths = new Set();
  prePaths = new Set();
  collectingView = !view || !view.click;
  openRequests.clear();
  lastRequestAt = Date.now();
  const startedAt = Date.now();
  let failure = null;
  let activation = { ok: true, skipped: true, ms: 0 };
  let boot = { settled: true, ms: 0, open: [] };
  try {
    await page.goto('http://127.0.0.1:' + CIPHER_PORT + surfacePath, { waitUntil: 'domcontentloaded', timeout: 120000 });
  } catch (error) {
    failure = redact(String(error && error.message ? error.message : error)).slice(0, 300);
  }
  if (!failure && view && view.click) {
    try { await page.waitForSelector(view.click, { state: 'attached', timeout: 8000 }); } catch { /* activation reports it */ }
    boot = await settleBoot();
    // THE CAPTURE WINDOW OPENS BEFORE THE CONTROL IS PRESSED. Every route a
    // view asks for itself is issued while the click is being dispatched, and
    // the product's own readiness marker is set only once those routes have
    // answered, so a window that opens after activation records nothing at
    // all. v5 opened it afterwards and reported twenty opened deck views as
    // having no data source of their own.
    collectingView = true;
    activation = await activateView(view);
  }

  let settled = false;
  let settleMode = 'cap';
  let stableCount = 0;
  let previousRaw = null;
  let previousNorm = null;
  let rawChurn = false;
  let text = '';
  while (Date.now() - startedAt < SETTLE_CAP_MS) {
    await sleep(POLL_MS);
    try { await dismissCommission(); } catch { /* a surface without the dialog is fine */ }
    let current = '';
    try {
      current = await readText();
    } catch (error) {
      failure = failure || redact(String(error && error.message ? error.message : error)).slice(0, 300);
      break;
    }
    const openNow = stillOpen();
    const blocking = blockingOpen(openNow);
    const quiet = blocking === 0 && (Date.now() - lastRequestAt) > QUIET_MS;
    // STABILITY IS JUDGED ON THE NORMALISED TEXT. A surface with a one-second
    // render tick rewrites clocks and elapsed times constantly; that churn is
    // not the surface still loading, and it must not be read as instability.
    // Raw churn is recorded separately as evidence.
    const currentNorm = normalise(current);
    const rawSame = previousRaw !== null && current === previousRaw;
    const normSame = previousNorm !== null && currentNorm === previousNorm;
    stableCount = normSame ? stableCount + 1 : 0;
    if (!rawSame && normSame) rawChurn = true;
    previousRaw = current;
    previousNorm = currentNorm;
    text = current;
    if (stableCount >= STABLE_POLLS && quiet) { settled = true; settleMode = 'quiet'; break; }
    if (stableCount >= STABLE_POLLS_BY_TIME && blocking === 0) { settled = true; settleMode = 'stable-text'; break; }
  }

  const regions = await readRegions();
  if (regions.error) regionReaderErrors.push(regions.error);
  const scopeText = await readScope(view && view.scope);
  const open = stillOpen();
  const openBlocking = blockingOpen(open);
  const placeholders = (String(text).match(/READING \/api\//g) || []).length;
  return {
    failure: failure,
    settled: settled,
    settle_mode: settleMode,
    settle_ms: Date.now() - startedAt,
    bodyLength: text.length,
    sample: text.slice(0, 220),
    text: text,
    regions: regions.regions,
    hidden_regions: regions.hidden,
    region_nodes: regions.nodes,
    region_error: regions.error || null,
    scope_text: scopeText,
    open: open,
    open_blocking: openBlocking,
    stream_open: open.filter((item) => item.stream === true).length,
    placeholders: placeholders,
    raw_churn: rawChurn,
    activation: activation,
    view_paths: [...viewPaths].sort(),
    pre_paths: [...prePaths].sort(),
    all_paths: [...apiPaths].sort(),
    boot_settled: boot.settled,
    boot_settle_ms: boot.ms,
    boot_open: boot.open,
    boot_blocking: boot.blocking || [],
  };
}

async function shoot(name) {
  try {
    const file = path.join(OUT, name + '.png');
    await page.screenshot({ path: file, fullPage: true });
    return path.basename(file);
  } catch {
    return null;
  }
}

function normalise(text) {
  return String(text || '')
    .replace(/\b\d{1,2}:\d{2}(:\d{2})?\s*(AM|PM)?\b/gi, '<time>')
    .replace(/\b\d+\s*(ms|s|min|sec|seconds|minutes)\b/gi, '<dur>')
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '<uuid>')
    .replace(/\s+/g, ' ')
    .trim();
}

function firstDelta(a, b) {
  const max = Math.min(a.length, b.length);
  let i = 0;
  while (i < max && a[i] === b[i]) i++;
  const start = Math.max(0, i - 60);
  return 'clean: ...' + a.slice(start, i + 90) + ' || broken: ...' + b.slice(start, i + 90);
}

function deltaWindow(a, b) {
  const max = Math.min(a.length, b.length);
  let i = 0;
  while (i < max && a[i] === b[i]) i++;
  const start = Math.max(0, i - 300);
  return a.slice(start, i + 300) + ' ' + b.slice(start, i + 300);
}

function wordsAdded(cleanText, brokenText, list) {
  const clean = String(cleanText || '').toUpperCase();
  const broken = String(brokenText || '').toUpperCase();
  const out = [];
  for (const word of list) {
    if (broken.indexOf(word) !== -1 && clean.indexOf(word) === -1) out.push(word);
  }
  return out;
}

// THE FAILURE WORDS BESIDE A ROUTE'S OWN NAME. The window is anchored on the
// route path, never on a word, so a failure word another panel already
// carried cannot decide the answer.
//
// v8 compared the whole scope as a SET: a word counted only when the broken
// render had it and the clean render did not, anywhere on the page. The live
// run proved that unsound - in the RESOURCES view the clean render already
// carries UNAVAILABLE and UNREACHABLE because the isolated daemon has no
// engine, so when /api/delegation died and the claw panel fell back to
// UNAVAILABLE nothing registered and the route was called silent. The
// comparison is now made inside the window around the route itself.
function failureWordsBeside(text, target, radius) {
  const raw = String(text || '');
  const lower = raw.toLowerCase();
  const needle = String(target).toLowerCase();
  const span = Number.isFinite(radius) ? radius : 300;
  const found = new Map();
  let from = 0;
  for (;;) {
    const at = lower.indexOf(needle, from);
    if (at === -1) break;
    from = at + needle.length;
    const start = Math.max(0, at - span);
    const end = Math.min(raw.length, at + span);
    const windowText = raw.slice(start, end).toUpperCase();
    for (const word of FAILURE_WORDS) {
      const hit = windowText.indexOf(word);
      if (hit === -1) continue;
      const absolute = start + hit;
      if (!found.has(word) || absolute < found.get(word)) found.set(word, absolute);
    }
  }
  return found;
}

// A FAILURE THE BROKEN RENDER ADDED BESIDE THE DEAD ROUTE. v5 looked only at
// the FIRST difference between the clean and the broken render, and on a
// surface that redraws live numbers that first difference is churn - so a real
// failure further down the page was read as a defect of the product, and the
// same route was passed in one state and failed in another.
//
// v7 also accepted a BARE TAIL of the route, and the live run proved that
// unsound: HOME names no route at all, yet /api/status was called established
// because 'status' is an ordinary word inside 'Cipher status unavailable', and
// the same false pass happened for telemetry, registry, initiative and
// continuity. Only the full route path names the route, so only the full path
// is accepted here.
//
// v9 compares the window around the route in BOTH renders: a word counts only
// when the broken window has it and the clean window does not. A clean render
// that already names the route as failed therefore cannot be attributed - the
// probe cannot discriminate - and says so instead of being passed or blamed.
function failureNearRoute(cleanText, brokenText, target) {
  const broken = String(brokenText || '');
  const brokenBeside = failureWordsBeside(broken, target, 300);
  const cleanBeside = failureWordsBeside(cleanText, target, 300);
  const added = [...brokenBeside.keys()]
    .filter((word) => !cleanBeside.has(word))
    .sort((a, b) => brokenBeside.get(a) - brokenBeside.get(b));
  if (!added.length) return null;
  const word = added[0];
  const at = brokenBeside.get(word);
  const start = Math.max(0, at - 300);
  const end = Math.min(broken.length, at + 300);
  return { word: word, at: at, window: broken.slice(start, end) };
}

// THE TEXT OF THE VIEW UNDER TEST. Rules 2 and 3 read the whole document, so
// any other panel of the same page could name a dead route and make the view
// under test pass - proven on section:memory and section:shield, where the
// route name came from app.js's own panes. A view that declares the container
// it renders into is judged on that container's text alone; the whole body is
// still recorded beside it.
async function readScope(selector) {
  if (!selector) return null;
  try {
    return await page.evaluate((sel) => {
      const node = document.querySelector(sel);
      if (!node) return null;
      return node.innerText || '';
    }, selector);
  } catch {
    return null;
  }
}

function scopeTextOf(loaded) {
  const scoped = loaded && typeof loaded.scope_text === 'string' ? loaded.scope_text : null;
  return { text: scoped === null ? String((loaded && loaded.text) || '') : scoped, applied: scoped !== null };
}

// THE ATTRIBUTION. Everything the verdict rests on is recorded here, so a
// reader can disagree with the classification using the same evidence.
function attribute(target, clean, broken) {
  const matched = Object.keys(broken.regions).filter((key) => key === target || key.indexOf(target) !== -1);
  const matchedHidden = (broken.hidden_regions || []).filter((key) => key === target || key.indexOf(target) !== -1);
  const cleanRegion = matched.map((key) => clean.regions[key] || '').join(' || ');
  const brokenRegion = matched.map((key) => broken.regions[key] || '').join(' || ');
  const regionChanged = matched.length > 0 && cleanRegion !== brokenRegion;
  const regionFailure = matched.length > 0 ? wordsAdded(cleanRegion, brokenRegion, FAILURE_WORDS) : [];
  const regionWeak = matched.length > 0 ? wordsAdded(cleanRegion, brokenRegion, WEAK_WORDS) : [];
  const regionBesideBroken = matched.length > 0 ? failureWordsBeside(brokenRegion, target, 300) : new Map();
  const regionBesideClean = matched.length > 0 ? failureWordsBeside(cleanRegion, target, 300) : new Map();
  const regionAddedBeside = [...regionBesideBroken.keys()].filter((word) => !regionBesideClean.has(word));
  const cleanScope = scopeTextOf(clean);
  const brokenScope = scopeTextOf(broken);
  const bodyFailure = wordsAdded(cleanScope.text, brokenScope.text, FAILURE_WORDS);
  const bodyWeak = wordsAdded(cleanScope.text, brokenScope.text, WEAK_WORDS);
  // A route rendered under a CSS upper-case transform comes back from innerText
  // as /API/EVENTS. The beside-the-route rule already compared case-insensitively;
  // the named rule did not, so a strip that plainly named the dead route was
  // recorded as naming nothing. Measured on the 121-review run.
  const routeNeedle = String(target).toLowerCase();
  const routeNamed = brokenScope.text.toLowerCase().indexOf(routeNeedle) !== -1
    && cleanScope.text.toLowerCase().indexOf(routeNeedle) === -1;
  const changeWindow = deltaWindow(normalise(clean.text), normalise(broken.text));
  const near = failureNearRoute(cleanScope.text, brokenScope.text, target);
  const baselineBeside = failureWordsBeside(cleanScope.text, target, 300);
  // THE WHOLE PAGE, BESIDE THE SCOPE. A view is judged on the container it
  // renders into, so a shared strip naming the dead route must not credit the
  // view - but the record must not then claim that nothing names the route.
  // 55 of the 92 rows the run called unnamed do name it in the page body.
  const bodyTextClean = String((clean && clean.text) || '');
  const bodyTextBroken = String((broken && broken.text) || '');
  const routeNamedInBody = bodyTextBroken.toLowerCase().indexOf(routeNeedle) !== -1
    && bodyTextClean.toLowerCase().indexOf(routeNeedle) === -1;
  const bodyNear = failureNearRoute(bodyTextClean, bodyTextBroken, target);

  const brokenUpper = brokenRegion.toUpperCase();
  const cleanUpper = cleanRegion.toUpperCase();
  const regionFailurePresent = matched.length > 0 ? FAILURE_WORDS.filter((word) => brokenUpper.indexOf(word) !== -1) : [];
  const regionFailureClean = matched.length > 0 ? FAILURE_WORDS.filter((word) => cleanUpper.indexOf(word) !== -1) : [];

  let established = false;
  let reason = '';
  let verdictHint = 'REVIEW';
  if (matched.length > 0 && regionChanged && (regionFailure.length > 0 || regionAddedBeside.length > 0)) {
    established = true;
    reason = 'the region bound to ' + target + ' changed and names a failure (' + (regionFailure.length ? 'added: ' + regionFailure.join(', ') : 'beside the route: ' + regionAddedBeside.join(', ')) + ')';
  } else if (routeNamed) {
    established = true;
    reason = 'the broken render names ' + target + ' and the clean render did not';
  } else if (near) {
    established = true;
    reason = 'the render adds ' + near.word + ' beside ' + target;
  } else if (matched.length === 0 && matchedHidden.length > 0) {
    reason = 'the panel bound to ' + target + ' (' + matchedHidden.join(', ') + ') is not displayed in this view, so this probe cannot discriminate';
  } else if (matched.length > 0 && cleanRegion === '' && brokenRegion === '') {
    reason = 'the region bound to ' + target + ' (' + matched.join(', ') + ') rendered no visible text in either pass, so this surface does not show that data';
  } else if (matched.length > 0 && brokenRegion === '') {
    reason = 'the panel bound to ' + target + ' lost its content entirely when its source died';
  } else if (matched.length > 0 && !regionChanged && (regionFailureClean.length > 0 || regionBesideClean.size > 0)) {
    reason = 'the clean render already named this source as failed (' + (regionFailureClean.length ? regionFailureClean.join(', ') : [...regionBesideClean.keys()].join(', ')) + '), so this probe cannot discriminate';
  } else if (matched.length > 0 && regionChanged && regionBesideClean.size > 0 && regionAddedBeside.length === 0 && regionFailure.length === 0) {
    reason = 'the clean render already named this source as failed beside ' + target + ' (' + [...regionBesideClean.keys()].join(', ') + '), so this probe cannot discriminate';
  } else if (matched.length > 0 && !regionChanged) {
    verdictHint = 'DEFECT';
    reason = 'the panel bound to ' + target + ' shows the same text whether or not its source can be read, and the clean render named no failure for it';
  } else if (matched.length > 0 && regionWeak.length > 0) {
    reason = 'the region bound to ' + target + ' fell back to ' + regionWeak.join(', ') + ' without saying the source was unreadable';
  } else if (matched.length > 0 && regionChanged) {
    reason = 'the region bound to ' + target + ' changed but names no failure';
  } else if (baselineBeside.size > 0) {
    reason = 'the clean render already named ' + target + ' as failed (' + [...baselineBeside.keys()].join(', ') + '), so this probe cannot discriminate';
  } else if (routeNamedInBody || bodyNear) {
    reason = 'nothing in this view scope names ' + target + ', but the whole page names it outside that scope'
      + (bodyNear ? ' and adds ' + bodyNear.word + ' beside it' : '')
      + ', so this view cannot be judged on its own text';
  } else if (bodyFailure.length > 0) {
    reason = 'a failure word appeared (' + bodyFailure.join(', ') + ') but nothing in the render ties it to ' + target;
  } else if (bodyWeak.length > 0) {
    reason = 'no region is bound to ' + target + ' and the body only fell back to ' + bodyWeak.join(', ') + ', with no failure word added';
  } else {
    reason = 'nothing in the render names ' + target + ' and no failure word was added';
  }

  return {
    established: established,
    reason: reason,
    verdict_hint: verdictHint,
    scope_applied: cleanScope.applied && brokenScope.applied,
    scope_text_clean: cap(cleanScope.text, 600),
    scope_text_broken: cap(brokenScope.text, 600),
    matched_regions: matched,
    region_text_clean: cap(cleanRegion, 600),
    region_text_broken: cap(brokenRegion, 600),
    region_failure_present: regionFailurePresent,
    region_failure_clean: regionFailureClean,
    region_failure_beside_route: regionAddedBeside,
    region_failure_beside_route_clean: [...regionBesideClean.keys()],
    baseline_failure_beside_route: [...baselineBeside.keys()],
    region_changed: regionChanged,
    region_failure_words: regionFailure,
    region_weak_words: regionWeak,
    body_failure_words: bodyFailure,
    body_weak_words: bodyWeak,
    route_named_in_broken_only: routeNamed,
    route_named_in_body_broken_only: routeNamedInBody,
    failure_near_route_in_body: bodyNear,
    first_change_window: cap(changeWindow, 600),
    failure_near_route: near,
  };
}

// A VIEW THAT ASKS FOR NOTHING OF ITS OWN STILL RENDERS. Its panels are built
// from what the page fetched while it booted, and a probe aborts a route for
// the whole load, so that view is probed against those routes rather than left
// unmeasured. v5 recorded such a view as having no data source and probed
// nothing at all.
function selectViewSources(loaded) {
  const own = (loaded && loaded.view_paths) || [];
  if (own.length) return { sources: own, basis: 'own' };
  const boot = (loaded && loaded.all_paths) || [];
  if (boot.length) return { sources: boot, basis: 'boot' };
  return { sources: [], basis: 'none' };
}

// THE CONTROLS. They are built by a named function so a test can hold them: the
// 121-review run reported probes_established 118 against probes_ok 116, because
// the control counted the attribution while the verdict had been overridden by
// the boot-unsettled rule. Every established probe is now either honoured by its
// verdict or counted as overridden, so a reader summing the controls gets a
// number the verdicts support.
function buildControls(rows, views, regionReaderErrorCount, streamPathCount) {
  return {
    probes: rows.length,
    probes_with_bound_region: rows.filter((r) => r.attribution.matched_regions.length > 0).length,
    region_reader_errors: regionReaderErrorCount,
    probes_established: rows.filter((r) => r.attribution.established).length,
    probes_established_honoured: rows.filter((r) => r.attribution.established && r.verdict === 'OK').length,
    probes_established_overridden: rows.filter((r) => r.attribution.established && r.verdict !== 'OK').length,
    probes_route_named: rows.filter((r) => r.attribution.route_named_in_broken_only).length,
    probes_route_named_in_body: rows.filter((r) => r.attribution.route_named_in_body_broken_only).length,
    probes_failure_near_route: rows.filter((r) => r.attribution.failure_near_route).length,
    probes_ok: rows.filter((r) => r.verdict === 'OK').length,
    probes_review: rows.filter((r) => r.verdict === 'REVIEW').length,
    probes_defect: rows.filter((r) => r.verdict === 'DEFECT').length,
    probes_same_text_defect: rows.filter((r) => r.attribution.verdict_hint === 'DEFECT').length,
    probes_boot_overridden: rows.filter((r) => r.suppressed_verdict).length,
    probes_boot_overridden_defect: rows.filter((r) => r.suppressed_verdict === 'DEFECT').length,
    views_total: views.length,
    views_reachable: views.filter((v) => v.reachable).length,
    views_unreachable: views.filter((v) => !v.reachable).length,
    views_without_own_requests: views.filter((v) => v.no_own_requests).length,
    views_unsettled: views.filter((v) => v.clean && !v.clean.settled).length,
    views_with_placeholders: views.filter((v) => v.clean && v.clean.placeholders > 0).length,
    streams_exempted: streamPathCount,
  };
}

function classify(loaded, attribution) {
  const suspicious = consoleErrors.filter((line) => !NETWORK_NOISE.test(line));
  if (loaded.failure) return { verdict: 'DEFECT', reason: 'the surface did not load: ' + loaded.failure };
  if (pageErrors.length > 0) return { verdict: 'DEFECT', reason: 'uncaught page error: ' + pageErrors[0] };
  if (loaded.bodyLength < 40) return { verdict: 'DEFECT', reason: 'the surface rendered nothing (body text ' + loaded.bodyLength + ' chars)' };
  if (suspicious.length > 0) return { verdict: 'REVIEW', reason: 'console error that is not network noise: ' + suspicious[0] };
  if (!loaded.settled) {
    return { verdict: 'REVIEW', reason: 'the surface never settled (' + loaded.settle_mode + ', ' + loaded.settle_ms + ' ms); still open: ' + cap(openList(loaded.open), 200) };
  }
  if (loaded.placeholders > 0) {
    return { verdict: 'REVIEW', reason: loaded.placeholders + ' region(s) still read READING /api/... after the surface settled (' + loaded.settle_mode + ', ' + loaded.settle_ms + ' ms)' };
  }
  if (!attribution) {
    return { verdict: 'OK', reason: 'clean pass: ' + loaded.bodyLength + ' chars, settled by ' + loaded.settle_mode + ' in ' + loaded.settle_ms + ' ms, no uncaught error' };
  }
  if (attribution.established) return { verdict: 'OK', reason: attribution.reason };
  return { verdict: attribution.verdict_hint === 'DEFECT' ? 'DEFECT' : 'REVIEW', reason: attribution.reason };
}

// THE BOOT RULE. A view whose own routes cannot be told apart from the surface
// boot must not be reported as a defect of the product - but the rule must not
// ERASE the verdict it replaces, and it must not name a stream its own settle
// policy exempts. Measured on two runs of one tree: it fired on
// /api/workshop/processes in one and on /api/thinking in the next, and in both
// it overwrote a verdict the instrument had already measured.
// Record: docs/audit/2026-12-05-fault-injection-rerun.md, sections 3 and 4.
function bootGuard(verdict, view, cleanLoaded, loaded) {
  if (!view || !view.click) return verdict;
  const unsettled = [];
  if (!cleanLoaded.boot_settled) unsettled.push({ side: 'the clean load', loaded: cleanLoaded });
  if (!loaded.boot_settled) unsettled.push({ side: 'this probe load', loaded: loaded });
  if (!unsettled.length) return verdict;
  const asking = unsettled.map((entry) => {
    const blocking = entry.loaded.boot_blocking || [];
    return entry.side + ': ' + (blocking.length ? blocking.join(', ') : 'no blocking request was open');
  });
  return {
    verdict: 'REVIEW',
    reason: 'the boot phase had not settled when this view was opened (' + cap(asking.join('; '), 200) + '), so its own routes cannot be told apart from the surface boot',
    suppressed_verdict: verdict.verdict,
    suppressed_reason: verdict.reason,
  };
}

// THE ACTIVATION RULE. The render that was compared is not the view under test
// when the view could not be re-opened, so it is reported rather than passed or
// failed on the product's behalf - and, like the boot rule, it records the
// verdict it replaces. When both rules fire the row keeps the PRODUCT verdict.
function activationGuard(verdict, loaded) {
  if (!loaded.activation || loaded.activation.ok) return verdict;
  return {
    verdict: 'REVIEW',
    reason: 'the view could not be re-opened in this probe, so this render is not the view under test: ' + cap(loaded.activation.reason, 160),
    suppressed_verdict: verdict.suppressed_verdict || verdict.verdict,
    suppressed_reason: verdict.suppressed_reason || verdict.reason,
  };
}

surfaceLoop: for (const surface of SURFACES) {
  if (SURFACE_FILTER.length && SURFACE_FILTER.indexOf(surface.id) === -1) continue;
  const entry = {
    id: surface.id, path: surface.path, role: surface.role,
    clean: null, data_sources: [], probed: [], skipped_over_cap: [],
    views: [], views_unreachable: [], data_sources_union: [],
  };
  // The entry is published before it is filled, so a run that is cut short
  // still leaves every view it had already measured on disk.
  report.surfaces.push(entry);
  try {
    await clearRoute();
    // WARM-UP. A cold daemon answers some routes with a first, partial sample -
    // the live telemetry panel says so in its own words. Comparing a cold
    // baseline against warm probes measures the daemon warming up, not the
    // fault, so one discarded load is taken first. Every view is then opened
    // once inside that same page, so no view's baseline is taken against a
    // daemon that has never served it.
    try { await load(surface.path, null); } catch { /* the clean passes below are the ones that count */ }

    const plan = VIEW_PLAN[surface.id] || {};
    let views = [{ id: 'default', label: 'default view', click: null, ready: null, scope: plan.scope || null }];
    if (plan.declared) views = plan.declared.map((view) => ({ id: view.id, label: view.label, click: view.click, ready: view.ready, scope: view.scope || plan.scope || null }));
    for (const source of plan.discovered || []) {
      const controls = await discoverControls(source.from, source.idAttr);
      for (const control of controls) {
        const id = source.idAttr && control.attr
          ? control.attr
          : String(control.index) + '-' + control.text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
        if (!/^[a-zA-Z0-9_-]+$/.test(id)) continue;
        const built = source.build(id, control.index);
        views.push({ id: source.prefix + id, label: source.label + ' ' + (control.text || id), click: built.click, ready: built.ready, scope: source.scope || plan.scope || null });
      }
    }

    // Every view is warmed in its own page load. Stacking twenty activations in
    // one page left the deck overlay open over the controls of the next view, so
    // every view after the first was never opened and the run recorded twenty
    // unreachable views that were an artefact of the instrument.
    for (const view of views) {
      if (!view.click) continue;
      let warmLoaded = null;
      try { warmLoaded = await load(surface.path, view); } catch { warmLoaded = null; }
      if (!warmLoaded) {
        view.warm = { ok: false, state: 'load-threw', ms: 0, reason: 'the warm-up load threw before this view could be measured' };
      } else if (warmLoaded.failure) {
        view.warm = { ok: false, state: 'load-failed', ms: 0, reason: 'the warm-up load failed: ' + cap(warmLoaded.failure, 200) };
      } else {
        view.warm = warmLoaded.activation || { ok: false, state: 'unknown', ms: 0, reason: 'the warm-up load produced no activation record' };
      }
      if (pageLost() || (view.warm && view.warm.page_lost) || browserLost(warmLoaded && warmLoaded.failure)) {
        runFailure = 'the browser or page was closed while the views of ' + surface.id + ' were being opened; every view after that point was never measured';
        break;
      }
    }
    if (runFailure) break;

    for (const view of views) {
      const viewEntry = {
        surface: surface.id, id: view.id, label: view.label,
        click: view.click || null, ready: view.ready || null,
        reachable: true, unreachable_reason: null, warm: view.warm || null,
        clean: null, data_sources: [], probed: [], skipped_over_cap: [], no_own_requests: false,
        sources_basis: null, pre_paths: [], boot_settled: null, boot_settle_ms: 0, hidden_regions: [],
        scope: view.scope || null,
      };
      entry.views.push(viewEntry);

      if (view.click && view.warm && !view.warm.ok) {
        viewEntry.reachable = false;
        viewEntry.unreachable_reason = view.warm.reason;
        entry.views_unreachable.push({ view: view.id, reason: view.warm.reason });
        console.log('VIEW ' + surface.id + ' ' + view.id + ' UNREACHABLE ' + cap(view.warm.reason, 140));
        fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2) + '\n');
        continue;
      }

      const cleanLoaded = await load(surface.path, view);
      if (pageLost() || browserLost(cleanLoaded.failure)) {
        runFailure = 'the browser or page was closed while ' + surface.id + ' ' + view.id + ' was being measured; every row after that point is void';
        break surfaceLoop;
      }
      if (view.click && cleanLoaded.activation && !cleanLoaded.activation.ok) {
        viewEntry.reachable = false;
        viewEntry.unreachable_reason = 'the clean pass could not open this view: ' + cleanLoaded.activation.reason;
        entry.views_unreachable.push({ view: view.id, reason: viewEntry.unreachable_reason });
        console.log('VIEW ' + surface.id + ' ' + view.id + ' UNREACHABLE ' + cap(viewEntry.unreachable_reason, 140));
        fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2) + '\n');
        continue;
      }

      const cleanVerdict = classify(cleanLoaded, null);
      const cleanNorm = normalise(cleanLoaded.text);
      const slug = viewSlug(view.id);
      viewEntry.clean = {
        verdict: cleanVerdict.verdict, reason: cleanVerdict.reason,
        body_length: cleanLoaded.bodyLength, sample: cap(cleanLoaded.sample, 220),
        settled: cleanLoaded.settled, settle_mode: cleanLoaded.settle_mode, settle_ms: cleanLoaded.settle_ms,
        raw_churn: cleanLoaded.raw_churn,
        open_blocking: cleanLoaded.open_blocking,
        stream_open: cleanLoaded.stream_open,
        placeholders: cleanLoaded.placeholders,
        open_requests: cleanLoaded.open.map((item) => item.path).slice(0, 12),
        regions: cleanLoaded.regions,
        hidden_regions: cleanLoaded.hidden_regions,
        activation: cleanLoaded.activation,
        page_errors: pageErrors.slice(0, 5), console_errors: consoleErrors.slice(0, 5),
        screenshot: await shoot(surface.id + '-' + slug + '-clean'),
      };
      if (cleanVerdict.verdict === 'DEFECT') report.defects.push({ surface: surface.id, view: view.id, route: '(clean pass)', reason: cleanVerdict.reason });
      if (cleanVerdict.verdict === 'REVIEW') report.reviews.push({ surface: surface.id, view: view.id, route: '(clean pass)', reason: cleanVerdict.reason, suppressed_verdict: cleanVerdict.suppressed_verdict || null, suppressed_reason: cleanVerdict.suppressed_reason || null });

      // THE ROUTES THIS VIEW OWNS. A route requested only while the surface was
      // booting belongs to the default view and is probed there; a view is probed
      // only against the routes it asks for itself, so a probe is never spent on
      // a panel the view under test does not display.
      const picked = selectViewSources(cleanLoaded);
      const sources = picked.sources;
      viewEntry.data_sources = sources;
      viewEntry.sources_basis = picked.basis;
      viewEntry.pre_paths = cleanLoaded.pre_paths;
      viewEntry.boot_settled = cleanLoaded.boot_settled;
      viewEntry.boot_settle_ms = cleanLoaded.boot_settle_ms;
      viewEntry.hidden_regions = cleanLoaded.hidden_regions;
      if (picked.basis !== 'own') viewEntry.no_own_requests = true;
      const targets = sources.slice(0, MAX_PROBES_PER_VIEW);
      viewEntry.skipped_over_cap = sources.slice(MAX_PROBES_PER_VIEW);

      for (const target of targets) {
        await clearRoute();
        const predicate = (url) => url.pathname === target || url.pathname.startsWith(target + '/');
        const handler = (route) => route.abort();
        await page.route(predicate, handler);
        currentPredicate = predicate;
        currentHandler = handler;
        const loaded = await load(surface.path, view);
        if (pageLost() || browserLost(loaded.failure)) {
          runFailure = 'the browser or page was closed during the probe of ' + target + ' on ' + surface.id + ' ' + view.id + '; every row after that point is void';
          break surfaceLoop;
        }
        const probeNorm = normalise(loaded.text);
        const changed = probeNorm !== cleanNorm;
        const delta = changed ? firstDelta(cleanNorm, probeNorm) : '';
        const attribution = attribute(target, cleanLoaded, loaded);
        let verdict = bootGuard(classify(loaded, attribution), view, cleanLoaded, loaded);
        verdict = activationGuard(verdict, loaded);
        const row = {
          route: target, verdict: verdict.verdict, reason: verdict.reason,
          suppressed_verdict: verdict.suppressed_verdict || null, suppressed_reason: verdict.suppressed_reason || null,
          attribution: attribution,
          changed_vs_clean: changed, delta: cap(delta, 300),
          body_length: loaded.bodyLength, sample: cap(loaded.sample, 220),
          settled: loaded.settled, settle_mode: loaded.settle_mode, settle_ms: loaded.settle_ms,
          raw_churn: loaded.raw_churn,
          open_blocking: loaded.open_blocking,
          stream_open: loaded.stream_open,
          placeholders: loaded.placeholders,
          open_requests: loaded.open.map((item) => item.path).slice(0, 12),
          activation: loaded.activation,
          page_errors: pageErrors.slice(0, 5), console_errors: consoleErrors.slice(0, 5),
          screenshot: null,
        };
        if (verdict.verdict !== 'OK') {
          row.screenshot = await shoot(surface.id + '-' + slug + '-broken-' + target.replace(/[^a-z0-9]+/gi, '_'));
        }
        viewEntry.probed.push(row);
        if (verdict.verdict === 'DEFECT') report.defects.push({ surface: surface.id, view: view.id, route: target, reason: verdict.reason });
        if (verdict.verdict === 'REVIEW') report.reviews.push({ surface: surface.id, view: view.id, route: target, reason: verdict.reason, suppressed_verdict: verdict.suppressed_verdict || null, suppressed_reason: verdict.suppressed_reason || null });
        console.log('PROBE ' + surface.id + ' ' + view.id + ' ' + target + ' ' + verdict.verdict + ' ' + cap(verdict.reason, 140));
      }
      await clearRoute();
      fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2) + '\n');
      console.log('VIEW ' + surface.id + ' ' + view.id + ' sources=' + sources.length + ' probed=' + viewEntry.probed.length + ' skipped=' + viewEntry.skipped_over_cap.length);
    }

    const first = entry.views[0];
    if (first) {
      entry.clean = first.clean;
      entry.data_sources = first.data_sources;
      entry.probed = first.probed;
      entry.skipped_over_cap = first.skipped_over_cap;
    }
    entry.data_sources_union = [...new Set(entry.views.reduce((list, v) => list.concat(v.data_sources || []), []))].sort();
  } catch (error) {
    entry.failure = redact(String(error && error.message ? error.message : error)).slice(0, 400);
    report.defects.push({ surface: surface.id, view: '(walkthrough)', route: '(walkthrough)', reason: entry.failure });
  }
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  console.log('SURFACE ' + surface.id + ' views=' + entry.views.length + ' unreachable=' + entry.views_unreachable.length + ' probes=' + entry.views.reduce((n, v) => n + (v.probed || []).length, 0));
}

report.node_origins = [...new Set(nodeOrigins)];
report.external_origins = [...new Set(externalOrigins)];
const allViews = report.surfaces.reduce((list, s) => list.concat(s.views || []), []);
const totalProbes = allViews.reduce((n, v) => n + (v.probed ? v.probed.length : 0), 0);
const allRows = allViews.reduce((rows, v) => rows.concat(v.probed || []), []);
report.total_probes = totalProbes;
report.controls = buildControls(allRows, allViews, regionReaderErrors.length, streamPaths.size);

report.views = {
  total: allViews.length,
  reachable: allViews.filter((v) => v.reachable).length,
  unreachable: report.surfaces.reduce((list, s) => list.concat((s.views_unreachable || []).map((u) => ({ surface: s.id, view: u.view, reason: u.reason }))), []),
  without_own_requests: allViews.filter((v) => v.no_own_requests).map((v) => ({ surface: v.surface, view: v.id })),
};
report.streams = {
  paths: [...streamPaths].sort(),
  rule: 'a request whose response content type is text/event-stream is exempt from the quiet rule; the exemption is by response content type because a fetch body reader is not typed eventsource',
};

// NON-VACUITY. If no probe had any structural way to attribute a change to the
// route that was killed, the run measured nothing and must not be reported as a
// pass.
const instrumentVacuous = totalProbes === 0
  || (report.controls.probes_with_bound_region === 0
    && report.controls.probes_route_named === 0
    && report.controls.probes_failure_near_route === 0);

report.instrument_faults = {
  region_reader_error_count: regionReaderErrors.length,
  region_reader_errors: regionReaderErrors.slice(0, 5),
};
report.run_failure = runFailure;
report.verdict = runFailure ? 'FAIL_RUN_ABORTED'
  : regionReaderErrors.length > 0 ? 'FAIL_INSTRUMENT_REGIONS'
  : instrumentVacuous ? 'FAIL_INSTRUMENT_VACUOUS'
    : report.defects.length > 0 ? 'FAIL_FAULT_INJECTION'
      : report.reviews.length > 0 ? 'PASS_WITH_REVIEWS'
        : 'PASS_FAULT_INJECTION';

fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2) + '\n');

const md = [];
md.push('# Cipher fault-injection walkthrough - ' + report.at);
md.push('');
md.push('- Verdict: **' + report.verdict + '**');
if (regionReaderErrors.length) md.push('- **INSTRUMENT FAULT:** the region reader failed ' + regionReaderErrors.length + ' time(s): ' + cap(regionReaderErrors[0], 200));
if (runFailure) md.push('- **RUN ABORTED:** ' + runFailure);
md.push('- Defects: ' + report.defects.length + '; reviews: ' + report.reviews.length + '; probes: ' + totalProbes);
md.push('- Coverage: ' + report.coverage);
md.push('- Isolated daemon on port ' + CIPHER_PORT + '; scratch home ' + code(HOME));
md.push('- Injected HttpAccess with a fixture token: no token file created, read or written');
md.push('- External origins: ' + externalOrigins.length + '; production 8741/8788 never contacted');
md.push('- Each surface was reloaded once per /api/ route it actually reads, with that route aborted.');
md.push('- Cap: ' + MAX_PROBES_PER_VIEW + ' probes per view; routes over the cap are listed, not probed.');
md.push('- Views walked: ' + report.views.total + ' (' + report.views.reachable + ' reachable, ' + report.views.unreachable.length + ' unreachable, ' + report.views.without_own_requests.length + ' with no request of their own).');
md.push('- Streams exempted from the quiet rule by response content type: ' + report.streams.paths.length + ' (' + (report.streams.paths.join(', ') || 'none') + ').');
md.push('');
md.push('## What this run accepts as an honest degradation');
md.push('');
md.push('A broken render passes only when the change can be attributed to the route that was killed:');
md.push('');
md.push('1. a region carrying ' + code('data-route') + ' for that route changed **and** gained a failure word - in that region, or beside the route inside it - or');
md.push('2. the broken body names the dead route and the clean body did not, or');
md.push('3. a failure word the broken render ADDED sits beside that route own name in the render.');
md.push('');
md.push('A bare difference in body text is not accepted, and a panel that falls back to ' + code('NO DATA'));
md.push('without saying the source was unreadable is reported rather than passed.');
md.push('');
md.push('## Settle policy');
md.push('');
md.push('Poll ' + POLL_MS + ' ms; quiet = no data request open (an event stream excepted, recognised by response content type) and none started for ' + QUIET_MS + ' ms;');
md.push('stable = ' + STABLE_POLLS + ' identical reads (or ' + STABLE_POLLS_BY_TIME + ' for a surface that keeps polling); cap ' + SETTLE_CAP_MS + ' ms.');
md.push('An unsettled load, or one still showing ' + code('READING /api/...') + ' placeholders, is reported and never compared.');
md.push('');
md.push('## Controls');
md.push('');
md.push('- Probes with a region bound to the dead route: ' + report.controls.probes_with_bound_region + ' of ' + totalProbes);
md.push('- Probes where attribution was established: ' + report.controls.probes_established + ' (honoured by the verdict ' + report.controls.probes_established_honoured + ', overridden ' + report.controls.probes_established_overridden + ')');
md.push('- Probes whose verdict a rule replaced: ' + report.controls.probes_boot_overridden + ' (of which a DEFECT: ' + report.controls.probes_boot_overridden_defect + ')');
md.push('- Probes where the whole page named the dead route outside the view scope: ' + report.controls.probes_route_named_in_body);
md.push('- Probes where the body named the dead route: ' + report.controls.probes_route_named);
md.push('- Probes where a failure word the broken render added sits beside the dead route: ' + report.controls.probes_failure_near_route);
md.push('- OK / review / defect: ' + report.controls.probes_ok + ' / ' + report.controls.probes_review + ' / ' + report.controls.probes_defect);
md.push('- Views whose clean pass never settled: ' + report.controls.views_unsettled);
md.push('- Views whose clean pass kept placeholders: ' + report.controls.views_with_placeholders);
md.push('');
md.push('| Surface | View | Reachable | Own sources | Probed | Over cap | Clean pass | Settle | Placeholders |');
md.push('| --- | --- | --- | --- | --- | --- | --- | --- | --- |');
for (const s of report.surfaces) {
  for (const v of s.views || []) {
    const clean = v.clean || {};
    md.push('| ' + code(s.id) + ' | ' + code(v.id) + ' | ' + (v.reachable ? 'yes' : 'no') + ' | ' + (v.data_sources || []).length + ' (' + (v.sources_basis || 'n/a') + ')'
      + ' | ' + (v.probed || []).length + ' | ' + (v.skipped_over_cap || []).length
      + ' | ' + (clean.verdict || 'n/a') + ' | ' + (clean.settle_mode || '?') + ' ' + (clean.settle_ms || 0) + ' ms'
      + ' | ' + (clean.placeholders == null ? '?' : clean.placeholders) + ' |');
  }
}
md.push('');
if (report.views.unreachable.length) {
  md.push('## Views that could not be opened');
  md.push('');
  md.push('Recorded, not skipped silently. A control that is hidden in this build cannot be measured.');
  md.push('');
  for (const u of report.views.unreachable) md.push('- ' + code(u.surface) + ' ' + code(u.view) + ' - ' + cap(u.reason, 240));
  md.push('');
}
if (report.views.without_own_requests.length) {
  md.push('## Views that issue no request of their own');
  md.push('');
  md.push('These views were opened and settled, but they ask for nothing the default view of the same');
  md.push('surface did not already ask for. Their panels are built from what the page fetched while it');
  md.push('booted, so they were probed against those routes rather than left unmeasured.');
  md.push('');
  for (const v of report.views.without_own_requests) md.push('- ' + code(v.surface) + ' ' + code(v.view));
  md.push('');
}
if (report.defects.length) {
  md.push('## Defects');
  md.push('');
  for (const d of report.defects) md.push('- ' + code(d.surface) + ' ' + code(d.view || 'default') + ' with ' + code(d.route) + ' dead - ' + cap(d.reason, 300));
  md.push('');
}
const suppressedDefects = report.reviews.filter((r) => r.suppressed_verdict === 'DEFECT');
if (suppressedDefects.length) {
  md.push('## Reviews that replaced a defect');
  md.push('');
  md.push('A rule refused to report these as defects of the product. The verdict it replaced is recorded so a reader can disagree with it.');
  md.push('');
  for (const r of suppressedDefects) md.push('- ' + code(r.surface) + ' ' + code(r.view || 'default') + ' with ' + code(r.route) + ' dead - would have been DEFECT: ' + cap(r.suppressed_reason || 'no reason recorded', 300));
  md.push('');
}
if (report.reviews.length) {
  md.push('## Reviews');
  md.push('');
  for (const r of report.reviews) md.push('- ' + code(r.surface) + ' ' + code(r.view || 'default') + ' with ' + code(r.route) + ' dead - ' + cap(r.reason, 300));
  md.push('');
}
md.push('## Every probe');
md.push('');
md.push('| Surface | View | Route | Verdict | Why |');
md.push('| --- | --- | --- | --- | --- |');
for (const s of report.surfaces) {
  for (const v of s.views || []) {
    for (const row of v.probed || []) {
      md.push('| ' + code(s.id) + ' | ' + code(v.id) + ' | ' + code(row.route) + ' | ' + row.verdict + ' | ' + cap(row.reason.replace(/\|/g, '/'), 200) + ' |');
    }
  }
}
md.push('');
md.push('## Instrument history');
md.push('');
md.push('v1 compared whole-body text after a fixed 1500 ms settle and reported PASS_FAULT_INJECTION with');
md.push('0 defects while its own clean baseline was still showing ' + code('READING /api/...') + ' placeholders. That');
md.push('verdict is not evidence: the baseline had not finished loading, so a difference could not be');
md.push('told apart from timing noise and an identical render could not be told apart from a surface');
md.push('that had not rendered yet. v2 is the instrument described above.');
md.push('');
md.push('v3 required that no data request at all is open before a load is judged. v4 warmed the daemon');
md.push('before each baseline, recorded the broken region text on every row, and separated a same-text');
md.push('panel from a probe whose clean render already named the failure. v5 walks the states a surface');
md.push('hides behind its own controls and exempts a stream by response content type; both were added');
md.push('after v4 produced the evidence that they were needed, and no attribution rule was relaxed.');
md.push('');
md.push('v6 fixes two readings v5 produced that were the instrument own. The view capture window opened');
md.push('after the control was pressed, so every route a view asks for itself was missed and twenty');
md.push('opened deck views were recorded as having no data source; the window now opens before the click,');
md.push('after the boot phase has stopped asking. Attribution looked only at the first difference between');
md.push('the clean and the broken render, which on a live surface is churn, so one route was passed in one');
md.push('state and called a defect in another; the window is now taken around each failure word the broken');
md.push('render added. A panel hidden in the view under test is recorded instead of judged, and a view that');
md.push('asks for nothing of its own is probed against the routes its render was built from. No');
md.push('attribution rule was relaxed: rule 3 is tighter than it was.');
md.push('');
md.push('v10 stops the boot and activation rules from erasing the verdict they replace. On one tree the boot rule fired on');
md.push('/api/workshop/processes in one run and on /api/thinking in the next, and in both it overwrote a reading the instrument');
md.push('had already measured; the replaced verdict is now recorded on the row, on the review and in the controls, and the message');
md.push('names the load that was unsettled and the requests that were actually blocking rather than an exempt stream.');
md.push('');
fs.writeFileSync(DOC, md.join('\n') + '\n');

console.log('VERDICT ' + report.verdict + ' defects=' + report.defects.length + ' reviews=' + report.reviews.length + ' probes=' + totalProbes + (runFailure ? ' RUN_ABORTED' : ''));

try { await browser.close(); } catch { /* already closed */ }
server.close();
residentGuard.close();
process.exit(report.defects.length === 0 && !instrumentVacuous && !runFailure ? 0 : 1);
