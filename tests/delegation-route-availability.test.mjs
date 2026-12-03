import test from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

const external = await import(pathToFileURL('E:/pc-manager/src/delegation/opencode-adapter.mjs').href);
const adapter = await import(pathToFileURL('E:/pc-manager/src/delegation/specialist-adapter.mjs').href);

test('an unmapped route is UNPUBLISHED even when the registry is unreadable', () => {
  const result = external.routeAvailability('opencode/definitely-not-a-real-route', { routes: null });
  assert.equal(result.state, 'UNPUBLISHED');
  assert.equal(result.known, true);
});

test('a mapped route stays UNKNOWN when its registry is unreadable', () => {
  const result = external.routeAvailability('opencode/deepseek-v4.1-flash-free', { routes: null });
  assert.equal(result.state, 'UNKNOWN');
  assert.equal(result.known, false);
});

test('an explicit route set still controls published and unpublished states', () => {
  const routes = new Set(['opencode/deepseek-v4.1-flash-free']);
  assert.equal(external.routeAvailability('opencode/deepseek-v4.1-flash-free', { routes }).state, 'PUBLISHED');
  assert.equal(external.routeAvailability('opencode/definitely-not-a-real-route', { routes }).state, 'UNPUBLISHED');
});

test('the local lifecycle fixture is enabled only by its explicit test flag', () => {
  delete process.env.CIPHER_DELEGATION_FIXTURE;
  assert.equal(adapter.kindFor('cipher-code'), 'cipher-claw');
  process.env.CIPHER_DELEGATION_FIXTURE = '1';
  assert.equal(adapter.kindFor('cipher-code'), 'local-fixture');
  delete process.env.CIPHER_DELEGATION_FIXTURE;
});

// THE ROUTE TABLE LISTS EACH ROUTE ONCE, AND A SUBSTITUTED ID SAYS SO.
// The local fixture lane deliberately answers to the claw's cipher-code id,
// so with the test switch on that one id is served by the fixture lane
// instead of the claw's own code tier. Listing it twice made the route
// count lie; dropping it silently would hide a real ladder tier. The
// surviving row names the lane that would actually run that id.
test('the route table lists each route once and names the lane that serves a substituted id', async () => {
  process.env.CIPHER_DELEGATION_FIXTURE = '1';
  const withFixture = await adapter.routes();
  delete process.env.CIPHER_DELEGATION_FIXTURE;
  const ids = withFixture.map((route) => String(route.specialist || '').toLowerCase()).filter(Boolean);
  const duplicates = [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))];
  assert.deepEqual(duplicates, [], 'the route table must not list the same route twice');
  const substituted = withFixture.filter((route) => route.specialist === 'cipher-code');
  assert.equal(substituted.length, 1, 'the cipher-code id must appear exactly once');
  assert.equal(substituted[0].kind, 'local-fixture', 'the substituted id must name the lane that would run it');
  assert.equal(substituted[0].substitutes, 'cipher-claw:cipher-code', 'the substituted row must name the lane it stands in for');
  const withoutFixture = await adapter.routes();
  const clawCode = withoutFixture.filter((route) => route.specialist === 'cipher-code');
  assert.equal(clawCode.length, 1, 'the cipher-code id must appear exactly once without the test switch');
  assert.equal(clawCode[0].kind, 'cipher-claw', 'without the test switch the claw lane serves its own id');
  assert.equal(clawCode[0].substitutes ?? null, null, 'a claw route substitutes for nothing');
});
