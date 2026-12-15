import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const script = 'E:/cipher-platform/scripts/phase04-suite-compare.mjs';
function write(dir, name, value) {
  const file = path.join(dir, name);
  fs.writeFileSync(file, JSON.stringify(value));
  return file;
}
function failure(name, cause = 'same-cause') {
  return { file: 'example.test.mjs', name, cause, location: 'example.test.mjs:1:1' };
}
function record(name, summary, failures) {
  return { schema: 'cipher-full-suite-classification/2', at: '2026-12-15T00:00:00Z', tap_file: name, complete: true, summary, failures_counted: failures.length, failures };
}
function compare(baseline, current) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'suite-compare-'));
  const before = write(dir, 'before.json', baseline);
  const after = write(dir, 'after.json', current);
  const out = path.join(dir, 'delta.json');
  execFileSync(process.execPath, [script, before, after, out], { encoding: 'utf8' });
  return JSON.parse(fs.readFileSync(out, 'utf8'));
}

test('absolute and relative Windows failure paths are the same failure identity', () => {
  const before = record('before.tap', { tests: 1, pass: 0, fail: 1 }, [failure('E:\\pc-manager\\tests\\example.test.mjs')]);
  const after = record('after.tap', { tests: 1, pass: 0, fail: 1 }, [failure('tests\\example.test.mjs')]);
  const delta = compare(before, after);
  assert.equal(delta.no_failure_set_delta, true);
  assert.equal(delta.added_failures.length, 0);
  assert.equal(delta.removed_failures.length, 0);
});

test('a genuinely new failure remains visible after path canonicalization', () => {
  const before = record('before.tap', { tests: 1, pass: 0, fail: 1 }, [failure('E:\\pc-manager\\tests\\example.test.mjs')]);
  const after = record('after.tap', { tests: 2, pass: 0, fail: 2 }, [
    failure('tests\\example.test.mjs'),
    failure('tests\\new.test.mjs', 'different-cause'),
  ]);
  const delta = compare(before, after);
  assert.equal(delta.no_failure_set_delta, false);
  assert.equal(delta.added_failures.length, 1);
  assert.equal(delta.removed_failures.length, 0);
  assert.equal(delta.added_failures[0].cause, 'different-cause');
});
