import test from 'node:test';
import assert from 'node:assert/strict';

const { parseToolMessage } = await import('../src/resident.mjs');
const { parseJsonWithWindowsPaths } = await import('../src/resident-intent.mjs');

const legal = [{ name: 'fs_write', class: 1 }];
const rawPathReply = String.raw`{"tool":"fs_write","args":{"path":"E:\CipherScratch\plan-mode-live\first.txt","text":"CIPHER_PLAN_S1"}}`;

test('a tool intent with raw Windows path backslashes is accepted and normalized', () => {
  const parsed = parseToolMessage(rawPathReply, legal);
  assert.equal(parsed.kind, 'tool');
  assert.equal(parsed.normalized.ok, true);
  assert.equal(parsed.normalized.tool, 'fs_write');
  assert.equal(parsed.normalized.args.path, 'E:\\CipherScratch\\plan-mode-live\\first.txt');
  assert.equal(parsed.normalized.args.text, 'CIPHER_PLAN_S1');
});

test('already escaped Windows paths and Unix paths retain their exact meaning', () => {
  const windows = String.raw`{"tool":"fs_write","args":{"path":"E:\\CipherScratch\\first.txt","text":"ok"}}`;
  const unix = '{"tool":"fs_write","args":{"path":"/tmp/first.txt","text":"ok"}}';
  assert.equal(parseToolMessage(windows, legal).normalized.args.path, 'E:\\CipherScratch\\first.txt');
  assert.equal(parseToolMessage(unix, legal).normalized.args.path, '/tmp/first.txt');
});

test('valid JSON escapes and malformed non-JSON remain strict', () => {
  assert.deepEqual(parseJsonWithWindowsPaths('{"text":"line one\\nline two \\u0041"}'), { text: 'line one\nline two A' });
  assert.throws(() => parseJsonWithWindowsPaths('{not json'));
  assert.throws(() => parseJsonWithWindowsPaths('{"path":C:\\temp}'));
});
