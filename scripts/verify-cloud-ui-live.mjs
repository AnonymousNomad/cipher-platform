// LIVE VERIFIER - the CIPHER / CLOUD surface on the isolated port 8799.
//
// WHAT THIS PROVES
//   1. The surface renders OUR projection and the mission route is
//      registered.
//   2. A mission run through the harness seam produces a receipt that the
//      surface shows AND that the product persists across a RELOAD.
//   3. THE HTTP DELEGATION PATH works: a bounded subtask sent over the
//      cloud mission route produces a delegation receipt naming the
//      counterpart route.
//   4. The centre is one screen at 1440x900 and the surface does not move
//      on its own.
//   5. THE NEGATIVE CONTROLS: an unauthenticated read, an unauthenticated
//      mission and a session-without-CSRF mission are all REFUSED.
//
// WHAT THIS DOES NOT PROVE
//   That a hosted model ran. The provider is the deterministic fixture, and
//   the report says FIXTURE / NOT_A_MODEL_RESULT / NOT_RUN.
//
// THE PHASES ARE SEPARATE AND LABELLED
//   PHASE A is the PRODUCT DEFAULT: the local fixture lane is off, so the
//   capture shows exactly what the operator gets.
//   PHASE B turns on the DOCUMENTED TEST SWITCH (CIPHER_DELEGATION_FIXTURE)
//   so the cloud tier has a local counterpart to delegate to. It is
//   labelled in the report and in the capture name.
//
// TWO CAPTURES ARE KEPT SEPARATE ON PURPOSE: the FIRST RUN (nothing
// recorded yet) and the AFTER-MISSION state (one receipt). A single
// screenshot that quietly contained both would be a manufactured density.
//
// THE CONSOLE SCOPES ARE SEPARATE ON PURPOSE
//   Chromium logs every non-2xx response as a console error. The verifier
//   deliberately provokes a 403 CSRF refusal, so the browser echoes it.
//   The PRODUCT scope has ZERO tolerance and declares no expectations; the
//   NEGATIVE-CONTROL scope runs in its OWN page, after the product scope,
//   and excuses a resource echo only on EXACT URL + EXACT status + declared
//   cardinality. There is no status-only fallback and nothing is filtered:
//   every entry is written to the report with its attribution.

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { evaluateScope, sameEndpoint } from './lib/console-scope.mjs';

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const home = path.join('L:/CipherScratch', 'cloud-ui-' + stamp);
process.env.CIPHER_HOME = home;
process.env.CIPHER_PORT = '8799';
process.env.COVERT_PORT = '8798';
process.env.CIPHER_PRODUCTION = '0';
process.env.CIPHER_ACTOR_WORKER = 'minimax';

// THE SCRATCH RUN CANNOT MAKE A REAL CALL. Every Cipher cloud credential and
// base-url override is deleted before the server starts, so a discovery act
// in this run is refused at the gate and no packet leaves the machine -
// whatever the operator's own environment holds.
for (const name of [
  'CIPHER_CLOUD_MINIMAX_KEY', 'CIPHER_CLOUD_NVIDIA_KEY',
  'CIPHER_CLOUD_AMD_PLAN_KEY', 'CIPHER_CLOUD_AMD_PLAN2_KEY',
  'CIPHER_CLOUD_MINIMAX_BASE_URL', 'CIPHER_CLOUD_NVIDIA_BASE_URL',
  'CIPHER_CLOUD_AMD_PLAN_BASE_URL', 'CIPHER_CLOUD_AMD_PLAN2_BASE_URL',
]) { delete process.env[name]; }

const { startServer } = await import('../src/server.mjs');
const { chromium } = await import(pathToFileURL('E:/nodejs/node-v26.4.0-win-x64/node_modules/@playwright/cli/node_modules/playwright-core/index.mjs').href);

const REPO = fileURLToPath(new URL('../', import.meta.url));
const outDir = path.join(REPO, 'artifacts', 'cloud-ui-live-' + stamp);
fs.mkdirSync(outDir, { recursive: true });
const output = path.join(outDir, 'report.json');
const firstShot = path.join(outDir, 'cloud-first-run.png');
const afterShot = path.join(outDir, 'cloud-after-mission.png');
const delegShot = path.join(outDir, 'cloud-after-http-delegation.png');
const reloadShot = path.join(outDir, 'cloud-after-reload.png');
const fullShot = path.join(outDir, 'cloud-after-mission-full.png');
const delegScrollShot = path.join(outDir, 'cloud-delegation-scrolled.png');
const providersShot = path.join(outDir, 'cloud-providers.png');
const providersAfterShot = path.join(outDir, 'cloud-providers-after-acts.png');

let server = null;
let browser = null;
let browserContext = null;
let page = null;
let failure = null;
let routeText = '';
let missionText = '';
let receiptsText = '';
let receiptsAfterReload = '';
let modelValue = '';
let bodyText = '';
let chromeText = '';
let legacyRegistryRows = [];
let animationSamples = [];
let layout = null;
let delegationScroll = null;
let firstRunDelegation = '';
let httpDelegation = null;
let negatives = {};
const productConsoleEntries = [];
const negativeConsoleEntries = [];
const productFailedResponses = [];
const negativeFailedResponses = [];
const apiTrace = [];
let providersStateText = '';
let providersListText = '';
let providersAfterText = '';
let providerSelectText = '';
let runHintText = '';
let ceilingActText = '';
let enableActText = '';
let discoverActText = '';

const measureAnimations = () => page.evaluate(() => {
  const list = document.getAnimations ? document.getAnimations() : [];
  return {
    count: list.length,
    items: list.map((animation) => {
      const target = animation.effect && animation.effect.target ? animation.effect.target : null;
      return {
        name: typeof animation.animationName === 'string' ? animation.animationName : null,
        kind: animation.constructor && animation.constructor.name ? animation.constructor.name : 'UNKNOWN',
        property: animation.transitionProperty || null,
        target: target ? (target.id || target.className || target.tagName) : null,
        play_state: animation.playState || null,
      };
    }),
  };
});

try {
  fs.mkdirSync(home, { recursive: true });
  ({ server } = await startServer());
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  // AN EXPLICIT CONTEXT. browser.newPage() creates an IMPLICIT context that
  // refuses context.newPage(), so the negative-control page could not be
  // opened. One explicit context gives both pages the SAME cookie jar (the
  // session the CSRF negative needs) and SEPARATE console scopes.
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
    if (!response.url().includes('/api/cloud')) return;
    try {
      const body = await response.text();
      apiTrace.push({ status, method: response.request().method(), url: response.url(), body: body.slice(0, 300) });
    } catch { /* the response may be unavailable after navigation */ }
  });

  // ---- PHASE A: THE PRODUCT DEFAULT ----------------------------------
  await page.goto('http://127.0.0.1:8799/desktop/cloud.html', { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => { const node = document.getElementById('route-text'); return node && node.textContent === 'CLOUD READY'; }, undefined, { timeout: 30000 });
  routeText = await page.locator('#route-text').textContent();
  const firstRunReceipts = await page.locator('#receipts-list').innerText();
  // THE PRODUCT DEFAULT'S ROUTE TABLE, read as text. With the fixture lane
  // off, the claw lane serves its own cipher-code id, and the table says so.
  firstRunDelegation = await page.locator('#delegation-list').innerText();
  await page.screenshot({ path: firstShot });
  await page.locator('#objective').fill('Prove that the cloud surface runs a mission through our own harness.');
  await page.locator('#acceptance').fill('the surface shows exactly one mission receipt');
  modelValue = await page.locator('#model-select').inputValue();
  await page.waitForFunction(() => { const button = document.getElementById('run'); return button && !button.disabled; }, undefined, { timeout: 15000 });
  await page.locator('#run').click();
  await page.waitForFunction(() => {
    const node = document.getElementById('run-result');
    return node && !node.hidden && /MISSION (COMPLETE|FAILED|REFUSED)/.test(node.textContent || '');
  }, undefined, { timeout: 120000 });
  missionText = await page.locator('#run-result').innerText();
  await page.waitForFunction(() => {
    const node = document.getElementById('receipts-list');
    return node && node.textContent && node.textContent.indexOf('nothing recorded') < 0;
  }, undefined, { timeout: 30000 }).catch(() => {});
  receiptsText = await page.locator('#receipts-list').innerText();
  await page.screenshot({ path: afterShot });

  // ---- PHASE B: THE HTTP DELEGATION PATH ------------------------------
  // THE DOCUMENTED TEST SWITCH. The local fixture lane is the local
  // counterpart; without an engine running there is no other local lane.
  process.env.CIPHER_DELEGATION_FIXTURE = '1';
  httpDelegation = await page.evaluate(async () => {
    const session = await fetch('/api/session').then((res) => res.json()).catch(() => null);
    const res = await fetch('/api/cloud/mission', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Cipher-CSRF': (session && session.csrf) || '' },
      body: JSON.stringify({
        objective: 'Exercise the HTTP delegation path from the surface.',
        acceptance_criteria: ['a delegation receipt is written naming the counterpart'],
        model: 'minimax-m3.1-flash',
        delegations: [{ tier: 'local', objective: 'a bounded local subtask over HTTP', acceptance_criteria: ['the local subtask ran'] }],
      }),
    });
    const body = await res.json().catch(() => null);
    return {
      status: res.status,
      ok: Boolean(body && body.ok),
      receipt_count: body && body.receipts ? body.receipts.length : 0,
      receipt_kinds: body && body.receipts ? body.receipts.map((receipt) => receipt.kind) : [],
      counterparts: body && body.receipts ? body.receipts.map((receipt) => (receipt.to ? receipt.to.specialist : null)) : [],
      run_model_id: body && body.run ? body.run.model_id : null,
      run_requested_model_id: body && body.run ? body.run.requested_model_id : null,
    };
  });
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => { const node = document.getElementById('route-text'); return node && node.textContent === 'CLOUD READY'; }, undefined, { timeout: 30000 });
  await page.waitForFunction(() => {
    const node = document.getElementById('receipts-list');
    return node && node.textContent && node.textContent.indexOf('nothing recorded') < 0;
  }, undefined, { timeout: 30000 }).catch(() => {});
  receiptsAfterReload = await page.locator('#receipts-list').innerText();
  await page.screenshot({ path: delegShot });

  // ---- PHASE E: THE PROVIDERS PANEL AND THE OPERATOR'S OWN HAND ------
  // The scratch daemon has no credential and no base-url override, so this
  // phase proves the gate refuses a real call without a single packet
  // leaving the machine, and that the operator acts reach the route layer
  // for real rather than painting a row.
  providersStateText = await page.locator('#providers-state').innerText();
  providersListText = await page.locator('#providers-list').innerText();
  await page.locator('#card-providers').screenshot({ path: providersShot });
  await page.locator('#provider-slot').selectOption('nvidia');
  await page.locator('#ceiling-tokens').fill('1000');
  await page.locator('#act-ceiling').click();
  await page.waitForFunction(() => {
    const node = document.getElementById('act-result');
    return node && !node.hidden && /CEILING WRITTEN|CEILING REQUIRED|NOTHING TO CHANGE|REFUSED/.test(node.textContent || '');
  }, undefined, { timeout: 30000 });
  ceilingActText = await page.locator('#act-result').innerText();
  await page.locator('#act-enable').click();
  await page.waitForFunction(() => {
    const node = document.getElementById('act-result');
    return node && !node.hidden && /SLOT ENABLED|REFUSED|NOTHING TO CHANGE/.test(node.textContent || '');
  }, undefined, { timeout: 30000 });
  enableActText = await page.locator('#act-result').innerText();
  await page.locator('#act-discover').click();
  await page.waitForFunction(() => {
    const node = document.getElementById('act-result');
    return node && !node.hidden && /CATALOGUE READ|REFUSED|NOTHING TO CHANGE/.test(node.textContent || '');
  }, undefined, { timeout: 30000 });
  discoverActText = await page.locator('#act-result').innerText();
  await page.waitForTimeout(800);
  providersAfterText = await page.locator('#providers-list').innerText();
  providerSelectText = await page.evaluate(() => Array.from(document.getElementById('provider-select').options)
    .map((option) => option.textContent + (option.disabled ? ' [disabled]' : '')).join(' | '));
  runHintText = await page.locator('#run-hint').innerText();
  await page.locator('#card-providers').screenshot({ path: providersAfterShot });

  // ---- PHASE C: THE RESTING INSTRUMENT --------------------------------
  bodyText = (await page.locator('body').innerText()).slice(0, 6000);
  chromeText = await page.evaluate(() => {
    const parts = [document.title || ''];
    const pick = (selector) => { document.querySelectorAll(selector).forEach((node) => parts.push(node.textContent || '')); };
    pick('.topbar'); pick('.statebar'); pick('.crumb'); pick('.lx-nav'); pick('.cloud-rail-title');
    pick('.cloud-card-h'); pick('.cloud-label'); pick('.cloud-warn'); pick('.ps-head'); pick('.rail-foot');
    return parts.join(' | ');
  });
  const registryText = await page.locator('#models-list').innerText();
  legacyRegistryRows = registryText.split(String.fromCharCode(10)).filter((line) => /deepseek/i.test(line));
  await page.waitForTimeout(2500);
  for (let sample = 0; sample < 3; sample += 1) {
    animationSamples.push(await measureAnimations());
    await page.waitForTimeout(400);
  }
  layout = await page.evaluate(() => {
    const pane = document.querySelector('.msgs');
    const inner = document.querySelector('.inner');
    const body = document.querySelector('.body');
    const cards = Array.from(document.querySelectorAll('.cloud-card'));
    const rectOf = (node) => {
      if (!node) return null;
      const rect = node.getBoundingClientRect();
      return { left: Math.round(rect.left), right: Math.round(rect.right), width: Math.round(rect.width), top: Math.round(rect.top), bottom: Math.round(rect.bottom) };
    };
    return {
      viewport_height: window.innerHeight,
      pane_client_height: pane ? pane.clientHeight : null,
      pane_scroll_height: pane ? pane.scrollHeight : null,
      centre_scrolls: pane ? pane.scrollHeight > pane.clientHeight + 4 : null,
      inner_rect: rectOf(inner),
      inner_grid_template_columns: inner ? getComputedStyle(inner).gridTemplateColumns : null,
      body_grid_template_columns: body ? getComputedStyle(body).gridTemplateColumns : null,
      card_count: cards.length,
      cards: cards.map((card) => {
        const rect = rectOf(card);
        return { id: card.id || null, left: rect.left, right: rect.right, width: rect.width, top: rect.top, bottom: rect.bottom, visible_in_viewport: rect.top >= 0 && rect.bottom <= window.innerHeight };
      }),
    };
  });
  await page.screenshot({ path: reloadShot });
  await page.screenshot({ path: fullShot, fullPage: true });
  // THE DELEGATION LIST SCROLLS, AND THE SCROLLED STATE IS EVIDENCE. The
  // card is bounded so the instrument stays one screen, so the last route
  // and the substitution line live below the fold of the card's own list.
  // A count that says four routes while only three are readable would be a
  // lie, so the list is scrolled to its end, the last route is measured
  // against the list's own box, and the scrolled state is captured.
  delegationScroll = await page.evaluate(() => {
    const list = document.getElementById('delegation-list');
    if (!list) return null;
    const before = { scrollTop: list.scrollTop, scrollHeight: list.scrollHeight, clientHeight: list.clientHeight };
    list.scrollTop = list.scrollHeight;
    const rows = Array.from(list.querySelectorAll('.cloud-row'));
    const last = rows.length ? rows[rows.length - 1] : null;
    const listRect = list.getBoundingClientRect();
    const lastRect = last ? last.getBoundingClientRect() : null;
    const titleOf = (row) => {
      const bold = row.querySelector('b');
      return bold ? String(bold.textContent || '').trim() : String(row.textContent || '').trim().split(/\s+/)[0];
    };
    const ids = rows.map(titleOf);
    return {
      before,
      scrollable: list.scrollHeight > list.clientHeight + 4,
      scroll_top_after: list.scrollTop,
      row_count: rows.length,
      route_ids: ids,
      last_row_text: last ? String(last.textContent || '').trim() : null,
      last_row_within_list_box: lastRect ? (lastRect.top >= listRect.top - 1 && lastRect.bottom <= listRect.bottom + 1) : false,
      substitution_present: /SUBSTITUTES cipher-claw:cipher-code/.test(list.textContent || ''),
      duplicate_route_ids: ids.filter((id, index, all) => all.indexOf(id) !== index),
    };
  });
  await page.screenshot({ path: delegScrollShot });

  // ---- PHASE D: THE NEGATIVE-CONTROL SCOPE ----------------------------
  // The negative controls run AFTER the product scope, in their OWN page.
  // Chromium logs every non-2xx response as a console error, so the refusal
  // this verifier deliberately provokes is echoed into the console. The
  // PRODUCT scope above is closed and unexcused; here the echo is attributed
  // to the refusal that actually happened.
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
  await negativePage.goto('http://127.0.0.1:8799/desktop/cloud.html', { waitUntil: 'domcontentloaded', timeout: 120000 });
  const readFetch = async (url, init) => {
    try {
      const res = await fetch(url, init);
      const body = await res.text().catch(() => '');
      return { status: res.status, body: body.slice(0, 200) };
    } catch (error) {
      return { status: null, body: String(error) };
    }
  };
  // (a) NO SESSION AT ALL. A plain fetch from node carries no session.
  negatives.unauthenticated_state = await readFetch('http://127.0.0.1:8799/api/cloud/state');
  negatives.unauthenticated_mission = await readFetch('http://127.0.0.1:8799/api/cloud/mission', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ objective: 'x', acceptance_criteria: ['y'], model: modelValue }),
  });
  // (b) A SESSION WITHOUT THE CSRF TOKEN, issued FROM THE BROWSER so it
  // carries the session cookie: this proves the CSRF gate and not the
  // session gate.
  negatives.csrf_negative = await negativePage.evaluate(async () => {
    const res = await fetch('/api/cloud/mission', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ objective: 'x', acceptance_criteria: ['y'], model: 'minimax-m3.1-flash' }),
    });
    const text = await res.text().catch(() => '');
    return { status: res.status, body: text.slice(0, 200) };
  });
  await negativePage.close();
} catch (error) {
  failure = String(error && (error.stack || error.message) ? (error.stack || error.message) : error);
  if (page) {
    try { bodyText = (await page.locator('body').innerText()).slice(0, 4000); } catch { /* the page may be gone */ }
    try { await page.screenshot({ path: reloadShot }); } catch { /* the capture is best effort */ }
  }
} finally {
  if (browser) await browser.close().catch(() => {});
  if (server) await new Promise((resolve) => server.close(resolve));
}

let portClosed = false;
try {
  await fetch('http://127.0.0.1:8799/desktop/cloud.html', { signal: AbortSignal.timeout(2000) });
} catch {
  portClosed = true;
}

// THE PERSISTED RECEIPT LOG. The surface shows the receipt; the file proves
// the receipt was written, not painted.
let receiptFile = null;
let receiptRecords = [];
try {
  receiptFile = path.join(home, 'state', 'cloud', 'receipts.jsonl');
  const raw = fs.readFileSync(receiptFile, 'utf8');
  receiptRecords = raw.split(String.fromCharCode(10)).filter(Boolean).map((line) => JSON.parse(line.replace(new RegExp(String.fromCharCode(13), 'g'), '')));
} catch { receiptFile = null; }

const branding = /dsh|deepseek/i.test(chromeText);
const missionComplete = missionText.indexOf('MISSION COMPLETE') >= 0;
const restSample = animationSamples.length ? animationSamples[animationSamples.length - 1] : { count: -1, items: [] };
const autonomousMotion = animationSamples.some((sample) => sample.items.some((item) => typeof item.name === 'string' && item.name.length > 0));
const cardsVisible = layout ? layout.cards.every((card) => card.visible_in_viewport === true) : false;
const delegationRecords = receiptRecords.filter((record) => record.kind === 'delegation');
// THE EXPECTATIONS ARE BUILT FROM THE REFUSALS THAT ACTUALLY HAPPENED. A
// refusal that came back with a different status is not declared, so its
// console echo stays a defect.
const negativeExpectations = [];
if (negatives.csrf_negative && negatives.csrf_negative.status === 403) {
  negativeExpectations.push({ label: 'csrf_negative', url: 'http://127.0.0.1:8799/api/cloud/mission', status: 403, count: 1 });
}
const productConsoleScope = evaluateScope({ entries: productConsoleEntries, expectations: [] });
const negativeConsoleScope = evaluateScope({ entries: negativeConsoleEntries, expectations: negativeExpectations });
const negativeFailedResponsesUnaccounted = negativeFailedResponses.filter((response) => !negativeExpectations.some((expectation) => expectation.status === response.status && sameEndpoint(response.url, expectation.url)));
const checks = {
  route_ready: routeText === 'CLOUD READY',
  model_selected: Boolean(modelValue),
  mission_complete: missionComplete,
  receipt_shown: Boolean(receiptsText) && receiptsText.indexOf('nothing recorded') < 0,
  receipt_persisted: receiptRecords.length > 0,
  no_residual_foreign_branding: branding === false,
  no_autonomous_animation: autonomousMotion === false && restSample.count === 0,
  centre_is_one_screen: layout ? layout.centre_scrolls === false : false,
  all_cards_visible: cardsVisible,
  // THE LIST MUST BE REACHABLE. The card is bounded, so the last route and
  // the substitution label live below the fold of the card's own list. The
  // gate requires that scrolling reaches the last route, that the route ids
  // are unique, and that the substituted id names the lane it stands in for.
  delegation_list_reachable: Boolean(delegationScroll)
    && delegationScroll.scrollable === true
    && delegationScroll.last_row_within_list_box === true
    && delegationScroll.duplicate_route_ids.length === 0
    && delegationScroll.substitution_present === true
    && delegationScroll.route_ids[delegationScroll.route_ids.length - 1] === 'cipher-cloud-fixture',
  http_delegation_succeeded: Boolean(httpDelegation && httpDelegation.ok) && httpDelegation.status === 200,
  delegation_receipt_named: Boolean(httpDelegation) && httpDelegation.receipt_kinds.indexOf('delegation') >= 0 && httpDelegation.counterparts.some((id) => Boolean(id)),
  delegation_receipt_persisted: delegationRecords.length > 0,
  receipts_survive_reload: Boolean(receiptsAfterReload) && receiptsAfterReload.indexOf('nothing recorded') < 0,
  unauthenticated_state_refused: Boolean(negatives.unauthenticated_state) && negatives.unauthenticated_state.status === 401 && /ACCESS_REQUIRED/.test(negatives.unauthenticated_state.body || ''),
  unauthenticated_mission_refused: Boolean(negatives.unauthenticated_mission) && negatives.unauthenticated_mission.status === 401 && /ACCESS_REQUIRED/.test(negatives.unauthenticated_mission.body || ''),
  csrf_negative_refused: Boolean(negatives.csrf_negative) && negatives.csrf_negative.status === 403 && /CSRF_REQUIRED/.test(negatives.csrf_negative.body || ''),
  no_product_console_or_page_errors: productConsoleScope.ok === true,
  no_product_failed_responses: productFailedResponses.length === 0,
  no_unexpected_negative_control_errors: negativeConsoleScope.ok === true,
  negative_failed_responses_accounted: negativeFailedResponsesUnaccounted.length === 0,
  providers_published: /SLOT/.test(providersStateText) && /NVIDIA NIM/.test(providersListText),
  ceiling_act_written: /CEILING WRITTEN/.test(ceilingActText),
  enable_act_written: /SLOT ENABLED/.test(enableActText),
  discover_refused_without_credential: /REFUSED/.test(discoverActText) && /PROVIDER_CREDENTIAL_ABSENT/.test(discoverActText),
  slot_reads_on_without_credential: /NVIDIA NIM\s+ON/.test(providersAfterText) && /CREDENTIAL ABSENT/.test(providersAfterText),
  provider_lane_not_offered: /NVIDIA NIM - NO CREDENTIAL \[disabled\]/.test(providerSelectText),
  fixture_lane_kept: /FIXTURE LANE/.test(runHintText),
  no_discovery_receipt: receiptRecords.filter((record) => record.kind === 'discovery').length === 0,
  port_closed_after: portClosed,
};
const verdict = !failure && Object.keys(checks).every((key) => checks[key] === true) ? 'PASS_CLOUD_UI_LIVE' : 'FAIL_CLOUD_UI_LIVE';

const report = {
  schema: 'cipher-cloud-ui-live/3',
  at: new Date().toISOString(),
  verdict,
  failure,
  checks,
  phases: {
    a: 'PRODUCT DEFAULT - the local fixture lane is off; this is what the operator gets',
    b: 'HTTP DELEGATION - CIPHER_DELEGATION_FIXTURE=1 (documented test switch) so the cloud tier has a local counterpart; labelled, not the product default',
    c: 'RESTING INSTRUMENT - geometry, motion and chrome measured after the reload',
    d: 'NEGATIVE CONTROLS - run after the product scope in their own page, so a deliberate refusal never enters the product error gate',
    e: 'PROVIDERS AND THE OPERATOR HAND - ceiling written, slot enabled, discovery refused at the gate with no credential and no packet sent',
  },
  route_text: routeText,
  selected_model: modelValue,
  mission_text: missionText,
  receipts_text: receiptsText,
  receipts_after_reload: receiptsAfterReload,
  http_delegation: httpDelegation,
  negatives,
  animation_samples: animationSamples,
  layout,
  delegation_scroll: delegationScroll,
  first_run_delegation_text: firstRunDelegation,
  chrome_text: chromeText,
  legacy_registry_rows: legacyRegistryRows,
  receipt_records: receiptRecords,
  receipt_file: receiptFile,
  api_trace: apiTrace,
  product_console: { scope: productConsoleScope, entries: productConsoleEntries },
  negative_control_console: { scope: negativeConsoleScope, entries: negativeConsoleEntries, expectations: negativeExpectations },
  product_failed_responses: productFailedResponses,
  negative_failed_responses: negativeFailedResponses,
  body_text: bodyText,
  screenshots: { first_run: firstShot, after_mission: afterShot, after_http_delegation: delegShot, after_reload: reloadShot, after_mission_full: fullShot, delegation_scrolled: delegScrollShot, providers: providersShot, providers_after: providersAfterShot },
  port_closed: portClosed,
  scratch_home: home,
  providers: {
    state_text: providersStateText,
    list_text: providersListText,
    list_after_text: providersAfterText,
    select_options: providerSelectText,
    run_hint: runHintText,
    ceiling_act: ceilingActText,
    enable_act: enableActText,
    discover_act: discoverActText,
    credential_env_deleted: true,
  },
  honesty: { provider: 'FIXTURE', model_result: 'NOT_A_MODEL_RESULT', real_model_gate: 'NOT_RUN', network_egress: 'NONE', credits_spent: 0 },
};
fs.writeFileSync(output, JSON.stringify(report, null, 2), 'utf8');
console.log(JSON.stringify({ verdict, output, checks, http_delegation: httpDelegation, negatives, product_console: productConsoleScope.counts, negative_control_console: negativeConsoleScope.counts, expected_refusal_echoes: negativeConsoleScope.expected_echoes.map((echo) => ({ expectation: echo.expectation, status: echo.status, url: echo.url })), receipts_after_reload: (receiptsAfterReload || '').slice(0, 400), screenshots: report.screenshots }, null, 2));
if (verdict !== 'PASS_CLOUD_UI_LIVE') process.exitCode = 1;