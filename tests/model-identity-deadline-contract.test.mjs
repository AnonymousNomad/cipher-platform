import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

// The identity gate's deadline is size-aware and lives in
// src/models/artifact-identity.mjs. A client-side deadline shorter than it
// turns a verification that is still completing into a reported failure, and
// the profile then looks broken while the server goes on to finish and cache
// the digest. These two calls must therefore impose no client deadline of
// their own: a duplicated bound is how the two drift apart.
const ui = fs.readFileSync(new URL('../src/ui/app.js', import.meta.url), 'utf8');

for (const route of ['/api/model/verify', '/api/model/select']) {
  test(`the UI imposes no client deadline on ${route}`, () => {
    const call = ui.match(new RegExp(`jpost\\('${route}'[\\s\\S]{0,240}?\\)\\s*;`));
    assert.ok(call, `${route} call not found in src/ui/app.js`);
    assert.match(call[0], /\}, 0\)/, `${route} must pass 0 (no client abort)`);
  });
}

test('the identity deadline is a single source of truth', async () => {
  const { identityTimeoutMs } = await import('../src/models/artifact-identity.mjs');
  const source = fs.readFileSync(new URL('../src/models/artifact-identity.mjs', import.meta.url), 'utf8');
  assert.equal(identityTimeoutMs(0), 120000);
  assert.ok(identityTimeoutMs(5335289696) > 799300);
  // A hard-coded 120 s deadline must not reappear at the call site.
  assert.match(source, /options\.timeoutMs \|\| identityTimeoutMs\(stat\.size\)/);
});
