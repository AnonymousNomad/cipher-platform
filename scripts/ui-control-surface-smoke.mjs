// Focused local UI smoke for operating profiles, slash help, and BODY telemetry.
// Uses a temporary CipherHome and an in-memory test operator token; no model is started.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const PW = 'E:/nodejs/node-v26.4.0-win-x64/node_modules/@playwright/cli/node_modules/playwright-core';
const { chromium } = require(PW);
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-control-ui-'));
const token = 'a'.repeat(64);
process.env.CIPHER_HOME = home;
process.env.CIPHER_HOST = '127.0.0.1';
process.env.CIPHER_PORT = '8741';
process.env.CIPHER_EDITION = 'operator';
process.env.CIPHER_COLLABORATOR_ID = 'operator';

const { HttpAccess } = await import('../src/http-access.mjs');
const { createServer } = await import('../src/server.mjs');
const { stopTelemetry } = await import('../src/workshop/telemetry.mjs');
const server = createServer({ access: new HttpAccess({ operatorToken: token }) });
await new Promise((resolve, reject) => {
  server.once('error', reject);
  server.listen(0, '127.0.0.1', resolve);
});
const base = `http://127.0.0.1:${server.address().port}`;
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
};
let browser;
try {
  const bootstrap = await fetch(`${base}/api/session/start`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, Origin: base, 'Content-Type': 'application/json' },
    body: '{}',
  });
  const cookieHeader = bootstrap.headers.get('set-cookie') || '';
  const cookie = cookieHeader.split(';', 1)[0];
  const split = cookie.indexOf('=');
  if (bootstrap.status !== 200 || split < 1) throw new Error('TEMP_OPERATOR_SESSION_BOOTSTRAP_FAILED');

  browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--no-first-run', '--disable-gpu'] });
  const context = await browser.newContext();
  await context.addCookies([{ name: cookie.slice(0, split), value: cookie.slice(split + 1), url: base }]);
  const page = await context.newPage();
  const errors = [];
  const helperCreateRequests = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {
    if (request.method() === 'POST' && new URL(request.url()).pathname === '/api/delegation/local') helperCreateRequests.push(request.url());
  });
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => {
    const modal = document.querySelector('#commission');
    return modal && !modal.hidden;
  }, null, { timeout: 5000 });
  await page.evaluate(() => document.querySelector('#commission-later')?.click());
  await page.waitForFunction(() => document.querySelector('#commission')?.hidden === true, null, { timeout: 3000 });

  await page.evaluate(() => document.querySelector('#deck-nav button[data-section="body"]')?.click());
  await page.waitForFunction(() => document.querySelector('#deck-body')?.dataset.section === 'body' && /Sampled|unavailable/.test(document.querySelector('#deck-body').innerText), null, { timeout: 20000 });
  const bodyText = await page.locator('#deck-body').innerText();
  const headings = await page.locator('#deck-body h3').allTextContents();
  const hasCpuSection = headings.includes('CPU & memory');
  const hasSampleOrFallback = /Sampled/.test(bodyText) || /readings are unavailable/.test(bodyText);
  check('BODY exposes live workstation readings or an explicit unavailable state', hasCpuSection && hasSampleOrFallback, `cpu_section=${hasCpuSection}; sample_or_fallback=${hasSampleOrFallback}; headings=${JSON.stringify(headings)}`);
  check('BODY has a user-visible refresh action', /Refresh hardware readings/.test(bodyText));

  await page.evaluate(() => document.querySelector('#deck-nav button[data-section="settings"]')?.click());
  await page.waitForFunction(() => document.querySelector('#deck-body')?.dataset.section === 'settings', null, { timeout: 15000 });
  let settings = await page.locator('#deck-body').innerText();
  check('Settings states the browser extension is not installed', /Chrome\/Edge Cipher extension.*not installed/i.test(settings));
  check('Settings distinguishes built-in abilities from a plugin store', /no installable plugin catalog/i.test(settings) && /not a plugin store/i.test(settings));
  check('Settings exposes both operating profiles', /Personal Assistant/.test(settings) && /Developer/.test(settings));

  await page.evaluate(() => document.querySelector('#deck-nav button[data-section="missions"]')?.click());
  await page.waitForSelector('[data-local-helper-form]', { timeout: 5000 });
  const missionsText = await page.locator('#deck-body').innerText();
  const helperFormState = await page.locator('[data-local-helper-form]').evaluate(form => ({
    roles: [...form.querySelectorAll('select[name="role"] option')].map(option => option.value),
    requiresApproval: Boolean(form.querySelector('input[name="approved"]')?.required),
    approvedByDefault: Boolean(form.querySelector('input[name="approved"]')?.checked),
    hasProjectRoot: Boolean(form.querySelector('input[name="project_root"]')),
    hasEvidencePaths: Boolean(form.querySelector('textarea[name="evidence_paths"]')),
    submitLabel: form.querySelector('[data-local-helper-submit]')?.textContent?.trim(),
  }));
  check('Missions exposes all three bounded local helper roles', helperFormState.roles.length === 3 && helperFormState.roles.includes('cipher-local-reviewer'));
  check('Local helper UI requires an explicit per-call operator confirmation', helperFormState.requiresApproval && !helperFormState.approvedByDefault && helperFormState.submitLabel === 'Ask local helper');
  check('Local helper can receive only operator-selected project evidence', helperFormState.hasProjectRoot && helperFormState.hasEvidencePaths && /up to three relative file paths/i.test(missionsText) && /assignment checks/i.test(missionsText));
  check('Helper disclosure states same-model advisory and no direct tool access', /current certified local model/i.test(missionsText) && /helper itself has no tools, filesystem, network/i.test(missionsText) && /not a separate model or independent corroboration/i.test(missionsText));
  const localTaskRead = await page.evaluate(async () => {
    const response = await fetch('/api/delegation/local');
    const body = await response.json();
    return { status: response.status, count: body.tasks?.length, safe: Array.isArray(body.tasks) };
  });
  check('Authenticated Missions reads the local helper history without inference', localTaskRead.status === 200 && localTaskRead.safe);
  const unauthenticatedHelperWrite = await fetch(`${base}/api/delegation/local`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ role: 'cipher-local-reviewer', objective: 'must be denied', acceptance_criteria: ['must be denied'] }),
  });
  check('Unauthenticated clients cannot start a local helper', unauthenticatedHelperWrite.status === 401);
  await page.setViewportSize({ width: 390, height: 844 });
  const mobileOverflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  check('Missions helper panel does not create mobile page overflow', !mobileOverflow);
  await page.evaluate(() => document.querySelector('#deck-nav button[data-section="settings"]')?.click());
  await page.waitForFunction(() => document.querySelector('#deck-body')?.dataset.section === 'settings', null, { timeout: 5000 });

  await page.locator('[data-operating-profile="personal"]').click();
  await page.waitForFunction(() => /Current: Personal Assistant/.test(document.querySelector('#deck-body')?.innerText || ''), null, { timeout: 5000 });
  settings = await page.locator('#deck-body').innerText();
  check('Profile selector persists Personal Assistant mode', /Current: Personal Assistant/.test(settings));
  await page.locator('#deck-close').click();

  await page.locator('#input').fill('/help');
  await page.locator('#send').click();
  await page.waitForFunction(() => /Cipher commands:/.test(document.querySelector('#log')?.innerText || ''), null, { timeout: 5000 });
  check('Composer exposes local /help without model inference', /Cipher commands:/.test(await page.locator('#log').innerText()));

  await page.locator('#input').fill('/mode developer');
  await page.locator('#send').click();
  await page.waitForFunction(() => /Operating profile set to Developer/.test(document.querySelector('#log')?.innerText || ''), null, { timeout: 5000 });
  const current = await fetch(`${base}/api/operating-profile`, { headers: { Cookie: cookie } }).then(response => response.json());
  check('Slash mode command persists Developer mode', current.mode === 'developer');

  await page.locator('#input').fill('/delegate reviewer Inspect the supplied test report');
  await page.locator('#send').click();
  await page.waitForFunction(() => !document.querySelector('#deck')?.hidden && document.querySelector('#deck-body')?.dataset.section === 'missions' && document.querySelector('[data-local-helper-form]')?.elements.objective.value === 'Inspect the supplied test report', null, { timeout: 5000 });
  const stagedHelper = await page.locator('[data-local-helper-form]').evaluate(form => ({
    role: form.elements.role.value,
    objective: form.elements.objective.value,
    consent: form.elements.approved.checked,
    acceptanceRequired: form.elements.acceptance_criteria.required,
    status: form.querySelector('[data-local-helper-status]')?.textContent || '',
  }));
  check('Natural slash request stages the requested reviewer in Missions', stagedHelper.role === 'cipher-local-reviewer' && stagedHelper.objective === 'Inspect the supplied test report');
  check('Staged helper remains unapproved and does not start inference', !stagedHelper.consent && stagedHelper.acceptanceRequired && helperCreateRequests.length === 0 && /Nothing has run/.test(stagedHelper.status));
  check('No browser page errors', errors.length === 0, errors.slice(0, 2).join(' | '));
} finally {
  try { if (browser) await browser.close(); } catch { }
  stopTelemetry();
  await new Promise(resolve => server.close(resolve));
  fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}

const failed = results.filter(result => !result.ok);
console.log(`\n${failed.length ? 'UI_CONTROL_SURFACE_PARTIAL' : 'UI_CONTROL_SURFACE_ACCEPTED'} — ${results.length - failed.length}/${results.length}`);
if (failed.length) process.exitCode = 1;
