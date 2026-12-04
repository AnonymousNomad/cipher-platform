// LIVE VERIFIER - Cipher WORK, the approved Surface B command centre.
//
// WHAT THIS PROVES
//   1. The WORK surface renders the approved two-state command centre: the
//      RUN state and the RESOURCES state, both complete at 1440x900.
//   2. Every RUN region and every RESOURCES card exists, is visible, and
//      declares the route it reads.
//   3. THE COMPOSITION IS ONE VIEWPORT: the header starts at the top of the
//      window, the ticker is inside the window, and the state radios leave
//      the layout instead of opening a native radio row above the shell.
//   4. THE COMMAND CENTRE RESTS STILL, AND THE ENGINE PULSE IS THE ONLY
//      MOTION IT IS ALLOWED. The resting instrument has zero running
//      animations. The beat is then forced on and must be the single running
//      animation on the surface, and forced off again must return to stillness.
//   5. THE READINGS ARE TRACEABLE. The metric strip values, the memory count
//      and the engine state are checked against the payloads the routes
//      actually returned.
//   6. THE NEGATIVE CONTROL: an unauthenticated read of the same route is
//      REFUSED with 401 ACCESS_REQUIRED.
//
// WHAT THIS DOES NOT PROVE
//   That the operator accepted the composition. The captures are evidence for
//   that decision, not the decision itself.
//
// THE PHASES ARE SEPARATE AND LABELLED
//   PHASE A is the RUN state, PHASE B the RESOURCES state, PHASE C the
//   retained RECORD state. They are captured separately on purpose: one
//   screenshot that quietly contained all three would be a manufactured
//   density.
//
// THE CONSOLE SCOPE
//   The PRODUCT scope declares NO expectations and has ZERO tolerance. The
//   NEGATIVE-CONTROL scope runs in its OWN page, after the product scope, so
//   a deliberate refusal never enters the product error gate.

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { evaluateScope, sameEndpoint } from './lib/console-scope.mjs';
import { measureTextIntegrity } from './lib/text-integrity.mjs';
import { measureObjectiveNote } from './lib/objective-note.mjs';

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const home = path.join('L:/CipherScratch', 'surface-b-' + stamp);
process.env.CIPHER_HOME = home;
process.env.CIPHER_PORT = '8797';
process.env.COVERT_PORT = '8796';
process.env.CIPHER_PRODUCTION = '0';
process.env.CIPHER_ACTOR_WORKER = 'minimax';

const { startServer } = await import('../src/server.mjs');
const { chromium } = await import(pathToFileURL('E:/nodejs/node-v26.4.0-win-x64/node_modules/@playwright/cli/node_modules/playwright-core/index.mjs').href);

const REPO = fileURLToPath(new URL('../', import.meta.url));
const outDir = path.join(REPO, 'artifacts', 'surface-b-live-' + stamp);
fs.mkdirSync(outDir, { recursive: true });
const output = path.join(outDir, 'report.json');
const runShot = path.join(outDir, 'surface-b-run.png');
const resourcesShot = path.join(outDir, 'surface-b-resources.png');
const recordShot = path.join(outDir, 'surface-b-record.png');
const runFullShot = path.join(outDir, 'surface-b-run-full.png');
const resourcesFullShot = path.join(outDir, 'surface-b-resources-full.png');
const runOverflowShot = path.join(outDir, 'surface-b-run-overflow.png');
const resourcesOverflowShot = path.join(outDir, 'surface-b-resources-overflow.png');
const failureShot = path.join(outDir, 'surface-b-failure.png');
// THE LAMP STATES ARE EVIDENCE, NOT ASSERTIONS. Each state the lamp can wear
// is photographed on its own, so the colour on the lens can be judged by eye
// and not only read from a DOM attribute.
const lampDecodeShot = path.join(outDir, 'surface-b-lamp-decode.png');
const lampWebShot = path.join(outDir, 'surface-b-lamp-web.png');
const lampClosedShot = path.join(outDir, 'surface-b-lamp-closed.png');

const RUN_REGIONS = [
  'cc-mission-rail', 'cc-objective', 'cc-gates', 'cc-timeline', 'cc-engine-pulse',
  'cc-model-identity', 'cc-live-metrics', 'cc-approval', 'cc-memory',
];
const SPEAKING_PANELS = [
  ['cc-objective', 'cc-say-objective'],
  ['cc-timeline', 'cc-say-timeline'],
  ['cc-engine-pulse', 'cc-say-pulse'],
  ['cc-model-identity', 'cc-say-model'],
  ['cc-live-metrics', 'cc-say-metrics'],
  ['cc-approval', 'cc-say-approval'],
  ['cc-memory', 'cc-say-memory'],
  ['cc-activity-sect', 'cc-say-activity'],
  ['cc-current-sect', 'cc-say-current'],
  ['cc-authority', 'cc-say-authority'],
];
const RESOURCE_CARDS = [
  'rc-engine', 'rc-roster', 'rc-claw', 'rc-host', 'rc-storage',
  'rc-memory', 'rc-processes', 'rc-egress', 'rc-eventlog',
];
const ROUTES = [
  '/api/goals?status=all&limit=20', '/api/plan/current', '/api/engine', '/api/models',
  '/api/pending', '/api/memory', '/api/delegation', '/api/delegation/continuity',
  '/api/workshop/telemetry', '/api/workshop/project-status', '/api/workshop/processes?limit=6',
];

// THE SETTLE AND THE AMBIGUITY WINDOW. The surface refreshes on a timer, so
// the DOM snapshot must be taken while no route response is in flight: the
// last response may not have been rendered yet. The snapshot waits for the
// route responses to go quiet, and a response that arrived within the
// ambiguity window before the snapshot cannot prove which value was rendered.
const QUIET_MS = 1500;
const SETTLE_TIMEOUT_MS = 30000;
const AMBIGUITY_WINDOW_MS = 400;

const settleForQuiet = async (quietMs, timeoutMs) => {
  const started = Date.now();
  const deadline = started + timeoutMs;
  let seen = -1;
  let quietSince = started;
  while (Date.now() < deadline) {
    const total = telemetryCaptures.length + delegationCaptures.length + processCaptures.length
      + memoryCaptures.length + engineCaptures.length;
    if (total !== seen) { seen = total; quietSince = Date.now(); }
    else if (Date.now() - quietSince >= quietMs) {
      return { settled: true, quiet_ms: Date.now() - quietSince, waited_ms: Date.now() - started };
    }
    await page.waitForTimeout(100);
  }
  return { settled: false, quiet_ms: 0, waited_ms: Date.now() - started };
};

const parseJsonBody = (text) => {
  try { return JSON.parse(text); } catch (error) { return null; }
};

let server = null;
let browser = null;
let browserContext = null;
let page = null;
let failure = null;
let runGeometry = null;
let resourcesGeometry = null;
let runRegions = [];
let resourceCards = [];
let animationSamples = [];
let recordAnimation = null;
let rawPayloads = {};
let honesty = null;
let fieldUnitHome = '';
let bodyTextRun = '';
let bodyTextResources = '';
let chromeText = '';
let negatives = {};
let stateSwitch = null;
let bodyTextRecord = '';
let telemetryCaptures = [];
let delegationCaptures = [];
let processCaptures = [];
let memoryCaptures = [];
let engineCaptures = [];
let pendingCaptures = [];
let turnCaptures = [];
let statusStrip = null;
let lampPositive = null;
let lampColumn = null;
let speak = null;
let beatRunning = [];
let restRunning = [];
let beatSeen = false;
let beatForeign = [];
let beatPositive = null;
let approvalExpectedVisible = false;
let report_pending = null;
let domReadAt = 0;
let settleInfo = null;
let processDom = null;
let processDomAt = 0;
let gateEvidence = null;
let stripBinding = null;
let overflow = null;
const productConsoleEntries = [];
const negativeConsoleEntries = [];
const productFailedResponses = [];
const negativeFailedResponses = [];

const measureAnimations = () => page.evaluate(() => {
  const list = document.getAnimations ? document.getAnimations() : [];
  return {
    count: list.length,
    items: list.map((animation) => {
      const target = animation.effect && animation.effect.target ? animation.effect.target : null;
      return {
        name: typeof animation.animationName === 'string' ? animation.animationName : null,
        kind: animation.constructor && animation.constructor.name ? animation.constructor.name : 'UNKNOWN',
        target: target ? (target.id || target.className || target.tagName) : null,
        play_state: animation.playState || null,
      };
    }),
  };
});

const inspect = (ids) => page.evaluate((wanted) => wanted.map((id) => {
  const node = document.getElementById(id);
  if (!node) return { id, present: false, visible: false, within_viewport: false, clipped: false, route: null, text: null };
  const rect = node.getBoundingClientRect();
  const within = rect.left >= -1 && rect.top >= -1 && rect.right <= window.innerWidth + 1 && rect.bottom <= window.innerHeight + 1;
  return {
    id,
    present: true,
    visible: rect.width > 0 && rect.height > 0,
    within_viewport: within,
    clipped: node.scrollHeight > node.clientHeight + 2,
    contains_undefined: /undefined/.test(String(node.innerText || '')),
    client_height: node.clientHeight,
    scroll_height: node.scrollHeight,
    route: node.getAttribute('data-route'),
    left: Math.round(rect.left),
    right: Math.round(rect.right),
    top: Math.round(rect.top),
    bottom: Math.round(rect.bottom),
    width: Math.round(rect.width),
    height: Math.round(rect.height),
    text: String(node.innerText || '').replace(/\s+/g, ' ').slice(0, 160),
  };
}), ids);

const geometry = () => page.evaluate(() => {
  const rect = (node) => {
    if (!node) return null;
    const r = node.getBoundingClientRect();
    return { left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom), width: Math.round(r.width), height: Math.round(r.height) };
  };
  const radios = Array.from(document.querySelectorAll('.cc-state-input'));
  return {
    viewport: { width: window.innerWidth, height: window.innerHeight },
    topbar: rect(document.querySelector('.topbar')),
    subbar: rect(document.querySelector('.subbar')),
    ticker: rect(document.querySelector('.ticker')),
    runview: rect(document.getElementById('cc-run')),
    resview: rect(document.getElementById('cc-res')),
    recordview: rect(document.getElementById('cc-record')),
    radios: radios.map(rect),
    radio_row_visible: radios.some((r) => r && r.width > 2 && r.height > 2),
    body_scroll_height: document.body.scrollHeight,
    body_scrolls: document.body.scrollHeight > window.innerHeight + 2,
    scrollers: ['cc-run', 'cc-res', 'cc-record'].map((id) => {
      const node = document.getElementById(id);
      return { id, client_height: node ? node.clientHeight : null, scroll_height: node ? node.scrollHeight : null, scrolls: node ? node.scrollHeight > node.clientHeight + 2 : null };
    }),
    columns: ['.missions', '.runmain', '.instruments'].map((selector) => {
      const node = document.querySelector(selector);
      return { selector, client_height: node ? node.clientHeight : null, scroll_height: node ? node.scrollHeight : null, scrolls: node ? node.scrollHeight > node.clientHeight + 2 : null };
    }),
  };
});
// THE OVERFLOW IS EVIDENCE, NOT AN EXCUSE. A column that scrolls inside the
// shell hides content below the fold, and a full-page screenshot would not
// show it. When a column scrolls, the verifier scrolls it to its end,
// captures that state under its own name and reports it.
const captureOverflow = async (selectors, shotPath) => {
  const columns = await page.evaluate((wanted) => wanted.map((selector) => {
    const node = document.querySelector(selector);
    return { selector, scrolls: node ? node.scrollHeight > node.clientHeight + 2 : false, client_height: node ? node.clientHeight : null, scroll_height: node ? node.scrollHeight : null };
  }), selectors);
  const scrolled = columns.some((column) => column.scrolls);
  if (scrolled) {
    await page.evaluate((wanted) => { wanted.forEach((selector) => { const node = document.querySelector(selector); if (node) node.scrollTop = node.scrollHeight; }); }, selectors);
    await page.waitForTimeout(500);
    await page.screenshot({ path: shotPath });
    await page.evaluate((wanted) => { wanted.forEach((selector) => { const node = document.querySelector(selector); if (node) node.scrollTop = 0; }); }, selectors);
    await page.waitForTimeout(200);
  }
  return { scrolled, columns, capture: scrolled ? shotPath : null };
};

let textIntegrityRun = null;
let textIntegrityResources = null;
let engineChip = null;
let objectiveNote = null;

try {
  fs.mkdirSync(home, { recursive: true });
  ({ server } = await startServer());
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  browserContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  page = await browserContext.newPage();
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    const location = message.location ? message.location() : null;
    productConsoleEntries.push({ kind: 'console', type: 'error', text: message.text(), url: location && location.url ? location.url : null });
  });
  page.on('pageerror', (error) => {
    productConsoleEntries.push({ kind: 'pageerror', type: 'error', text: String(error && error.stack ? error.stack : error), url: null });
  });
  page.on('response', async (response) => {
    const status = response.status();
    if (status >= 400) {
      productFailedResponses.push({ status, method: response.request().method(), url: response.url() });
    }
    // THE EXACT PAYLOAD THE PAGE RENDERED FROM. The metric strip is compared
    // against the response body the browser actually received, not against a
    // later sample that merely shares a field name.
    const url = response.url();
    const seenAt = Date.now();
    const isTelemetry = url.includes('/api/workshop/telemetry');
    const isProcesses = url.includes('/api/workshop/processes');
    const isDelegation = url.includes('/api/delegation') && !url.includes('/api/delegation/continuity');
    const isMemory = url.endsWith('/api/memory');
    const isEngine = url.endsWith('/api/engine');
    const isPending = url.endsWith('/api/pending');
    const isTurn = url.endsWith('/api/turn');
    if (!isTelemetry && !isProcesses && !isDelegation && !isMemory && !isEngine && !isPending && !isTurn) return;
    try {
      const body = await response.text();
      const capture = { at: seenAt, url, status, body };
      if (isTelemetry) telemetryCaptures.push(capture);
      else if (isProcesses) processCaptures.push(capture);
      else if (isMemory) memoryCaptures.push(capture);
      else if (isEngine) engineCaptures.push(capture);
      else if (isPending) pendingCaptures.push(capture);
      else if (isTurn) turnCaptures.push(capture);
      else delegationCaptures.push(capture);
    } catch { /* the body may be unavailable after navigation */ }
  });

  await page.goto('http://127.0.0.1:8797/desktop/work.html', { waitUntil: 'domcontentloaded', timeout: 120000 });
  // THE FIRST PAINT. The surface answers its routes asynchronously, so the
  // verifier waits for the command centre to have RENDERED, not merely for
  // the document to exist. A capture taken before the first render would be
  // the empty shell, not the product.
  await page.waitForFunction(() => {
    const gates = document.querySelectorAll('#cc-gates .step');
    const rail = document.getElementById('cc-mission-list');
    const strip = document.getElementById('cc-s-cpu');
    const railText = rail ? String(rail.textContent || '') : '';
    const stripText = strip ? String(strip.textContent || '').trim() : '';
    return gates.length === 6
      && railText.indexOf('READING /api/goals') < 0
      && stripText.length > 0
      && stripText !== '-'
      && stripText.indexOf('READING') < 0;
  }, undefined, { timeout: 90000 });
  await page.waitForTimeout(1200);

  // ---- PHASE A: THE RUN STATE -----------------------------------------
  runRegions = await inspect(RUN_REGIONS);
  runGeometry = await geometry();
  bodyTextRun = (await page.locator('body').innerText()).slice(0, 9000);
  chromeText = await page.evaluate(() => {
    const parts = [document.title || ''];
    const pick = (selector) => { document.querySelectorAll(selector).forEach((node) => parts.push(node.textContent || '')); };
    pick('.topbar'); pick('.lx-nav'); pick('.state-switch'); pick('.subbar'); pick('.ticker');
    return parts.join(' | ');
  });
  fieldUnitHome = await page.evaluate(() => {
    const node = document.getElementById('home-out');
    return node ? String(node.textContent || '').trim() : '';
  });
  // A VERDICT THAT CANNOT BE READ IS NOT A VERDICT. The gate verdict is
  // measured as RENDERED GEOMETRY, not as a DOM string: an element whose
  // scroll width exceeds its client width is cut off on screen even though
  // the DOM still holds the whole sentence.
  textIntegrityRun = await page.evaluate(measureTextIntegrity);
  // THE PLAN-OF-RECORD NOTE MUST BE ON SCREEN. The DOM proves the string
  // exists; the rendered measurement proves the operator can read it.
  objectiveNote = await page.evaluate(measureObjectiveNote);
  // THE CHIP AND THE CARD MUST AGREE. Both read /api/engine; if the topbar
  // chip says something else, the composition contradicts itself on screen.
  engineChip = await page.evaluate(() => {
    const chip = document.getElementById('eng');
    const label = document.getElementById('eng-text');
    const pulse = document.getElementById('cc-pulse-big');
    const cap = document.getElementById('cap-at');
    const sysRows = document.getElementById('sys-rows');
    const engRows = document.getElementById('eng-rows');
    return {
      chip_present: Boolean(chip) && Boolean(label),
      chip_text: label ? String(label.textContent || '').trim() : null,
      chip_class: chip ? String(chip.className || '') : null,
      pulse_text: pulse ? String(pulse.textContent || '').trim() : null,
      retained_cap_at: cap ? String(cap.textContent || '').trim() : null,
      retained_sys_rows_len: sysRows ? String(sysRows.textContent || '').trim().length : null,
      retained_eng_rows_len: engRows ? String(engRows.textContent || '').trim().length : null,
      retained_eng_rows_text: engRows ? String(engRows.textContent || '').trim().slice(0, 200) : null,
    };
  });
  await page.screenshot({ path: runShot });
  await page.screenshot({ path: runFullShot, fullPage: true });
  for (let sample = 0; sample < 3; sample += 1) {
    animationSamples.push(await measureAnimations());
    await page.waitForTimeout(400);
  }

  // THE HEARTBEAT CONTROL. The beat is not asserted, it is exercised. The
  // surface re-asserts the beat state every second from the token evidence it
  // holds, so a single forced sample races that timer; the control therefore
  // samples across a window while holding the attribute and requires: at least
  // one sample shows the beat, NO sample ever shows any other animation, and
  // every sample after restoring is still. A surface that merely never moves
  // would pass a stillness check and fail this one.
  const beatBefore = await page.evaluate(() => {
    const panel = document.getElementById('cc-engine-pulse');
    return panel ? panel.getAttribute('data-beat') : null;
  });
  const beatSamples = [];
  for (let sample = 0; sample < 12; sample += 1) {
    await page.evaluate(() => {
      const panel = document.getElementById('cc-engine-pulse');
      if (panel) panel.setAttribute('data-beat', 'true');
    });
    await page.waitForTimeout(60);
    beatSamples.push(await measureAnimations());
  }
  beatRunning = beatSamples.reduce((all, sample) => all.concat(sample.items.filter((item) => item.play_state === 'running')), []);
  beatSeen = beatRunning.some((item) => item.name === 'cc-beat' && item.target === 'cc-beat');
  beatForeign = beatRunning.filter((item) => !(item.name === 'cc-beat' && item.target === 'cc-beat'));
  await page.evaluate((value) => {
    const panel = document.getElementById('cc-engine-pulse');
    if (panel) panel.setAttribute('data-beat', value == null ? 'false' : value);
  }, beatBefore);
  const restSamples = [];
  for (let sample = 0; sample < 6; sample += 1) {
    await page.waitForTimeout(60);
    restSamples.push(await measureAnimations());
  }
  restRunning = restSamples.reduce((all, sample) => all.concat(sample.items.filter((item) => item.play_state === 'running')), []);

  // THE POSITIVE BEAT CONTROL. The control above proves the binding and the
  // exclusivity. This one proves the DECISION: a token event on the live
  // stream is what turns the beat on. No engine runs in this isolated home, so
  // a fresh page is opened with its EventSource captured and a synthetic
  // thinking frame is dispatched on it. That exercises the real listener
  // path. It does NOT prove that the engine emits such frames - only that the
  // surface answers them when they arrive.
  await browserContext.addInitScript(() => {
    const Real = window.EventSource;
    window.__ccStreams = [];
    window.EventSource = class extends Real {
      constructor(url) { super(url); window.__ccStreams.push(this); }
    };
  });
  const beatPage = await browserContext.newPage();
  await beatPage.goto('http://127.0.0.1:8797/desktop/work.html', { waitUntil: 'domcontentloaded', timeout: 120000 });
  await beatPage.waitForFunction(() => document.querySelectorAll('#cc-gates .step').length === 6, undefined, { timeout: 90000 });
  await beatPage.waitForTimeout(1500);
  const beforeBeat = await beatPage.evaluate(() => {
    const panel = document.getElementById('cc-engine-pulse');
    return { beat: panel ? panel.getAttribute('data-beat') : null, streams: (window.__ccStreams || []).length };
  });
  // The surface opens more than one event stream - the command centre's own
  // reader and the retained record stack's. The frame is dispatched on every
  // captured stream so the command centre's real listener cannot be missed by
  // an ordering assumption.
  await beatPage.evaluate(() => {
    const streams = window.__ccStreams || [];
    const frame = JSON.stringify({ type: 'turn.thinking', at: new Date().toISOString() });
    streams.forEach((stream) => { stream.dispatchEvent(new MessageEvent('message', { data: frame })); });
  });
  await beatPage.waitForTimeout(200);
  const afterBeat = await beatPage.evaluate(() => {
    const panel = document.getElementById('cc-engine-pulse');
    const running = (document.getAnimations ? document.getAnimations() : [])
      .filter((animation) => animation.playState === 'running')
      .map((animation) => ({
        name: animation.animationName,
        target: animation.effect && animation.effect.target ? animation.effect.target.id : null,
      }));
    return { beat: panel ? panel.getAttribute('data-beat') : null, running };
  });
  beatPositive = { before: beforeBeat, after: afterBeat };

  // THE LAMP ANSWERS THE TRUTH LAYER. The same captured streams receive a
  // turn frame in the exact shape the daemon publishes, then a real tool
  // event, then a closed-turn receipt carrying a measured rate. The lamp must
  // answer each one. This exercises the listener path; it does not prove the
  // engine emits such frames - only that the surface answers them when they
  // arrive, and that the beat tempo follows the receipt.
  const lampBefore = await beatPage.evaluate(() => {
    const lamp = document.getElementById('cc-lamp');
    return { act: lamp ? lamp.getAttribute('data-act') : null, cls: lamp ? lamp.getAttribute('data-cls') : null };
  });
  await beatPage.evaluate(() => {
    const streams = window.__ccStreams || [];
    const frame = JSON.stringify({
      type: 'turn', state: 'open', phase: 'decode', at: new Date().toISOString(), tokens: null, tps: null,
      tps_source: null, ttft_ms: null, activity: null, turn_id: 'verify-turn', source: 'chat', outcome: null, reason: null,
    });
    streams.forEach((stream) => { stream.dispatchEvent(new MessageEvent('message', { data: frame })); });
  });
  await beatPage.waitForTimeout(200);
  const lampDecode = await beatPage.evaluate(() => {
    const lamp = document.getElementById('cc-lamp');
    const word = document.getElementById('cc-act-word');
    return {
      act: lamp ? lamp.getAttribute('data-act') : null,
      cls: lamp ? lamp.getAttribute('data-cls') : null,
      word: word ? String(word.textContent || '').trim() : '',
    };
  });
  await beatPage.locator('#cc-status').screenshot({ path: lampDecodeShot });
  await beatPage.evaluate(() => {
    const streams = window.__ccStreams || [];
    const at = new Date().toISOString();
    const outside = JSON.stringify({
      type: 'turn', state: 'open', phase: null, at, tokens: null, tps: null, tps_source: null,
      ttft_ms: null, activity: 'task', turn_id: 'verify-turn', source: 'chat', outcome: null, reason: null,
    });
    const tool = JSON.stringify({
      type: 'execution.trace', traceId: 'verify-trace',
      event: {
        id: 'verify-event', at, kind: 'tool.execution.started',
        data: { tool: 'browser_search', args: {}, status: 'awaiting-authority-and-execution' },
      },
    });
    streams.forEach((stream) => {
      stream.dispatchEvent(new MessageEvent('message', { data: outside }));
      stream.dispatchEvent(new MessageEvent('message', { data: tool }));
    });
  });
  await beatPage.waitForTimeout(200);
  const lampWeb = await beatPage.evaluate(() => {
    const lamp = document.getElementById('cc-lamp');
    const word = document.getElementById('cc-act-word');
    return {
      act: lamp ? lamp.getAttribute('data-act') : null,
      cls: lamp ? lamp.getAttribute('data-cls') : null,
      word: word ? String(word.textContent || '').trim() : '',
    };
  });
  await beatPage.locator('#cc-status').screenshot({ path: lampWebShot });
  await beatPage.evaluate(() => {
    const streams = window.__ccStreams || [];
    const frame = JSON.stringify({
      type: 'turn', state: 'closed', phase: null, at: new Date().toISOString(), tokens: 12, tps: 24.5,
      tps_source: 'engine', ttft_ms: 120, activity: 'task', turn_id: 'verify-turn', source: 'chat', outcome: 'ok', reason: null,
    });
    streams.forEach((stream) => { stream.dispatchEvent(new MessageEvent('message', { data: frame })); });
  });
  await beatPage.waitForTimeout(200);
  const lampClosed = await beatPage.evaluate(() => {
    const lamp = document.getElementById('cc-lamp');
    const word = document.getElementById('cc-act-word');
    const rate = document.getElementById('cc-rate');
    const panel = document.getElementById('cc-engine-pulse');
    return {
      act: lamp ? lamp.getAttribute('data-act') : null,
      word: word ? String(word.textContent || '').trim() : '',
      rate: rate ? String(rate.textContent || '').trim() : '',
      beat_ms: panel ? panel.style.getPropertyValue('--cc-beat-ms') : null,
      beat_amp: panel ? panel.style.getPropertyValue('--cc-beat-amp') : null,
    };
  });
  await beatPage.locator('#cc-status').screenshot({ path: lampClosedShot });
  // THE SENTENCE COLUMN IS FIXED. The act word changes length from WEB to
  // NEEDS YOU, so the plain sentence must not slide sideways when the act
  // changes. The widest word the surface can show is measured here; the
  // sentence must not move, and the word must be restored untouched.
  lampColumn = await beatPage.evaluate(() => {
    const word = document.getElementById('cc-act-word');
    const line = document.getElementById('cc-status-line');
    if (!word || !line) return null;
    const original = word.textContent;
    const before = line.getBoundingClientRect().left;
    word.textContent = 'NEEDS YOU';
    const widest = { left: line.getBoundingClientRect().left, word_width: word.getBoundingClientRect().width };
    word.textContent = original;
    return { word: String(original || '').trim(), before, widest, after: line.getBoundingClientRect().left };
  });
  lampPositive = { before: lampBefore, decode: lampDecode, web: lampWeb, closed: lampClosed };
  await beatPage.close();

  // THE APPROVAL PANEL IS CONDITIONAL BY DESIGN. It is drawn only when the
  // route answered with at least one open decision, or when the route did not
  // answer at all - a failure is never hidden. The expectation is taken from
  // the payload the browser actually received, not from the DOM.
  const pendingLatest = pendingCaptures.length ? pendingCaptures[pendingCaptures.length - 1] : null;
  let pendingAnswered = false;
  let pendingOpen = 0;
  if (pendingLatest && pendingLatest.status === 200) {
    const parsed = parseJsonBody(pendingLatest.body);
    if (parsed) {
      pendingAnswered = true;
      const list = Array.isArray(parsed.pending) ? parsed.pending : [];
      pendingOpen = typeof parsed.count === 'number' ? parsed.count : list.length;
    }
  }
  approvalExpectedVisible = !pendingAnswered || pendingOpen > 0;

  // EVERY PANEL SPEAKS ONE PLAIN SENTENCE AND STATES WHETHER ITS ROUTE
  // ANSWERED. The sentence is the operator's plain reading; the attribute is
  // the shape rule. Both are measured, not asserted.
  speak = await page.evaluate((pairs) => pairs.map((pair) => {
    const panel = document.getElementById(pair[0]);
    const line = document.getElementById(pair[1]);
    return {
      panel: pair[0],
      line: pair[1],
      present: Boolean(panel),
      answered: panel ? panel.getAttribute('data-answered') : null,
      line_present: Boolean(line),
      line_text: line ? String(line.textContent || '').trim() : '',
      line_visible: line ? line.getBoundingClientRect().height > 0 : false,
    };
  }), SPEAKING_PANELS);
  // THE STATUS STRIP IS MEASURED, NOT ASSERTED. It must exist, be visible, be
  // inside the viewport, declare the route it reads, and carry a word.
  statusStrip = await page.evaluate(() => {
    const node = document.getElementById('cc-status');
    if (!node) return { present: false };
    const rect = node.getBoundingClientRect();
    const lamp = document.getElementById('cc-lamp');
    return {
      present: true,
      visible: rect.width > 0 && rect.height > 0,
      within_viewport: rect.left >= -1 && rect.top >= -1 && rect.right <= window.innerWidth + 1 && rect.bottom <= window.innerHeight + 1,
      route: node.getAttribute('data-route'),
      answered: node.getAttribute('data-answered'),
      word: String((document.getElementById('cc-act-word') || {}).textContent || '').trim(),
      sentence: String((document.getElementById('cc-status-line') || {}).textContent || '').trim(),
      rate: String((document.getElementById('cc-rate') || {}).textContent || '').trim(),
      act: lamp ? lamp.getAttribute('data-act') : null,
      cls: lamp ? lamp.getAttribute('data-cls') : null,
    };
  });
  report_pending = { answered: pendingAnswered, open: pendingOpen, approval_expected_visible: approvalExpectedVisible };
  overflow = overflow || {};
  overflow.run = await captureOverflow(['.missions', '.runmain', '.instruments'], runOverflowShot);

  // ---- PHASE B: THE RESOURCES STATE ------------------------------------
  await page.locator('.state-switch label[for=tab-res]').click();
  await page.waitForFunction(() => {
    const node = document.getElementById('cc-res');
    if (!node) return false;
    const rect = node.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }, undefined, { timeout: 20000 });
  await page.waitForTimeout(1800);
  textIntegrityResources = await page.evaluate(measureTextIntegrity);
  resourceCards = await inspect(RESOURCE_CARDS);
  processDomAt = Date.now();
  processDom = await page.evaluate(() => {
    const host = document.getElementById('rc-processes-list');
    const rows = host ? Array.from(host.querySelectorAll('.proc')).map((row) => ({
      name: String((row.querySelector('span') || {}).textContent || '').trim(),
      pid: String((row.querySelector('b') || {}).textContent || '').trim(),
      detail: String((row.querySelector('em') || {}).textContent || '').trim(),
    })) : [];
    const moreNode = host ? host.querySelector('.cc-more') : null;
    const leadNode = document.getElementById('rc-processes-lead');
    const stateNode = document.getElementById('rc-processes-state');
    return {
      rows,
      more: moreNode ? String(moreNode.textContent || '').trim() : '',
      lead: leadNode ? String(leadNode.textContent || '').trim() : '',
      state: stateNode ? String(stateNode.textContent || '').trim() : '',
    };
  });
  resourcesGeometry = await geometry();
  bodyTextResources = (await page.locator('body').innerText()).slice(0, 9000);
  await page.screenshot({ path: resourcesShot });
  await page.screenshot({ path: resourcesFullShot, fullPage: true });
  overflow.resources = await captureOverflow(['#cc-res'], resourcesOverflowShot);

  // THE RAW PAYLOADS ARE NOW FETCHED BELOW, AFTER THE DOM SNAPSHOT, so the
  // verifier own fetch can never be mistaken for a response the surface
  // rendered. THEY ARE REFERENCE ONLY: they never bind a rendered reading.

  // ---- THE GATE LADDER IS EVIDENCE-BOUND --------------------------------
  // The ladder is re-derived from the routes and compared with what the DOM
  // says. A gate counts only when a RECORDED step names it and the goal's
  // attempts for that step supply the verdict. Position is never evidence.
  gateEvidence = await page.evaluate(async () => {
    const GATES = ['PROFILE', 'MEASURE', 'PATCH', 'TEST', 'VERIFY', 'REPORT'];
    const read = async (route) => {
      try { const response = await fetch(route, { credentials: 'same-origin' }); return await response.json(); } catch (error) { return null; }
    };
    const planPayload = await read('/api/plan/current');
    const goalsPayload = await read('/api/goals?status=all&limit=20');
    const steps = planPayload && planPayload.plan && Array.isArray(planPayload.plan.steps) ? planPayload.plan.steps : [];
    const goalList = goalsPayload && Array.isArray(goalsPayload.goals) ? goalsPayload.goals : [];
    const attempts = [];
    for (const goal of goalList) {
      if (goal && Array.isArray(goal.attempts)) for (const attempt of goal.attempts) attempts.push(attempt);
    }
    const chips = Array.from(document.querySelectorAll('#cc-gates .step')).map((node) => {
      const label = node.querySelector('.sl');
      const verdict = node.querySelector('.sb');
      return {
        gate: String(label ? label.textContent || '' : '').replace(/\s+/g, ' ').trim(),
        rendered: String(verdict ? verdict.textContent || '' : '').replace(/\s+/g, ' ').trim(),
      };
    });
    const rows = chips.map((chip) => {
      const wanted = chip.gate.toLowerCase();
      let step = null;
      for (const candidate of steps) {
        if (!candidate) continue;
        const id = String(candidate.id || '').toLowerCase();
        const objective = String(candidate.objective || '').toLowerCase();
        if (id === wanted || objective.indexOf(wanted) >= 0) { step = candidate; break; }
      }
      let expected = 'NO STEP NAMED ' + chip.gate;
      let basis = 'NO RECORDED STEP NAMES THIS GATE';
      if (step) {
        const matching = attempts.filter((attempt) => attempt && String(attempt.step_id || '') === String(step.id || ''));
        if (!matching.length) {
          expected = 'NOT EVALUATED - NO ATTEMPT RECORDED';
          basis = 'RECORDED STEP ' + String(step.id || '') + ' HAS NO ATTEMPT';
        } else {
          const last = matching[matching.length - 1];
          const verdict = String(last.verdict || 'UNVERIFIED').toUpperCase();
          const stepId = String(last.step_id || step.id || '');
          expected = (verdict === 'VERIFIED' || verdict === 'PASS' || verdict === 'PASSED' || verdict === 'DONE')
            ? 'VERIFIED - ' + stepId
            : (verdict === 'FAILED' || verdict === 'ERROR' ? 'FAILED - ' + stepId : verdict + ' - ' + stepId);
          basis = 'RECORDED ATTEMPT ON STEP ' + stepId;
        }
      }
      return { gate: chip.gate, rendered: chip.rendered, expected, basis, ok: chip.rendered === expected, step_id: step ? step.id : null };
    });
    return {
      chip_count: chips.length,
      expected_gate_count: GATES.length,
      rows,
      all_bound: rows.length === GATES.length && rows.every((row) => row.ok),
      plan_step_count: steps.length,
      attempt_count: attempts.length,
    };
  });

  // ---- THE METRIC CELLS, READ BACK FROM THE DOM ------------------------
  // The cells are read here and compared in Node against the EXACT response
  // bodies the browser received for those routes. This is the ONE DOM
  // SNAPSHOT: the honesty diagnostics are derived from it and from the
  // responses that arrived before it, never from a later fetch.
  settleInfo = await settleForQuiet(QUIET_MS, SETTLE_TIMEOUT_MS);
  domReadAt = Date.now();
  stripBinding = await page.evaluate(() => {
    const ids = [
      'cc-s-cpu', 'cc-s-ram', 'cc-s-disk', 'cc-s-gpu', 'cc-s-net', 'cc-s-delegation',
      'cc-s-cpu-s', 'cc-s-ram-s', 'cc-s-disk-s', 'cc-s-gpu-s', 'cc-s-net-s', 'cc-s-delegation-s',
      'cc-m-cpu', 'cc-m-ram', 'cc-m-disk', 'cc-m-net', 'cc-m-gpu',
      'cc-snapshot-at', 'cc-memory-count', 'cc-pulse-big', 'cc-chip-name', 'cc-model-state', 'cc-metrics-state',
    ];
    const out = {};
    for (const id of ids) {
      const node = document.getElementById(id);
      out[id] = node ? String(node.textContent || '').trim() : null;
    }
    return out;
  });

  // ---- THE RAW PAYLOADS: REFERENCE ONLY ---------------------------------
  // These are fetched AFTER the DOM snapshot on purpose. A verifier own
  // fetch is a different sample from the one the surface rendered, so it is
  // recorded for the reader and it never binds a rendered reading.
  rawPayloads = await page.evaluate(async (routes) => {
    const out = {};
    for (const route of routes) {
      try {
        const response = await fetch(route, { credentials: 'same-origin' });
        const text = await response.text();
        out[route] = { status: response.status, body: text.slice(0, 6000) };
      } catch (error) {
        out[route] = { status: 0, body: String(error) };
      }
    }
    return out;
  }, ROUTES);

  // ---- PHASE C: THE RETAINED RECORD STATE -----------------------------
  await page.locator('.state-switch label[for=tab-record]').click();
  await page.waitForFunction(() => {
    const node = document.getElementById('cc-record');
    if (!node) return false;
    const rect = node.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }, undefined, { timeout: 20000 });
  await page.waitForTimeout(1200);
  recordAnimation = await measureAnimations();
  bodyTextRecord = (await page.locator('body').innerText()).slice(0, 9000);
  await page.screenshot({ path: recordShot });

  stateSwitch = await page.evaluate(() => {
    const active = document.querySelector('.state-switch .tab[aria-current], .state-switch .tab.on');
    const checked = Array.from(document.querySelectorAll('.cc-state-input')).filter((node) => node.checked).map((node) => node.getAttribute('data-state'));
    const labels = Array.from(document.querySelectorAll('.state-switch .tab')).map((node) => String(node.textContent || '').replace(/\s+/g, ' ').trim());
    return { checked: checked, labels: labels, active: active ? String(active.textContent || '').trim() : null };
  });
  // ---- PHASE D: THE NEGATIVE-CONTROL SCOPE ----------------------------
  // The negative controls run AFTER the product scope, in their OWN page.
  // Chromium logs every non-2xx response as a console error, so the refusal
  // this verifier deliberately provokes is echoed into the console. The
  // PRODUCT scope above is closed and unexcused; here the echo is attributed
  // to the refusal that actually happened, on exact URL + exact status.
  const NEGATIVE_URL = 'http://127.0.0.1:8797/__surface_b_negative__.html';
  await browserContext.route(NEGATIVE_URL, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'text/html; charset=utf-8',
      body: '<!doctype html><meta charset=utf-8><title>surface b negative control</title><p>negative control</p>',
    });
  });
  const negativePage = await browserContext.newPage();
  negativePage.on('console', (message) => {
    if (message.type() !== 'error') return;
    const location = message.location ? message.location() : null;
    negativeConsoleEntries.push({ kind: 'console', type: 'error', text: message.text(), url: location && location.url ? location.url : null });
  });
  negativePage.on('pageerror', (error) => {
    negativeConsoleEntries.push({ kind: 'pageerror', type: 'error', text: String(error && error.stack ? error.stack : error), url: null });
  });
  negativePage.on('response', (response) => {
    if (response.status() >= 400) {
      negativeFailedResponses.push({ status: response.status(), method: response.request().method(), url: response.url() });
    }
  });
  await negativePage.goto(NEGATIVE_URL, { waitUntil: 'domcontentloaded', timeout: 120000 });
  const readFetch = async (url) => {
    try {
      const res = await fetch(url);
      const body = await res.text().catch(() => '');
      return { status: res.status, body: body.slice(0, 200) };
    } catch (error) {
      return { status: null, body: String(error) };
    }
  };
  // (a) NO SESSION AT ALL. A plain node-side fetch carries no cookie, so the
  // route must refuse rather than answer.
  negatives.unauthenticated_goals = await readFetch('http://127.0.0.1:8797/api/goals');
  negatives.unauthenticated_engine = await readFetch('http://127.0.0.1:8797/api/engine');
  // (b) A BROWSER FETCH WITH THE CREDENTIALS DELIBERATELY OMITTED. The page
  // is same-origin, so this is a same-origin GET that carries no session.
  negatives.omitted_credentials = await negativePage.evaluate(async () => {
    const res = await fetch('/api/goals', { credentials: 'omit' });
    const body = await res.text().catch(() => '');
    return { status: res.status, body: body.slice(0, 200) };
  });
  await negativePage.close();
  await browserContext.unroute(NEGATIVE_URL);
} catch (error) {
  failure = String(error && (error.stack || error.message) ? (error.stack || error.message) : error);
  if (page) {
    try { await page.screenshot({ path: failureShot }); } catch { /* the capture is best effort */ }
  }
} finally {
  if (browser) await browser.close().catch(() => {});
  if (server) await new Promise((resolve) => server.close(resolve));
}

// ---- THE PORT MUST BE RELEASED -----------------------------------------
let portClosed = false;
try {
  await fetch('http://127.0.0.1:8797/desktop/work.html', { signal: AbortSignal.timeout(2000) });
} catch {
  portClosed = true;
}

// ---- THE METRIC CELLS BOUND TO THEIR NAMED SIGNALS ---------------------
// Each cell is compared against the EXACT telemetry response body the
// browser received, and the DOM's own snapshot stamp identifies WHICH of
// those samples the strip was rendered from. A number that belongs to a
// different signal cannot pass: it is not the value of the named signal.
const INVENTED_READINGS = ['28.4', '22.4', '1,284', '43.6', '912', '36.4', '13.8', '0:8x', '1:63', '2:8x', 'ILLUSTRATIVE'];
const telemetrySamples = telemetryCaptures.map((capture) => {
  try { return { at: capture.at, status: capture.status, payload: JSON.parse(capture.body) }; } catch { return null; }
}).filter(Boolean);
const delegationSamples = delegationCaptures.map((capture) => {
  try { return { at: capture.at, status: capture.status, payload: JSON.parse(capture.body) }; } catch { return null; }
}).filter(Boolean);

function deriveSignal(payload, key, kind) {
  const signals = payload && payload.signals ? payload.signals : null;
  const entry = signals ? signals[key] : null;
  if (!entry || typeof entry !== 'object') return { state: 'NOT REPORTED', expected: 'NOT REPORTED', unit: '', value: null };
  const state = String(entry.state || 'UNKNOWN');
  if (state !== 'VALUE') return { state, expected: state, unit: String(entry.unit || ''), value: null };
  const value = entry.value;
  const unit = String(entry.unit || '');
  if (value && typeof value === 'object') {
    if (kind === 'gpu') {
      const util = value.utilization_pct != null ? value.utilization_pct + ' %' : 'util not reported';
      const temp = value.temperature_c != null ? value.temperature_c + ' C' : 'temp not reported';
      return { state, expected: util + ' / ' + temp, unit, value };
    }
    return { state, expected: 'OBJECT', unit, value };
  }
  return { state, expected: unit ? String(value) + ' ' + unit : String(value), unit, value };
}

const domStamp = stripBinding && stripBinding['cc-snapshot-at'] ? String(stripBinding['cc-snapshot-at']) : '';
const stampSample = domStamp.indexOf('SNAPSHOT ') === 0 ? domStamp.slice('SNAPSHOT '.length) : null;
const matchingSamples = stampSample
  ? telemetrySamples.filter((sample) => sample.payload && sample.payload.sampled_at && String(sample.payload.sampled_at).slice(0, 24) === stampSample)
  : [];
const boundSample = matchingSamples.length ? matchingSamples[matchingSamples.length - 1] : null;

const STRIP_BINDINGS = [
  ['cc-s-cpu', 'cpu_load_pct', 'scalar'], ['cc-s-ram', 'ram_used_pct', 'scalar'],
  ['cc-s-disk', 'disk_used_pct', 'scalar'], ['cc-s-gpu', 'gpu', 'gpu'],
  ['cc-s-net', 'network_bytes_per_sec', 'scalar'],
];
const LIVE_BINDINGS = [
  ['cc-m-cpu', 'cpu_load_pct', 'scalar'], ['cc-m-ram', 'ram_used_pct', 'scalar'],
  ['cc-m-disk', 'disk_used_pct', 'scalar'], ['cc-m-net', 'network_bytes_per_sec', 'scalar'],
  ['cc-m-gpu', 'gpu', 'gpu'],
];
const bindRows = (bindings) => bindings.map((binding) => {
  const rendered = stripBinding && stripBinding[binding[0]] != null ? String(stripBinding[binding[0]]) : '';
  let derived = null;
  let reason = null;
  if (boundSample) {
    derived = deriveSignal(boundSample.payload, binding[1], binding[2]);
  } else if (!telemetrySamples.length) {
    derived = { state: 'NOT REPORTED', expected: 'NOT REPORTED', unit: '', value: null };
    reason = 'THE TELEMETRY ROUTE PRODUCED NO SAMPLE, SO THE CELL MUST SAY NO SIGNAL';
  } else {
    reason = 'THE DOM SNAPSHOT STAMP MATCHES NO CAPTURED TELEMETRY SAMPLE';
  }
  return {
    id: binding[0],
    signal: binding[1],
    rendered,
    expected: derived ? derived.expected : null,
    state: derived ? derived.state : null,
    unit: derived ? derived.unit : null,
    ok: derived ? rendered === derived.expected : false,
    reason,
  };
});
const stripRows = bindRows(STRIP_BINDINGS);
const liveRows = bindRows(LIVE_BINDINGS);

// ---- THE HONESTY DIAGNOSTICS, BOUND TO THE RENDERED SAMPLE --------------
// The honesty block is derived from ONE timestamped DOM snapshot and from the
// response bodies the browser received BEFORE that snapshot. A fresh fetch
// here would compare a NEWER sample with an OLDER DOM: it can fail an honest
// render and it can never prove one. A reading that cannot be bound is
// reported UNBOUND with a reason, never defaulted to true.
const UNREACHABLE_REASON = /^(fetch failed|unreachable|timed? ?out|econnrefused|econnreset)/i;
const memoryCandidates = memoryCaptures.filter((capture) => capture.at <= domReadAt);
const memoryLatest = memoryCandidates.length ? memoryCandidates[memoryCandidates.length - 1] : null;
const engineCandidates = engineCaptures.filter((capture) => capture.at <= domReadAt);
const engineLatest = engineCandidates.length ? engineCandidates[engineCandidates.length - 1] : null;
const tooCloseToSnapshot = (capture) => Boolean(capture) && (domReadAt - capture.at) < AMBIGUITY_WINDOW_MS;
const shownOf = (id) => (stripBinding && stripBinding[id] != null ? String(stripBinding[id]).trim() : '');
let memoryExpected = null;
let memoryOk = false;
let memoryReason = null;
if (!memoryLatest) {
  memoryReason = 'UNBOUND - NO MEMORY RESPONSE WAS RECEIVED BEFORE THE DOM READ';
} else if (tooCloseToSnapshot(memoryLatest)) {
  memoryReason = 'UNBOUND - THE MEMORY RESPONSE ARRIVED TOO CLOSE TO THE DOM READ TO PROVE WHICH COUNT WAS RENDERED';
} else {
  const payload = memoryLatest.status === 200 ? parseJsonBody(memoryLatest.body) : null;
  const records = payload && Array.isArray(payload.records) ? payload.records : [];
  const count = payload && typeof payload.count === 'number' ? payload.count : records.length;
  memoryExpected = String(count);
  memoryOk = memoryExpected != null && shownOf('cc-memory-count') === memoryExpected;
  if (!memoryOk) memoryReason = 'THE DOM MEMORY COUNT IS NOT THE COUNT OF THE MEMORY RESPONSE RECEIVED BEFORE THE DOM READ';
}
let pulseExpected = null;
let chipExpected = null;
let pulseOk = false;
let chipOk = false;
let engineReason = null;
if (!engineLatest) {
  engineReason = 'UNBOUND - NO ENGINE RESPONSE WAS RECEIVED BEFORE THE DOM READ';
} else if (tooCloseToSnapshot(engineLatest)) {
  engineReason = 'UNBOUND - THE ENGINE RESPONSE ARRIVED TOO CLOSE TO THE DOM READ TO PROVE WHICH STATE WAS RENDERED';
} else {
  const payload = engineLatest.status === 200 ? parseJsonBody(engineLatest.body) : null;
  const answered = Boolean(payload) && payload.ok !== false && !UNREACHABLE_REASON.test(String(payload.reason || '').trim());
  pulseExpected = !answered ? 'UNREACHABLE' : (payload.ready === true ? 'READY' : 'NOT READY');
  const eng = (payload && payload.system && payload.system.engine) || {};
  const cfg = (payload && payload.system && payload.system.config) || {};
  const file = typeof eng.model === 'string' ? eng.model : (typeof cfg.model_path === 'string' ? cfg.model_path.split('/').pop() : null);
  chipExpected = file ? file.slice(0, 20).toUpperCase().slice(0, 10) : '--';
  pulseOk = pulseExpected != null && shownOf('cc-pulse-big') === pulseExpected;
  chipOk = chipExpected != null && shownOf('cc-chip-name') === chipExpected;
  if (!pulseOk) engineReason = 'THE DOM ENGINE PULSE IS NOT THE PULSE OF THE ENGINE RESPONSE RECEIVED BEFORE THE DOM READ';
  else if (!chipOk) engineReason = 'THE DOM MODEL CHIP IS NOT THE CHIP OF THE ENGINE RESPONSE RECEIVED BEFORE THE DOM READ';
}
honesty = {
  strip: stripRows.map((row) => ({ id: row.id, value: row.rendered, expected: row.expected, ok: row.ok })),
  strip_traceable: stripRows.every((row) => row.ok) && liveRows.every((row) => row.ok),
  strip_bound_sample_at: boundSample ? boundSample.at : null,
  strip_bound_sampled_at: boundSample && boundSample.payload ? boundSample.payload.sampled_at : null,
  live_rows_ok: liveRows.every((row) => row.ok),
  memory_shown: shownOf('cc-memory-count'),
  memory_expected: memoryExpected,
  memory_ok: memoryOk,
  memory_reason: memoryReason,
  pulse: shownOf('cc-pulse-big'),
  pulse_expected: pulseExpected,
  pulse_ok: pulseOk,
  chip: shownOf('cc-chip-name'),
  chip_expected: chipExpected,
  chip_ok: chipOk,
  engine_reason: engineReason,
  telemetry_status: boundSample ? 'READ' : 'UNREAD',
  binding: {
    dom_read_at: domReadAt,
    settle: settleInfo,
    ambiguity_window_ms: AMBIGUITY_WINDOW_MS,
    memory_candidates: memoryCandidates.length,
    engine_candidates: engineCandidates.length,
  },
};

const delegationRendered = stripBinding && stripBinding['cc-s-delegation'] != null ? String(stripBinding['cc-s-delegation']) : '';
const delegationOkSamples = delegationSamples.filter((sample) => sample.status === 200);
const delegationCandidates = delegationOkSamples.map((sample) => {
  const expected = sample.payload && sample.payload.count != null ? String(sample.payload.count) : 'UNAVAILABLE';
  return { at: sample.at, expected, ok: delegationRendered === expected };
});
const delegationRow = {
  id: 'cc-s-delegation',
  signal: 'count',
  rendered: delegationRendered,
  expected: delegationCandidates.length ? delegationCandidates[delegationCandidates.length - 1].expected : 'UNAVAILABLE',
  ok: delegationCandidates.length ? delegationCandidates.some((candidate) => candidate.ok) : delegationRendered === 'UNAVAILABLE',
  samples: delegationCandidates.length,
};

// ---- THE CONSOLE SCOPES -------------------------------------------------
const negativeExpectations = [];
if (negatives.omitted_credentials && negatives.omitted_credentials.status === 401) {
  negativeExpectations.push({ label: 'omitted_credentials', url: 'http://127.0.0.1:8797/api/goals', status: 401, count: 1 });
}
const productConsoleScope = evaluateScope({ entries: productConsoleEntries, expectations: [] });
const negativeConsoleScope = evaluateScope({ entries: negativeConsoleEntries, expectations: negativeExpectations });
const negativeFailedResponsesUnaccounted = negativeFailedResponses.filter((response) => !negativeExpectations.some((expectation) => expectation.status === response.status && sameEndpoint(response.url, expectation.url)));

const fileSize = (file) => { try { return fs.statSync(file).size; } catch { return 0; } };
const captures = { run: runShot, resources: resourcesShot, record: recordShot, run_full: runFullShot, resources_full: resourcesFullShot, run_overflow: runOverflowShot, resources_overflow: resourcesOverflowShot, lamp_decode: lampDecodeShot, lamp_web: lampWebShot, lamp_closed: lampClosedShot };
const captureSizes = {};
for (const key of Object.keys(captures)) captureSizes[key] = fileSize(captures[key]);

const switchLabels = stateSwitch ? stateSwitch.labels.map((label) => String(label).replace(/\s+/g, '')) : [];
const switchOk = switchLabels.indexOf('01RUN') >= 0 && switchLabels.indexOf('02RESOURCES') >= 0 && switchLabels.indexOf('03RECORD') >= 0;
const runningAnimations = animationSamples.reduce((all, sample) => all.concat(sample.items.filter((item) => item.play_state === 'running')), []);
const noMotion = animationSamples.length > 0 && runningAnimations.length === 0;
const recordRunning = recordAnimation ? recordAnimation.items.filter((item) => item.play_state === 'running').length : 0;
const METRIC_VALUE_IDS = ['cc-s-cpu', 'cc-s-ram', 'cc-s-disk', 'cc-s-gpu', 'cc-s-net', 'cc-s-delegation', 'cc-m-cpu', 'cc-m-ram', 'cc-m-disk', 'cc-m-net', 'cc-m-gpu'];
const metricHaystack = METRIC_VALUE_IDS.map((id) => String((stripBinding || {})[id] == null ? '' : stripBinding[id])).join(' | ');
const inventedFound = INVENTED_READINGS.filter((token) => metricHaystack.indexOf(token) >= 0);

// THE PROCESS CARD MUST BE BOUND TO THE RESPONSE IT RENDERED FROM. The
// verifier fetches the routes itself AFTER the capture, so that fetch cannot
// prove what the DOM shows - only the response bodies the browser actually
// received can. A card that renders a stale or cross-wired process list
// fails this gate.
const processSamples = processCaptures.map((capture) => {
  let payload = null;
  try { payload = JSON.parse(capture.body); } catch (error) { payload = null; }
  return { at: capture.at, status: capture.status, payload };
}).filter((sample) => sample.payload && sample.payload.state === 'VALUE' && Array.isArray(sample.payload.value));
const processProjection = (sample) => {
  const rows = sample.payload.value.map((entry) => ({
    name: String((entry && entry.name) || 'unknown'),
    pid: entry && entry.pid != null ? 'PID ' + entry.pid : 'PID not reported',
    detail: (typeof (entry && entry.working_set_mb) === 'number' ? String(entry.working_set_mb) + ' MB' : 'MEM not reported')
      + ' / ' + (typeof (entry && entry.cpu_pct) === 'number' ? 'CPU ' + String(entry.cpu_pct) + ' %' : 'CPU not reported'),
  }));
  const shown = rows.slice(0, 4);
  const remainder = rows.length - shown.length;
  return {
    rows: shown,
    more: remainder > 0 ? 'MORE PROCESS OWNERS (' + remainder + ') - /api/workshop/processes?limit=6' : '',
    lead: String(rows.length),
    state: 'VALUE',
  };
};
const processDomStamp = processDom ? String(processDom.state || '') : '';
const processStampMatch = processDomStamp.match(/(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?/);
const processStampMs = processStampMatch
  ? (Number(processStampMatch[1]) * 3600000) + (Number(processStampMatch[2]) * 60000) + (Number(processStampMatch[3]) * 1000) + Number((processStampMatch[4] || '0').padEnd(3, '0'))
  : null;
const msOfDay = (epoch) => {
  const d = new Date(epoch);
  return (d.getUTCHours() * 3600000) + (d.getUTCMinutes() * 60000) + (d.getUTCSeconds() * 1000) + d.getUTCMilliseconds();
};
// THE CARD RENDERS THE RESPONSE IT RECEIVED. The card stamps the sample it
// drew, and that stamp is matched against the response bodies the browser
// actually received - never against the verifier own later fetch, which is
// a different sample. Only the responses that arrived BEFORE the DOM read
// can be the ones the DOM shows.
const processSamplesBeforeDom = processSamples.filter((sample) => sample.at <= processDomAt);
const processCandidates = processStampMs == null
  ? []
  : processSamplesBeforeDom.filter((sample) => Math.abs(msOfDay(sample.at) - processStampMs) <= 2000);
const processMatches = processCandidates.map((sample) => {
  const projection = processProjection(sample);
  const dom = processDom || { rows: [], more: '', lead: '', state: '' };
  const rowsMatch = projection.rows.length === dom.rows.length
    && projection.rows.every((row, index) => {
      const other = dom.rows[index];
      return Boolean(other) && other.name === row.name && other.pid === row.pid && other.detail === row.detail;
    });
  const moreMatch = projection.more === dom.more;
  const leadMatch = projection.lead === dom.lead;
  const stateMatch = String(dom.state || '').indexOf(projection.state) === 0;
  return {
    at: sample.at,
    rows_match: rowsMatch,
    more_match: moreMatch,
    lead_match: leadMatch,
    state_match: stateMatch,
    ok: rowsMatch && moreMatch && leadMatch && stateMatch,
    expected: projection,
  };
});
const processLatest = processSamplesBeforeDom.length ? processSamplesBeforeDom[processSamplesBeforeDom.length - 1] : null;
const processMatchOk = processMatches.find((match) => match.ok) || null;
const processBinding = {
  dom: processDom,
  dom_stamp: processDomStamp,
  dom_read_at: processDomAt,
  captured_sample_count: processSamples.length,
  sample_count_before_dom_read: processSamplesBeforeDom.length,
  candidate_sample_count: processCandidates.length,
  matched_sample_count: processMatches.filter((match) => match.ok).length,
  matched_at: processMatchOk ? processMatchOk.at : null,
  latest_captured_at: processLatest ? processLatest.at : null,
  samples: processMatches.map((match) => ({
    at: match.at,
    ok: match.ok,
    rows_match: match.rows_match,
    more_match: match.more_match,
    lead_match: match.lead_match,
    state_match: match.state_match,
    expected: match.expected,
  })),
  ok: Boolean(processMatchOk) && Boolean(processLatest) && processMatchOk.at === processLatest.at,
  reason: processSamples.length === 0
    ? 'THE BROWSER RECEIVED NO PROCESS RESPONSE, SO THE CARD CANNOT BE BOUND'
    : (processStampMs == null
      ? 'THE CARD CARRIES NO SAMPLE STAMP, SO THE RENDER CANNOT BE BOUND TO A RESPONSE'
      : (processCandidates.length === 0
        ? 'THE RENDERED SAMPLE STAMP MATCHES NO CAPTURED PROCESS RESPONSE'
        : (processMatchOk
          ? (processMatchOk.at === (processLatest && processLatest.at) ? null : 'THE CARD RENDERED AN OLDER SAMPLE THAN THE ONE THE BROWSER RECEIVED LAST')
          : 'THE RENDERED ROWS MATCH NO CAPTURED PROCESS RESPONSE'))),
};

const approvalRegion = runRegions.find((region) => region.id === 'cc-approval') || null;
const requiredRegions = runRegions.filter((region) => region.id !== 'cc-approval');

// THE LAMP WORD IS RE-DERIVED FROM THE PAYLOADS THE BROWSER RECEIVED, the
// same way the gate ladder is. A lamp that disagrees with its own routes is a
// lamp that invented a reading.
const expectedLampWord = (() => {
  const turnLatest = turnCaptures.length ? turnCaptures[turnCaptures.length - 1] : null;
  const turnPayload = turnLatest && turnLatest.status === 200 ? parseJsonBody(turnLatest.body) : null;
  const pendingLatest = pendingCaptures.length ? pendingCaptures[pendingCaptures.length - 1] : null;
  const pendingPayload = pendingLatest && pendingLatest.status === 200 ? parseJsonBody(pendingLatest.body) : null;
  const engineLatest = engineCaptures.length ? engineCaptures[engineCaptures.length - 1] : null;
  const enginePayload = engineLatest && engineLatest.status === 200 ? parseJsonBody(engineLatest.body) : null;
  if (!turnPayload) return 'UNKNOWN';
  if (turnPayload.live === true) {
    if (turnPayload.phase === 'decode') return 'REPLYING';
    if (turnPayload.phase === 'prefill') return 'THINKING';
    return 'RUNNING';
  }
  const items = pendingPayload && Array.isArray(pendingPayload.pending) ? pendingPayload.pending : [];
  const count = pendingPayload && typeof pendingPayload.count === 'number' ? pendingPayload.count : items.length;
  if (pendingPayload && count > 0) return 'NEEDS YOU';
  if (turnPayload.outcome && turnPayload.outcome !== 'ok') return 'FAULT';
  const engineAnswered = Boolean(enginePayload) && enginePayload.ok !== false
    && !/^(fetch failed|unreachable|timed? ?out|econnrefused|econnreset)/i.test(String(enginePayload.reason || '').trim());
  return engineAnswered ? 'IDLE' : 'FAULT';
})();

const checks = {
  run_regions_present: requiredRegions.every((region) => region.present && region.visible)
    && Boolean(approvalRegion) && approvalRegion.present === true
    && (approvalExpectedVisible ? approvalRegion.visible === true : approvalRegion.visible === false),
  run_regions_within_viewport: requiredRegions.every((region) => region.within_viewport === true)
    && (!approvalExpectedVisible || (Boolean(approvalRegion) && approvalRegion.within_viewport === true)),
  resource_cards_present: resourceCards.length === RESOURCE_CARDS.length && resourceCards.every((card) => card.present && card.visible),
  resource_cards_within_viewport: resourceCards.length === RESOURCE_CARDS.length && resourceCards.every((card) => card.within_viewport === true),
  every_region_declares_its_route: runRegions.every((region) => Boolean(region.route)) && resourceCards.every((card) => Boolean(card.route)),
  shell_is_one_viewport: Boolean(runGeometry) && Boolean(runGeometry.topbar) && runGeometry.topbar.top <= 1
    && Boolean(runGeometry.ticker) && runGeometry.ticker.bottom <= runGeometry.viewport.height + 1
    && runGeometry.radio_row_visible === false && runGeometry.body_scrolls === false,
  states_are_exclusive: Boolean(runGeometry) && Boolean(resourcesGeometry)
    && runGeometry.runview && runGeometry.runview.width > 0 && runGeometry.runview.height > 0
    && (!runGeometry.resview || runGeometry.resview.width === 0)
    && resourcesGeometry.resview && resourcesGeometry.resview.width > 0 && resourcesGeometry.resview.height > 0
    && (!resourcesGeometry.runview || resourcesGeometry.runview.width === 0),
  approved_state_switch_present: switchOk,
  command_centre_does_not_move: noMotion,
  heartbeat_is_the_only_motion: beatSeen === true && beatForeign.length === 0 && restRunning.length === 0,
  heartbeat_answers_a_token_event: Boolean(beatPositive)
    && beatPositive.before.beat === 'false' && beatPositive.before.streams >= 1
    && beatPositive.after.beat === 'true'
    && beatPositive.after.running.length === 1
    && beatPositive.after.running[0].name === 'cc-beat'
    && beatPositive.after.running[0].target === 'cc-beat',
  every_run_panel_states_whether_its_route_answered: Boolean(speak)
    && speak.every((entry) => entry.present && (entry.answered === 'true' || entry.answered === 'false')),
  every_run_panel_speaks_one_plain_sentence: Boolean(speak)
    && speak.every((entry) => entry.line_present && entry.line_text.length > 0),
  approval_panel_visibility_matches_the_pending_route: Boolean(approvalRegion)
    && approvalRegion.visible === approvalExpectedVisible,
  status_strip_present_and_declares_its_route: Boolean(statusStrip) && statusStrip.present === true
    && statusStrip.visible === true && statusStrip.within_viewport === true
    && statusStrip.route === '/api/turn' && statusStrip.sentence.length > 0,
  status_lamp_word_matches_the_routes: Boolean(statusStrip) && statusStrip.word === expectedLampWord,
  status_lamp_answers_a_real_turn_frame: Boolean(lampPositive)
    && lampPositive.decode.act === 'replying' && lampPositive.decode.cls === 'mind'
    && lampPositive.decode.word === 'REPLYING'
    && lampPositive.web.act === 'web' && lampPositive.web.cls === 'machine' && lampPositive.web.word === 'WEB',
  status_lamp_releases_the_act_when_the_turn_closes: Boolean(lampPositive)
    && ['replying', 'thinking', 'tool', 'web', 'install', 'running'].indexOf(lampPositive.closed.act) < 0,
  beat_tempo_follows_the_measured_rate: Boolean(lampPositive)
    && lampPositive.closed.beat_ms === '1113ms' && lampPositive.closed.beat_amp === '0.90'
    && lampPositive.closed.rate.indexOf('24.5 TOK/S') >= 0
    && lampPositive.closed.rate.indexOf('(ENGINE)') >= 0
    && lampPositive.closed.rate.indexOf('LAST TURN') >= 0,
  status_sentence_column_does_not_move: Boolean(lampColumn)
    && lampColumn.widest.left === lampColumn.before
    && lampColumn.after === lampColumn.before,
  run_centre_and_seat_are_complete: Boolean(overflow && overflow.run)
    && overflow.run.columns.filter((column) => column.selector !== '.missions').every((column) => column.scrolls === false),
  resources_state_is_one_viewport: Boolean(overflow && overflow.resources) && overflow.resources.scrolled === false
    && resourceCards.every((card) => card.within_viewport === true),
  readings_bound_to_named_signals: stripRows.every((row) => row.ok) && liveRows.every((row) => row.ok) && delegationRow.ok === true,
  honesty_readings_are_bound: honesty.strip_traceable === true && honesty.memory_ok === true && honesty.pulse_ok === true && honesty.chip_ok === true,
  field_unit_home_is_bound_to_the_running_home: fieldUnitHome === home,
  process_rows_bound_to_response: processBinding.ok === true,
  engine_unreachable_is_not_called_a_refusal: bodyTextResources.indexOf('REFUSED - HTTP 200') < 0 && bodyTextRun.indexOf('REFUSED - HTTP 200') < 0,
  gate_ladder_is_evidence_bound: Boolean(gateEvidence) && gateEvidence.all_bound === true,
  no_invented_metric_readings: inventedFound.length === 0,
  no_undefined_text_in_panels: runRegions.every((region) => region.contains_undefined !== true)
    && resourceCards.every((card) => card.contains_undefined !== true)
    && bodyTextRun.indexOf('undefined') < 0
    && bodyTextResources.indexOf('undefined') < 0,
  no_truncated_text_in_command_centre: Boolean(textIntegrityRun) && textIntegrityRun.ok === true
    && Boolean(textIntegrityResources) && textIntegrityResources.ok === true,
  gate_verdicts_are_readable: Boolean(textIntegrityRun) && textIntegrityRun.gate_verdict_count === 6
    && textIntegrityRun.gate_verdicts.every((entry) => entry.readable === true),
  engine_chip_agrees_with_engine_pulse: Boolean(engineChip) && engineChip.chip_present === true
    && engineChip.chip_text === engineChip.pulse_text
    && (engineChip.chip_text === 'READY'
      ? String(engineChip.chip_class || '').indexOf('err') < 0
      : String(engineChip.chip_class || '').indexOf('err') >= 0),
  objective_note_is_visible: Boolean(objectiveNote) && objectiveNote.present === true && objectiveNote.visible === true && objectiveNote.in_viewport === true,
  objective_note_is_readable: Boolean(objectiveNote) && objectiveNote.present === true && objectiveNote.readable === true,
  retained_record_state_preserved: ['00A PLAN OF RECORD', '00B EXECUTION TIMELINE', '00C COVERT WORKBENCH', '07 EVENT STREAM'].every((section) => bodyTextRecord.indexOf(section) >= 0),
  unauthenticated_read_refused: Boolean(negatives.unauthenticated_goals) && negatives.unauthenticated_goals.status === 401 && /ACCESS_REQUIRED/.test(negatives.unauthenticated_goals.body || ''),
  unauthenticated_engine_refused: Boolean(negatives.unauthenticated_engine) && negatives.unauthenticated_engine.status === 401 && /ACCESS_REQUIRED/.test(negatives.unauthenticated_engine.body || ''),
  omitted_credentials_refused: Boolean(negatives.omitted_credentials) && negatives.omitted_credentials.status === 401 && /ACCESS_REQUIRED/.test(negatives.omitted_credentials.body || ''),
  no_product_console_or_page_errors: productConsoleScope.ok === true,
  no_product_failed_responses: productFailedResponses.length === 0,
  no_unexpected_negative_control_errors: negativeConsoleScope.ok === true,
  negative_failed_responses_accounted: negativeFailedResponsesUnaccounted.length === 0,
  captures_written: captureSizes.run > 0 && captureSizes.resources > 0 && captureSizes.record > 0
    && captureSizes.lamp_decode > 0 && captureSizes.lamp_web > 0 && captureSizes.lamp_closed > 0,
  port_closed_after: portClosed,
};
const verdict = !failure && Object.keys(checks).every((key) => checks[key] === true) ? 'PASS_SURFACE_B_LIVE' : 'FAIL_SURFACE_B_LIVE';

const report = {
  schema: 'cipher-surface-b-live/1',
  at: new Date().toISOString(),
  verdict,
  failure,
  checks,
  text_integrity: { run: textIntegrityRun, resources: textIntegrityResources },
  engine_chip: engineChip,
  status_strip: statusStrip,
  lamp_positive: lampPositive,
  lamp_column: lampColumn,
  expected_lamp_word: expectedLampWord,
  objective_note: objectiveNote,
  phases: {
    a: 'RUN - the approved first state, complete at 1440x900, one capture',
    b: 'RESOURCES - the approved second state, complete at 1440x900, one capture',
    c: 'RECORD - the retained section stack, kept subordinate and captured separately',
    d: 'NEGATIVE CONTROLS - run after the product scope in their own page, so a deliberate refusal never enters the product error gate',
  },
  references: {
    run: 'C:\\CipherProtect\\ui-design-deepseek\\previews\\surface-b-run.png',
    resources: 'C:\\CipherProtect\\ui-design-deepseek\\previews\\surface-b-resources.png',
  },
  state_switch: stateSwitch,
  run_regions: runRegions,
  resource_cards: resourceCards,
  run_geometry: runGeometry,
  resources_geometry: resourcesGeometry,
  overflow,
  gate_evidence: gateEvidence,
  strip_binding: {
    dom_snapshot_stamp: domStamp,
    bound_sample_at: boundSample ? boundSample.at : null,
    bound_sampled_at: boundSample && boundSample.payload ? boundSample.payload.sampled_at : null,
    telemetry_sample_count: telemetrySamples.length,
    delegation_sample_count: delegationSamples.length,
    strip_rows: stripRows,
    live_rows: liveRows,
    delegation: delegationRow,
  },
  telemetry_captures: telemetryCaptures.map((capture) => ({ at: capture.at, status: capture.status, body: capture.body.slice(0, 4000) })),
  memory_captures: memoryCaptures.map((capture) => ({ at: capture.at, status: capture.status, body: capture.body.slice(0, 4000) })),
  engine_captures: engineCaptures.map((capture) => ({ at: capture.at, status: capture.status, body: capture.body.slice(0, 4000) })),
  delegation_captures: delegationCaptures.map((capture) => ({ at: capture.at, status: capture.status, body: capture.body.slice(0, 2000) })),
  process_captures: processCaptures.map((capture) => ({ at: capture.at, status: capture.status, body: capture.body.slice(0, 4000) })),
  process_binding: processBinding,
  raw_payloads: rawPayloads,
  field_unit_home: { shown: fieldUnitHome, expected: home, ok: fieldUnitHome === home },
  honesty,
  speak,
  heartbeat_control: { beat_running: beatRunning, beat_seen: beatSeen, beat_foreign: beatForeign, rest_running: restRunning },
  beat_positive: beatPositive,
  pending_route: report_pending,
  animation_samples: animationSamples,
  running_animation_count: runningAnimations.length,
  record_animation: recordAnimation,
  record_running_animation_count: recordRunning,
  negatives,
  product_console: { scope: productConsoleScope, entries: productConsoleEntries },
  negative_control_console: { scope: negativeConsoleScope, entries: negativeConsoleEntries, expectations: negativeExpectations },
  product_failed_responses: productFailedResponses,
  negative_failed_responses: negativeFailedResponses,
  chrome_text: chromeText,
  body_text_run: bodyTextRun,
  body_text_resources: bodyTextResources,
  body_text_record: bodyTextRecord,
  invented_readings_found: inventedFound,
  metric_text: metricHaystack,
  screenshots: captures,
  capture_sizes: captureSizes,
  port_closed: portClosed,
  scratch_home: home,
  law: 'NO PANEL INVENTS A READING. Every value is read from the route named in its own panel header; a route that cannot be read is labelled.',
  owner_acceptance: 'NOT_GRANTED - these captures are evidence for the operator decision, not the decision',
};
fs.writeFileSync(output, JSON.stringify(report, null, 2), 'utf8');
console.log(JSON.stringify({
  verdict,
  output,
  failure,
  checks,
  gate_evidence: gateEvidence,
  honesty: report.honesty,
  strip_binding: report.strip_binding,
  process_binding: report.process_binding,
  negatives,
  product_console: productConsoleScope.counts,
  negative_control_console: negativeConsoleScope.counts,
  overflow,
  capture_sizes: captureSizes,
  screenshots: captures,
}, null, 2));
process.exit(verdict === 'PASS_SURFACE_B_LIVE' ? 0 : 1);
