import { range } from './range.mjs';
import assert from 'node:assert/strict';
assert.deepEqual(range(0), []);
assert.deepEqual(range(3), [0, 1, 2]);
assert.deepEqual(range(5), [0, 1, 2, 3, 4]);
console.log('ok');
