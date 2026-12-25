// THE BROWSER EGRESS CONTRACT.
//
// THE PREMISE WAS REPLACED BY A MEASUREMENT (2026-12-05).
// The plan said the egress guard should be wired into browser fetch and links.
// Measured first, that premise was wrong in three places:
//
//   1. Browser fetch egress is ALREADY closed. The daemon serves every page
//      under connect-src 'self', which governs fetch, XHR, WebSocket and
//      sendBeacon. The ~25 fetch() calls in the UI are all same-origin.
//   2. RETIRED 2026-12-20 (D168/D37): the loopback-gated target="_blank" link
//      (covert-panel.mjs) was removed with the old face. The approved two-tab
//      face renders only same-origin tab anchors; the face-level anchor lock at
//      the bottom of this file preserves the intent, stricter.
//   3. No file under src/ui builds an outbound URL at all. Every http(s)://
//      literal is the SVG namespace or sits in a markdown document.
//
// THE REAL HOLE: form-action. That directive has NO fallback to default-src,
// so a page served by the daemon could submit a form to ANY origin. The shipped
// face carries ONE form (the composer in index.html); the form-action law covers
// it. (The old header listed deck.js and plan-ui.mjs - both removed with the
// old face; the count follows the shipped face, not the superseded one.)
//
// THE LAW: nothing a Cipher page renders can carry data off this machine.
// Forms are restricted to the daemon's own origin; every other fetch-shaped
// directive stays closed; and no UI file may construct an outbound URL.

import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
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
// (the covert-panel.mjs import was removed 2026-12-20 with the retarget below -
// the module died with the old face; its link law now lives at the face level)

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
    if (entry.isDirectory()) {
      // Vendored third-party packages are exempt from the text scan and audited
      // instead: the bytes are pinned by sha256 in their VENDOR.md and the one
      // outbound path (xterm OSC 8 hyperlinks) is overridden inert by the panel.
      if (entry.name === 'vendor') continue;
      uiFiles(full, found);
    }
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

test('vendored UI packages are hash-pinned and their one outbound path is inert', () => {
  const dir = path.join(UI, 'desktop', 'vendor', 'xterm');
  const manifest = fs.readFileSync(path.join(dir, 'VENDOR.md'), 'utf8');
  const bytes = fs.readFileSync(path.join(dir, 'xterm.mjs'));
  const hash = createHash('sha256').update(bytes).digest('hex');
  assert.ok(manifest.includes(hash), 'the vendored xterm.mjs matches its recorded sha256');
  assert.ok(manifest.includes('window.open'), 'the manifest names the window.open in the vendored build');
  const panel = fs.readFileSync(path.join(UI, 'desktop', 'terminal-panel.js'), 'utf8');
  assert.match(panel, /linkHandler:\s*\{\s*activate\s*\(\)\s*\{[^}]*\}/, 'the panel overrides the OSC 8 link handler with an inert one');
});

/* ------------------------- the link law, at the face level (retarget) ------- */

// RETARGETED 2026-12-20 (D168/D37): the loopback-gated external-link subject
// (covert-panel.mjs) was removed with the old face; the approved two-tab face
// renders only same-origin tab anchors. The intent is preserved at face level
// and made stricter: every anchor on every shipped page must be same-origin
// navigation (base-uri is 'none', so a relative href is same-origin by
// construction), and no anchor may open a new browsing context. If an external
// link surface ever returns, the loopback-gating law returns with it.
test('the shipped face renders no external link targets and no new browsing contexts', () => {
  const files = uiFiles().filter((f) => f.endsWith('.html'));
  assert.ok(files.length >= 2, 'the scan must see the shipped face');
  const offenders = [];
  let anchors = 0;
  for (const file of files) {
    const source = fs.readFileSync(file, 'utf8');
    const rel = path.relative(REPO, file).split(path.sep).join('/');
    for (const m of source.matchAll(/<a\b[^>]*>/gi)) {
      anchors += 1;
      const tag = m[0];
      if (/\btarget\s*=/i.test(tag)) offenders.push(rel + ': anchor carries target= - no new browsing context may open');
      const href = (tag.match(/href\s*=\s*["']([^"']+)["']/i) || [])[1];
      if (href === undefined) { offenders.push(rel + ': anchor carries no href'); continue; }
      if (/^[a-z][a-z0-9+.-]*:/i.test(href)) { offenders.push(rel + ': anchor href "' + href + '" carries a scheme (external)'); continue; }
      if (href.startsWith('//')) { offenders.push(rel + ': anchor href "' + href + '" is protocol-relative (external)'); continue; }
    }
  }
  // Control: the scan must actually be looking at the face's tab anchors.
  assert.ok(anchors >= 4, 'control: the shipped face renders its tab anchors (found ' + anchors + ')');
  assert.deepEqual(offenders, [], 'link defects: ' + offenders.join('; '));
});
