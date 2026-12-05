// THE STREAM-LOSS HONESTY CONTRACT.
//
// A surface that reads /api/events and loses that stream must SAY SO. Two
// experiment surfaces did not. The fault-injection walkthrough recorded them
// as reviews rather than defects only because the instrument cannot see a
// stream that dies without a word:
//
//   circuit/app.js
//     es.onerror closed the stream and showed nothing, so the last execution
//     trace kept rendering as if it were still live.
//
//   constellation/cipher-chat.js
//     a dead stream was reported as "Awaiting backend response" while a turn
//     was busy - a claim that the backend is still answering - and as nothing
//     at all when idle. The shared client never re-opens a stream that ended,
//     so the surface stayed dead for the rest of the session.
//
// THE LAW
//   When the event stream is lost a surface must (1) name the lost stream in
//   the place that owns it, (2) never present the last stream-derived reading
//   as a current one, and (3) never claim the backend is still answering.
//   A surface that cannot re-open the stream must say that too.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../', import.meta.url));
const CIRCUIT = fs.readFileSync(path.join(REPO, 'src', 'ui', 'circuit', 'app.js'), 'utf8');
const CHAT = fs.readFileSync(path.join(REPO, 'src', 'ui', 'constellation', 'cipher-chat.js'), 'utf8');

function extractFunction(source, name) {
  const all = source.split(/\r?\n/);
  const start = all.findIndex((line) => line.startsWith('function ' + name + '(') || line.startsWith('async function ' + name + '('));
  if (start < 0) return '';
  let depth = 0;
  const taken = [];
  for (let i = start; i < all.length; i += 1) {
    taken.push(all[i]);
    for (const character of all[i]) {
      if (character === '{') depth += 1;
      else if (character === '}') depth -= 1;
    }
    if (depth === 0) break;
  }
  return taken.join('\n');
}

test('circuit no longer closes a lost stream in silence', () => {
  assert.equal(/es\.onerror\s*=\s*\(\)\s*=>\s*es\.close\(\)/.test(CIRCUIT), false,
    'the silent close is the defect: a lost stream must be shown, not swallowed');
});

test('circuit records that its stream is lost', () => {
  assert.ok(CIRCUIT.includes('streamLost'), 'circuit must keep a stream-lost state');
  assert.match(CIRCUIT, /streamLost\s*=\s*true/, 'the error path must set the state');
});

test('circuit shows the lost stream and stops presenting the last trace as live', () => {
  assert.match(CIRCUIT, /LOST|UNREACHABLE|STREAM DOWN/, 'a lost stream must be named on screen');
  const render = extractFunction(CIRCUIT, 'render');
  assert.ok(render.includes('streamLost'), 'the render must read the stream-lost state');
});

test('circuit re-opens a stream it lost', () => {
  assert.match(CIRCUIT, /setTimeout\([^)]*connect/, 'a lost stream must be re-opened, not abandoned');
});

test('constellation never reports a dead stream as a backend that is still answering', () => {
  const connect = extractFunction(CHAT, 'connectActivityStream');
  assert.ok(connect.length > 0, 'connectActivityStream must still exist');
  assert.equal(connect.includes('Awaiting backend response'), false,
    'a dead stream is not a backend that is still answering');
  assert.match(connect, /LOST|UNREACHABLE|STREAM DOWN/, 'the lost stream must be named on screen');
});

test('constellation re-opens a stream it lost', () => {
  const connect = extractFunction(CHAT, 'connectActivityStream');
  assert.match(connect, /setTimeout\([^)]*connectActivityStream/, 'a lost stream must be re-opened, not abandoned');
});

test('constellation marks a stream-derived reading as held when the stream is lost', () => {
  const connect = extractFunction(CHAT, 'connectActivityStream');
  assert.match(connect, /streamLost|held|last known|LAST KNOWN/i,
    'the last reading must not be presented as a current one');
});
