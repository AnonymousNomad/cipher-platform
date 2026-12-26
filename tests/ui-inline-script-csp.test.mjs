// The daemon serves every UI page under a Content-Security-Policy whose script
// directive allows only same-origin files (src/http-server.mjs). Under that policy
// an inline <script> element never executes and an inline event-handler attribute
// never fires, so the page ships behaviour that can never run. This test reads the
// policy from the product itself rather than from a copy of it, and fails on any
// shipped page that relies on inline script.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../', import.meta.url));
const UI_ROOT = path.join(REPO, 'src', 'ui');
const SERVER = path.join(REPO, 'src', 'http-server.mjs');
const EXECUTABLE_TYPES = new Set(['', 'module', 'text/javascript', 'application/javascript']);

function htmlFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...htmlFiles(full));
    else if (entry.isFile() && entry.name.toLowerCase().endsWith('.html')) out.push(full);
  }
  return out;
}

function scriptSrcDirective(source) {
  const match = source.match(/'Content-Security-Policy',\s*"([^"]*)"/);
  assert.ok(match, 'the Content-Security-Policy header value was not found in src/http-server.mjs');
  const directive = match[1].split(';').map((part) => part.trim()).find((part) => part.startsWith('script-src'));
  assert.ok(directive, 'the served policy sets no script-src directive');
  return directive.split(/\s+/).slice(1);
}

function lineOf(source, index) {
  return source.slice(0, index).split(/\r?\n/).length;
}

test('the served script policy forbids inline script, so this test is not vacuous', () => {
  const sources = scriptSrcDirective(fs.readFileSync(SERVER, 'utf8'));
  assert.ok(sources.includes("'self'"), 'expected the policy to allow same-origin script files');
  assert.ok(!sources.includes("'unsafe-inline'"), 'the policy allows inline script, so the page test below would be vacuous');
});

test('no shipped UI page relies on inline script that the served policy blocks', () => {
  const files = htmlFiles(UI_ROOT);
  // RETARGETED 2026-12-24 (operator: ModelScope moved out of the main face into Settings):
  // the approved face ships EXACTLY three pages (01 LOCAL index.html / 02 CLOUD cloud.html /
  // SETTINGS settings.html). 2026-12-26 (H5 SCHEDULED slot): the slots page slots.html
  // joins as a fourth page, reached from the left-rail SLOTS card, never a top nav tab.
  // The inline-script law is unchanged and applies to every shipped page; the count is
  // locked in both directions.
  assert.equal(files.length, 4, 'the approved face ships exactly four pages (01 LOCAL / 02 CLOUD / SETTINGS / SLOTS), found ' + files.length);
  const offenders = [];
  for (const file of files) {
    const source = fs.readFileSync(file, 'utf8');
    const rel = path.relative(REPO, file).split(path.sep).join('/');
    for (const match of source.matchAll(/<script\b[^>]*>/gi)) {
      const tag = match[0];
      const typeMatch = tag.match(/\btype\s*=\s*["']?([^"'\s>]+)/i);
      const type = typeMatch ? typeMatch[1].toLowerCase() : '';
      if (!EXECUTABLE_TYPES.has(type)) continue;
      if (!/\bsrc\s*=/.test(tag)) offenders.push(rel + ':' + lineOf(source, match.index) + ' inline <script> element');
    }
    const markup = source
      .replace(/<script\b[\s\S]*?<\/script>/gi, '')
      .replace(/<style\b[\s\S]*?<\/style>/gi, '');
    for (const match of markup.matchAll(/<[a-zA-Z][^>]*>/g)) {
      const handler = match[0].match(/\son[a-z]+\s*=\s*["']/i);
      if (handler) offenders.push(rel + ':' + lineOf(markup, match.index) + ' inline handler ' + handler[0].trim());
    }
  }
  assert.deepEqual(
    offenders,
    [],
    'inline script that the served policy blocks, so the page ships dead behaviour: ' + offenders.join('; '),
  );
});
