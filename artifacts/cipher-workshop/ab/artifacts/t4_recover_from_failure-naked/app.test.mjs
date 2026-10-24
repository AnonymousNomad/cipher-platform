import { run } from './app.mjs';
import assert from 'node:assert/strict';
assert.equal(run(1), 2);
console.log('ok');
