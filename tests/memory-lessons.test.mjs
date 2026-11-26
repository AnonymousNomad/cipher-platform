// node --test suite for the lesson ledger (src/delegation/memory-lessons.mjs).
// Hermetic: a temp home, no real CipherHome writes.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

import { LESSON_SCHEMA, isCitation, recordLesson, lessonsFor, renderLessons } from '../src/delegation/memory-lessons.mjs';

function tempHome() {
  const d = path.join(os.tmpdir(), 'lesson-test', randomUUID());
  fs.mkdirSync(d, { recursive: true });
  return d;
}

test('lessons: an uncited lesson is REFUSED at the store boundary', () => {
  const home = tempHome();
  for (const cite of [undefined, null, '', '   ', 'just a feeling', 'because']) {
    const out = recordLesson({ home, lane: 'cipher', text: 'something I think I learned', cite });
    assert.equal(out.ok, false, 'cite=' + JSON.stringify(cite) + ' must be refused');
    assert.equal(out.error, 'LESSON_UNCITED');
  }
  // and nothing reached disk
  assert.equal(lessonsFor({ home, lane: 'cipher' }).length, 0);
});

test('lessons: accepted citation shapes are the ones a receipt can verify', () => {
  const good = [
    'mem_0123456789ab',
    'audit:2026-11-22T18:35:12',
    'journal:20261122-build15',
    'evidence:1234-5678',
    'E:/pc-manager/src/delegation/broker.mjs',
    'C:\\NomadicLabs\\crew-dispatcher\\README.md',
    'm_cyg6i4uo_2tfef8qrv',
    '2026-11-22T18:35:12.000Z',
  ];
  for (const c of good) assert.equal(isCitation(c), true, 'should accept: ' + c);
  const bad = ['the vibe', 'abc', 'TODO', 'I remember', ''];
  for (const b of bad) assert.equal(isCitation(b), false, 'should refuse: ' + b);
});

test('lessons: an empty text and an oversize text are both structured refusals', () => {
  const home = tempHome();
  const empty = recordLesson({ home, lane: 'x', text: '   ', cite: 'mem_0123456789ab' });
  assert.equal(empty.ok, false);
  assert.equal(empty.error, 'LESSON_TEXT_REQUIRED');

  const big = recordLesson({ home, lane: 'x', text: 'x'.repeat(900), cite: 'mem_0123456789ab' });
  assert.equal(big.ok, false);
  assert.equal(big.error, 'LESSON_TOO_LONG');
});

test('lessons: a cited lesson is stored append-only (prior records survive)', () => {
  const home = tempHome();
  const a = recordLesson({ home, lane: 'cipher', text: 'first lesson', cite: 'mem_aaaaaaaaaaaa' });
  assert.equal(a.ok, true);
  assert.equal(a.lesson.schema, LESSON_SCHEMA);
  const b = recordLesson({ home, lane: 'cipher', text: 'second lesson', cite: 'audit:2026-11-22T19:00:00' });
  assert.equal(b.ok, true);

  const raw = fs.readFileSync(a.stored_in, 'utf8').trim().split(/\r?\n/);
  assert.equal(raw.length, 2, 'append-only: two lines, not an overwrite');
  assert.equal(JSON.parse(raw[0]).text, 'first lesson');
});

test('lessons: retrieval is lane-scoped and newest-first', () => {
  const home = tempHome();
  recordLesson({ home, lane: 'cipher', text: 'cipher one', cite: 'mem_0123456789ab' });
  recordLesson({ home, lane: 'covert', text: 'covert one', cite: 'mem_bbbbbbbbbbbb' });
  recordLesson({ home, lane: 'cipher', text: 'cipher two', cite: 'mem_cccccccccccc' });

  const c = lessonsFor({ home, lane: 'cipher' });
  assert.equal(c.length, 2);
  assert.equal(c[0].text, 'cipher two', 'newest first');
  assert.equal(c[1].text, 'cipher one');

  const cv = lessonsFor({ home, lane: 'covert' });
  assert.equal(cv.length, 1);
  assert.equal(cv[0].text, 'covert one');
});

test('lessons: an unknown lane is an honest empty, never an error or a fabricated line', () => {
  const home = tempHome();
  assert.deepEqual(lessonsFor({ home, lane: 'never-touched' }), []);
  const md = renderLessons({ home, lane: 'never-touched' });
  assert.ok(md.indexOf('none recorded') >= 0);
  assert.ok(md.indexOf('honest empty') >= 0);
});

test('lessons: rendered block carries every citation', () => {
  const home = tempHome();
  recordLesson({ home, lane: 'cipher', text: 'a', cite: 'mem_0123456789ab' });
  recordLesson({ home, lane: 'cipher', text: 'b', cite: 'audit:2026-11-22T19:00:00' });
  const md = renderLessons({ home, lane: 'cipher' });
  assert.ok(md.indexOf('mem_0123456789ab') >= 0, 'cite a present');
  assert.ok(md.indexOf('audit:2026-11-22T19:00:00') >= 0, 'cite b present');
  assert.ok(md.indexOf('## LESSONS') === 0, 'the block is headed');
});
