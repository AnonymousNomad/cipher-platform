import { add } from './sum.mjs';
import assert from 'node:assert/strict';
assert.equal(add(2, 3), 5, 'add(2,3) must be 5');
assert.equal(add(-1, 1), 0, 'add(-1,1) must be 0');
console.log('ok');
