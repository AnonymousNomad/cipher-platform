import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { createRequire } from 'node:module';
import { safePath, waitFor, withDeadline } from './covert-phase1-acceptance-lib.mjs';

// PLAYWRIGHT IS LOADED LAZILY, AND ONLY BY launchBrowser.
//
// This module used to require '@playwright/test' at import time from
// E:/covert-nightshift-integration - a sibling checkout that is not part of
// this repository and is no longer present. Importing the module therefore
// crashed before any test could run, even though captureWork and
// closeBrowserRun (the functions the unit tests exercise) never touch a
// browser. The require now happens when a browser is actually launched.
let chromiumCache = null;
function loadChromium() {
  if (chromiumCache) return chromiumCache;
  const failures = [];
  // Each entry: the module specifier and (optionally) the directory whose
  // package.json anchors resolution.
  const attempts = [
    ...(process.env.COVERT_PHASE1_PLAYWRIGHT ? [[process.env.COVERT_PHASE1_PLAYWRIGHT, null]] : []),
    ['playwright', null],
    ['playwright-core', null],
    ['playwright-core', 'E:/nodejs/node-v26.4.0-win-x64/node_modules/@playwright/cli/node_modules/playwright-core'],
    ['@playwright/test', 'E:/covert-nightshift-integration'],
  ];
  for (const [name, dir] of attempts) {
    try {
      const mod = dir ? createRequire(path.join(dir, 'package.json'))(name) : createRequire(import.meta.url)(name);
      const chromium = mod && (mod.chromium || (mod.default && mod.default.chromium));
      if (chromium && typeof chromium.launchServer === 'function') { chromiumCache = chromium; return chromium; }
      failures.push(name + ': loaded but has no chromium.launchServer');
    } catch (error) {
      failures.push(name + ': ' + String(error && error.code ? error.code : (error && error.message) || error));
    }
  }
  throw new Error('COVERT_PHASE1_PLAYWRIGHT_UNAVAILABLE: ' + failures.join('; '));
}

export async function launchBrowser({ facade, ui, cipher, uiLedger, websockets, cipherRequests, observations }) {
  const chromium = loadChromium();
  const server = await chromium.launchServer({ channel: 'msedge', headless: true, args: ['--no-first-run', '--no-default-browser-check', '--disable-gpu'] });
  const browser = await chromium.connect(server.wsEndpoint());
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const tasks = new WeakMap();
  const ledgerRows = new WeakMap();
  await context.addInitScript(origin => { window.__AIDE_RUNTIME_CONFIG__ = { facadeOrigin: origin }; }, facade);
  await context.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === facade && url.pathname.startsWith('/api/') && request.method() !== 'OPTIONS') {
      const taskId = `phase1-${randomUUID()}`;
      tasks.set(request, taskId);
      const ledgerRow = ledgerRows.get(request);
      if (ledgerRow) ledgerRow.task_id = taskId;
      await route.continue({ headers: { ...request.headers(), 'x-aide-task': taskId } });
      return;
    }
    await route.continue();
  });
  const wire = (page, label) => {
    const local = { label, consoleErrors: [], pageErrors: [], dialogs: [], requestFailures: [] };
    observations.push(local);
    page.on('console', message => { if (message.type() === 'error') local.consoleErrors.push(message.text().slice(0, 400)); });
    page.on('pageerror', error => local.pageErrors.push(String(error).slice(0, 400)));
    page.on('dialog', async dialog => {
      local.dialogs.push({ type: dialog.type(), message: dialog.message().slice(0, 240) });
      await dialog.dismiss().catch(() => {});
    });
    page.on('request', request => {
      const target = safePath(request.url());
      const row = {
        ...target, method: request.method(), resource: request.resourceType(), task_id: tasks.get(request) || null,
        requested_at: new Date().toISOString(), status: null, response_at: null, finished_at: null, failed_at: null, browser_close_at: null,
      };
      ledgerRows.set(request, row);
      if (target.origin === facade) uiLedger.push(row);
      if (target.origin === cipher) cipherRequests.push(row);
    });
    page.on('response', response => {
      const row = ledgerRows.get(response.request());
      if (row) { row.status = response.status(); row.response_at = new Date().toISOString(); }
    });
    page.on('requestfinished', request => {
      const row = ledgerRows.get(request);
      if (row) row.finished_at = new Date().toISOString();
    });
    page.on('requestfailed', request => {
      const row = ledgerRows.get(request);
      const error = String(request.failure()?.errorText || 'UNKNOWN').slice(0, 160);
      if (row) { row.failed_at = new Date().toISOString(); row.error = error; }
      local.requestFailures.push({ ...safePath(request.url()), method: request.method(), error });
    });
    page.on('websocket', socket => websockets.push(safePath(socket.url())));
    return local;
  };
  return { server, browser, context, cipher, wire, close: () => closeBrowserRun({ context, browser, server, uiLedger }) };
}

// Killing the launch server alone is not a teardown: the connected client and its
// context keep their own handles, and an open handle is why a finished run can
// refuse to exit. Every step is bounded so a stuck close cannot hang the run, and a
// failed step never prevents the later ones.
export async function closeBrowserRun({ context, browser, server, uiLedger }, timeoutMs = 15000) {
  const closedAt = new Date().toISOString();
  for (const row of uiLedger) row.browser_close_at = closedAt;
  const step = (label, run) => withDeadline(Promise.resolve().then(run), timeoutMs, label).catch(() => {});
  await step('browser context close', () => context.close());
  await step('browser close', () => browser.close());
  await step('browser server kill', () => server.kill({ timeout: 10000 }));
}

export async function covertStatus(page) {
  return page.evaluate(async () => {
    const response = await fetch('/api/covert/status', { credentials: 'same-origin', signal: AbortSignal.timeout(10000) });
    return { http: response.status, body: await response.json() };
  });
}

export async function captureWork(run, label, artifactDir, expected) {
  const page = await run.context.newPage();
  const observation = run.wire(page, label);
  await page.goto(`${run.cipher}/desktop/work.html`, { waitUntil: 'commit', timeout: 60000 });
  const current = await waitFor(async () => {
    const candidate = await covertStatus(page);
    if (candidate.http !== 200) return false;
    const body = candidate.body;
    return body.schema === 'cipher.covert.status/1' && body.state === expected
      && (label !== 'degraded-git' || (body.git?.observed === true && body.git?.git_repo === false)) ? candidate : false;
  }, `WORK ${label} API state`, 30000);
  assert.equal(current.http, 200);
  assert.equal(current.body.schema, 'cipher.covert.status/1');
  assert.equal(current.body.state, expected);
  if (expected === 'UNAVAILABLE') {
    assert.equal(current.body.available, false);
    assert.equal(await page.locator('#covert-rows a').count(), 0);
  } else {
    assert.equal(current.body.available, true);
    assert.equal(current.body.workspace.observed, true);
    assert.equal(current.body.lsp.observed, true);
  }
  if (expected === 'DEGRADED' && label === 'degraded-git') {
    assert.equal(current.body.git.observed, true);
    assert.equal(current.body.git.git_repo, false);
    assert.equal(current.body.git.branch, null);
    assert.equal(current.body.git.oid, null);
  }
  let lastRender = null;
  try {
    await waitFor(async () => {
      const actual = await page.evaluate(() => ({
        badge: document.getElementById('covert-badge')?.textContent || null,
        rows: document.getElementById('covert-rows')?.innerText || '',
      }));
      lastRender = `badge=${actual.badge}; rows=${actual.rows.slice(0, 240)}`;
      return actual.badge === expected && (label !== 'degraded-git' || actual.rows.includes('not a Git repository'));
    }, `WORK ${label} rendered state`, 90000);
  } catch (error) {
    throw new Error(`${error.message}; last=${lastRender}`);
  }
  // Full-surface capture: the operator-approved Cipher Surface B references are
  // single-screen 1440x900 images, so the whole viewport is the artifact. The
  // section crop is retained alongside it as secondary evidence.
  await page.screenshot({ path: path.join(artifactDir, `${label}.png`), timeout: 30000 });
  await page.screenshot({ path: path.join(artifactDir, `${label}-fullpage.png`), fullPage: true, timeout: 30000 });
  // The 00C COVERT WORKBENCH panel is a subordinate RECORD-state panel of the
  // approved two-state command centre: the CSS-only state switch keeps it
  // hidden while RUN or RESOURCES is selected. Reveal it the way an operator
  // does - by selecting the RECORD tab - and only then take the secondary crop.
  // A panel that stays hidden after that is a real failure, not a skipped step.
  const covertSection = page.locator('#covert-sec');
  if (!(await covertSection.isVisible())) {
    await page.locator('label.tab-record[for="tab-record"]').click({ timeout: 30000 });
    await covertSection.waitFor({ state: 'visible', timeout: 30000 });
  }
  await covertSection.screenshot({ path: path.join(artifactDir, `${label}-section.png`) });
  const ritual = await page.evaluate(() => {
    const visible = element => !!(element.offsetWidth || element.offsetHeight || element.getClientRects().length);
    const fields = [...document.querySelectorAll('input,textarea')].filter(visible).map(element => `${element.placeholder} ${element.name} ${element.id} ${element.type}`);
    return { text: /PAIRING CODE|RECOVERY TOKEN|ONE-USE CODE|SCAN\s+(?:THIS\s+)?QR/i.test(document.body.innerText), fields: fields.filter(value => /pair|token|recovery|qr/i.test(value)) };
  });
  assert.equal(ritual.text, false);
  assert.deepEqual(ritual.fields, []);
  return { page, observation, status: current.body };
}

export async function captureCovert(run, workPage, artifactDir) {
  const [page] = await Promise.all([
    run.context.waitForEvent('page', { timeout: 30000 }),
    workPage.locator('#covert-rows a').click({ timeout: 30000 }),
  ]);
  const observation = run.wire(page, 'covert-connected');
  // The approved retro workstation shell carries no #app[data-active-panel] marker -
  // that attribute belonged to the retired cockpit. The shell's own DOM contract is
  // the .covert-desktop-shell root plus its taskbar status strip.
  await page.waitForFunction(() => document.querySelector('.covert-desktop-shell') !== null && document.querySelector('[data-status="daemon"]') !== null, undefined, { timeout: 90000 });
  // The approved retro workstation shell renders the daemon state as a key/value
  // pair in its taskbar status strip (.desktop-status-key / .desktop-status-value),
  // not as the old topbar's contiguous "DAEMON: ONLINE" literal. Assert the shell's
  // own DOM contract - exact value plus the visual state attribute - and record
  // what it actually said, so a failure is diagnostic instead of opaque.
  let daemonObserved = null;
  let daemonState = null;
  try {
    daemonState = await waitFor(async () => {
      const observed = await page.evaluate(() => {
        const item = document.querySelector('[data-status="daemon"]');
        const value = item && item.querySelector('.desktop-status-value');
        return { present: !!item, value: value ? value.textContent.trim() : null, state: item ? item.getAttribute('data-state') : null };
      });
      daemonObserved = observed;
      return observed.present && observed.value === 'ONLINE' ? observed : false;
    }, 'Covert IDE daemon state ONLINE', 90000);
  } catch (error) {
    throw new Error('DAEMON_STATE_NOT_ONLINE observed=' + JSON.stringify(daemonObserved) + ' ' + error.message);
  }
  assert.equal(daemonState.state, 'ok');
  // Playwright emits `request` for queued work that has not reached the facade.
  // Let those operations settle so teardown cannot manufacture missing receipts.
  await page.waitForLoadState('networkidle', { timeout: 30000 });
  await page.screenshot({ path: path.join(artifactDir, 'covert-connected.png'), fullPage: true, timeout: 30000 });
  const rituals = await page.evaluate(() => {
    const visible = element => !!(element.offsetWidth || element.offsetHeight || element.getClientRects().length);
    return {
      text: /PAIRING CODE|RECOVERY TOKEN|ONE-USE CODE|SCAN\s+(?:THIS\s+)?QR/i.test(document.body.innerText),
      fields: [...document.querySelectorAll('input,textarea')].filter(visible).map(element => `${element.placeholder} ${element.name} ${element.id} ${element.type}`).filter(value => /pair|token|recovery|qr/i.test(value)),
      qr: [...document.querySelectorAll('img,canvas,svg')].filter(visible).filter(element => /qr|pair/i.test(`${element.id} ${element.className}`)).length,
    };
  });
  assert.deepEqual(rituals, { text: false, fields: [], qr: 0 });
  return { page, observation, rituals, daemon: daemonState };
}

// A plain surface capture with no assertions: it records what a surface renders
// at the reference viewport without making the acceptance depend on it.
export async function captureSurface(run, url, artifactDir, label) {
  const page = await run.context.newPage();
  const observation = run.wire(page, label);
  await page.goto(url, { waitUntil: 'commit', timeout: 60000 });
  await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
  await page.screenshot({ path: path.join(artifactDir, `${label}.png`), timeout: 30000 });
  await page.screenshot({ path: path.join(artifactDir, `${label}-fullpage.png`), fullPage: true, timeout: 30000 });
  return { page, observation };
}
