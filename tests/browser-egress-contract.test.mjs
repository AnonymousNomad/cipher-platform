// THE BROWSER EGRESS CONTRACT.
//
// THE PREMISE WAS REPLACED BY A MEASUREMENT (2026-12-05).
// The plan said the egress guard should be wired into browser fetch and links.
// Measured first, that premise was wrong in three places:
//
//   1. Browser fetch egress is ALREADY closed. The daemon serves every page
//      under connect-src 'self', which governs fetch, XHR, WebSocket and
//      sendBeacon. The ~25 fetch() calls in the UI are all same-origin.
//   2. The one target="_blank" link is LOOPBACK-GATED by construction
//      (src/ui/desktop/covert-panel.mjs): protocol, hostname allowlist, no
//      credentials, no query, no fragment, pathname exactly '/'.
//   3. No file under src/ui builds an outbound URL at all. Every http(s)://
//      literal is the SVG namespace or sits in a markdown document.
//
// THE REAL HOLE: form-action. That directive has NO fallback to default-src,
// so a page served by the daemon could submit a form to ANY origin. The UI
// carries three forms (deck.js, index.html, plan-ui.mjs).
//
// THE LAW: nothing a Cipher page renders can carry data off this machine.
// Forms are restricted to the daemon's own origin; every other fetch-shaped
// directive stays closed; and no UI file may construct an outbound URL.

import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const UI = path.join(REPO, 'src', 'ui');

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-browser-egress-'));
process.env.CIPHER_HOME = home;
process.env.CIPHER_MISSION_ROOT = path.join(home, 'missions');
process.env.COVERT_VISION_EXE = path.join(home, 'no-such-vision-cli.exe');
delete process.env.CIPHER_PRODUCTION;
delete process.env.CIPHER_ACTOR_WORKER;
delete process.env.CIPHER_DOC_ROOTS;

// No query string on these imports: a query makes Node load a SECOND copy of
// the module, and a refusal thrown from copy A fails instanceof in copy B.
const { HttpAccess } = await import('../src/http-access.mjs');
const { createServer } = await import('../src/server.mjs');
const { renderCovertPanel } = await import('../src/ui/desktop/covert-panel.mjs');

const servers = [];
after(async () => {
  for (const s of servers) {
    if (!s.listening) continue;
    s.closeAllConnections?.();
    await new Promise((resolve) => s.close(resolve));
  }
  fs.rmSync(home, { recursive: true, force: true });
});

async function boot() {
  const access = new HttpAccess();
  const server = createServer({ access });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  servers.push(server);
  return { base: 'http://127.0.0.1:' + server.address().port };
}

// Every directive the served policy is required to carry, and what it closes.
const REQUIRED = {
  'default-src': "'self'",
  'script-src': "'self'",
  'img-src': "'self' data:",
  'connect-src': "'self'",
  'form-action': "'self'",
  'frame-src': "'none'",
  'object-src': "'none'",
  'base-uri': "'none'",
  'frame-ancestors': "'none'",
};

// Every part after the first is prefixed with the separator's own space, so the
// part MUST be trimmed before the name is read. Without the trim the parser
// reported an empty directive name and every directive after default-src looked
// absent - a broken measurement that hid the real one.
function directives(header) {
  const out = {};
  for (const raw of String(header || '').split(';')) {
    const part = raw.trim();
    const at = part.indexOf(' ');
    if (at < 0) continue;
    out[part.slice(0, at)] = part.slice(at + 1).trim();
  }
  return out;
}

/* ------------------------------------------------------- the served policy */

test('the served policy closes form egress to every other origin', async () => {
  const { base } = await boot();
  const res = await fetch(base + '/desktop/index.html');
  const policy = directives(res.headers.get('content-security-policy'));
  assert.equal(policy['form-action'], "'self'",
    'form-action has NO fallback to default-src: without it a page can POST anywhere. Got: '
    + JSON.stringify(policy));
});

test('the served policy keeps every other fetch-shaped directive closed', async () => {
  const { base } = await boot();
  const res = await fetch(base + '/desktop/index.html');
  const policy = directives(res.headers.get('content-security-policy'));
  for (const [name, value] of Object.entries(REQUIRED)) {
    assert.equal(policy[name], value, name + ' must stay ' + value + ', got ' + JSON.stringify(policy[name]));
  }
});

test('an API response cannot be sniffed into a document with a weaker policy', async () => {
  const { base } = await boot();
  const res = await fetch(base + '/api/session');
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
});

/* ------------------------------------------------------- what the UI builds */

function uiFiles(dir = UI, found = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) uiFiles(full, found);
    else if (/\.(js|mjs|html|css|svg)$/i.test(entry.name)) found.push(full);
  }
  return found;
}

test('no UI file constructs an outbound URL', () => {
  const offenders = [];
  for (const file of uiFiles()) {
    const text = fs.readFileSync(file, 'utf8');
    for (const match of text.match(/https?:\/\/[^\s'"`)<>]+/g) || []) {
      // The SVG namespace is an identifier, never a request.
      if (match === 'http://www.w3.org/2000/svg') continue;
      offenders.push(path.relative(REPO, file) + ': ' + match);
    }
  }
  assert.deepEqual(offenders, [], 'these UI files reach off this machine: ' + offenders.join(' | '));
});

test('no UI file opens a new browsing context by script', () => {
  const offenders = uiFiles().filter((file) => /window\.open\s*\(/.test(fs.readFileSync(file, 'utf8')));
  assert.deepEqual(offenders.map((f) => path.relative(REPO, f)), [],
    'window.open navigates off-origin and no CSP directive governs it');
});

/* ------------------------------------------------- the one link, and its gate */

const OFF_ORIGIN = {
  available: true,
  state: 'AVAILABLE',
  ui: 'https://evil.example/',
  health: { observed: false }, workspace: { observed: false }, git: { observed: false },
  lsp: { observed: false }, authority: { session_established: false, read_only: true },
};
const LOOPBACK = { ...OFF_ORIGIN, ui: 'http://127.0.0.1:4777/' };

// The panel legitimately DISPLAYS the configured UI URL as escaped text, so the
// law is about anchor TARGETS, not about the string appearing anywhere. The
// first version of this law asserted on the text and failed a correct product.
test('a non-loopback Covert URL becomes no link target at all', () => {
  const html = renderCovertPanel(OFF_ORIGIN);
  assert.deepEqual(html.match(/<a\b[^>]*>/g) || [], [],
    'an off-origin link was rendered: ' + html.slice(0, 300));
  assert.equal(/href="https:\/\/evil\.example/.test(html), false,
    'the off-origin host became a link target');
});

test('control: a loopback Covert URL still renders its link', () => {
  const html = renderCovertPanel(LOOPBACK);
  assert.ok(/<a\s/.test(html), 'the loopback link must still render');
  assert.match(html, /rel="noreferrer"/, 'the link must not carry a referrer');
});
