// The pairing page must always tell the operator what is happening. Its status
// line lived inside the hidden offer block, so when the daemon had no offer - or
// when the browser had no session - the page showed a title card and nothing
// else: no code, no error, no instruction.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../', import.meta.url));
const html = fs.readFileSync(path.join(REPO, 'src/ui/nextgen/pair.html'), 'utf8');
const js = fs.readFileSync(path.join(REPO, 'src/ui/nextgen/pair.js'), 'utf8');

// The offer block contains nested divs, so its extent is found by counting them.
function elementRange(source, id) {
  const at = source.indexOf('id="' + id + '"');
  assert.ok(at >= 0, 'no element with id ' + id);
  const start = source.lastIndexOf('<', at);
  let depth = 0;
  const re = /<\/?div\b[^>]*>/g;
  re.lastIndex = start;
  let m;
  while ((m = re.exec(source))) {
    if (m[0].startsWith('</')) { depth--; if (depth === 0) return { start, end: m.index + m[0].length }; }
    else depth++;
  }
  throw new Error('unbalanced div for id ' + id);
}

test('the pairing status line is not inside the hidden offer block', () => {
  const offer = elementRange(html, 'offer');
  const state = html.indexOf('id="state"');
  assert.ok(state >= 0, 'the pairing page has no status line');
  assert.ok(state < offer.start || state > offer.end, 'the status line is inside the offer block, so it is invisible whenever that block is hidden');
});

test('the pairing page tells the operator why the token form appeared', () => {
  const branch = js.slice(js.indexOf('r.status === 401'));
  const stop = branch.indexOf('return;');
  assert.ok(stop > 0, 'the 401 branch was not found');
  assert.match(branch.slice(0, stop), /setState\(\$\('state'\)/, 'the 401 branch shows the token form without saying why');
});
