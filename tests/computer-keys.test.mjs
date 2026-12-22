// KEY VOCABULARY CONTRACT (Phase A.2). The live cloud run (D158) died on
// UNKNOWN_KEY: meta because models speak modern key names and the Win32
// layer only knew a smaller alias set. The normalizer maps model
// vocabulary onto the product's BEFORE a keystroke is sent. Pure: a table
// and a split - no Win32, no side effects, no I/O.
import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeKeyCombo } from '../src/capabilities/computer-keys.mjs';

test('meta-family names normalize to the product win key', () => {
  assert.deepEqual(normalizeKeyCombo('meta'), { ok: true, keys: 'win', parts: ['win'] });
  assert.deepEqual(normalizeKeyCombo('cmd'), { ok: true, keys: 'win', parts: ['win'] });
  assert.deepEqual(normalizeKeyCombo('super'), { ok: true, keys: 'win', parts: ['win'] });
  assert.deepEqual(normalizeKeyCombo('meta+l'), { ok: true, keys: 'win+l', parts: ['win', 'l'] });
});

test('arrow and alias names normalize onto the Win32 vocabulary', () => {
  assert.deepEqual(normalizeKeyCombo('arrowup'), { ok: true, keys: 'up', parts: ['up'] });
  assert.deepEqual(normalizeKeyCombo('arrowdown'), { ok: true, keys: 'down', parts: ['down'] });
  assert.deepEqual(normalizeKeyCombo('escape'), { ok: true, keys: 'esc', parts: ['esc'] });
  assert.deepEqual(normalizeKeyCombo('ctrl+l'), { ok: true, keys: 'ctrl+l', parts: ['ctrl', 'l'] });
  assert.deepEqual(normalizeKeyCombo('enter'), { ok: true, keys: 'enter', parts: ['enter'] });
  assert.deepEqual(normalizeKeyCombo('f5'), { ok: true, keys: 'f5', parts: ['f5'] });
});

test('single characters pass through untouched (the PS layer uppercases)', () => {
  assert.deepEqual(normalizeKeyCombo('a'), { ok: true, keys: 'a', parts: ['a'] });
});

test('an unknown key is refused with the known vocabulary in the detail', () => {
  const r = normalizeKeyCombo('banana');
  assert.equal(r.ok, false);
  assert.equal(r.error, 'UNKNOWN_KEY');
  assert.match(r.detail, /banana/);
  assert.match(r.detail, /known/i);
});

test('a chord with one unknown part is refused whole, before any keystroke', () => {
  const r = normalizeKeyCombo('meta+banana');
  assert.equal(r.ok, false);
  assert.equal(r.error, 'UNKNOWN_KEY');
});

test('empty input is refused as KEYS_REQUIRED', () => {
  assert.equal(normalizeKeyCombo('').error, 'KEYS_REQUIRED');
  assert.equal(normalizeKeyCombo(null).error, 'KEYS_REQUIRED');
});
