import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// PHASE C CONTRACT, PART 5 - the CLOUD surface learns the providers.
//
// THE LAWS THIS FILE LOCKS:
//   1. the operator can see every slot, whether it is ON, whether a key is
//      PRESENT, and what the ceiling is - from the projection, never from a
//      value this surface invented;
//   2. a key value can never be rendered: the surface reads presence only;
//   3. a mission sends the provider the operator actually chose;
//   4. enabling a slot, setting a ceiling and discovering models are OPERATOR
//      acts that go through the operator routes with the CSRF header;
//   5. the fixture warning is DERIVED from the selection, so a real provider
//      is never described as a fixture;
//   6. the surface still does not animate.

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DESKTOP = path.join(ROOT, 'src', 'ui', 'desktop');
const read = (name) => fs.readFileSync(path.join(DESKTOP, name), 'utf8');

test('the surface carries a providers card and a provider choice in the mission seat', () => {
  const html = read('cloud.html');
  assert.equal(html.includes('id="card-providers"'), true, 'the providers card must exist');
  assert.equal(html.includes('id="providers-list"'), true, 'the card must have a list');
  assert.equal(html.includes('id="provider-select"'), true, 'the mission seat must offer a provider choice');
  assert.equal(html.includes('id="provider-slot"'), true, 'the operator must be able to name a slot');
});

test('the surface renders credential PRESENCE and never a value', () => {
  const js = read('cloud.js');
  assert.equal(js.includes('credential.present'), true, 'the surface must read presence');
  assert.equal(/api[_-]?key|authorization|bearer/i.test(js), false, 'the surface must never touch a key value');
});

test('the provider rows are read from the projection and state what is unknown', () => {
  const js = read('cloud.js');
  assert.equal(js.includes('state.providers'), true, 'the rows must come from the projection');
  assert.equal(js.includes('state.discovery'), true, 'the discovered catalogue must be shown');
  assert.equal(js.includes('NOT DISCOVERED'), true, 'a slot with no catalogue must say so');
});

test('a mission sends the provider the operator chose', () => {
  const js = read('cloud.js');
  assert.equal(js.includes('provider: S.provider'), true, 'the mission body must carry the chosen provider');
  assert.equal(js.includes('/api/cloud/mission'), true);
});

test('the operator acts go through the operator routes with the CSRF header', () => {
  const js = read('cloud.js');
  assert.equal(js.includes('/api/cloud/provider'), true, 'the enable and ceiling act must use the operator route');
  assert.equal(js.includes('/api/cloud/discover'), true, 'discovery must use the operator route');
  const acts = js.split('/api/cloud/provider').length - 1;
  assert.equal(acts >= 1, true);
  assert.equal(js.includes("'X-Cipher-CSRF'"), true, 'every operator act must carry the CSRF header');
});

test('the fixture warning is derived, never a fixed claim about a real provider', () => {
  const html = read('cloud.html');
  const js = read('cloud.js');
  assert.equal(html.includes('so nothing leaves this machine and no credits are spent'), false,
    'the static paragraph must not survive: it would describe a real provider as a fixture');
  assert.equal(js.includes('runWarn'), true, 'the warning must be set from the selected provider');
});

test('the surface still adds no animation of its own', () => {
  const css = read('design-cloud-ui.css');
  assert.equal(/@keyframes/i.test(css), false);
  assert.equal(/animation\s*:/i.test(css.replace(/animation\s*:\s*none[^;}]*/gi, '')), false);
});

// THE ACT ANSWER MUST BE REACHABLE. The providers panel is taller than the
// rail it sits in, so an answer written below the fold would be a result the
// operator never sees.
test('an operator act brings its own answer into view', () => {
  const js = read('cloud.js');
  assert.equal(js.includes("el.actResult.scrollIntoView({ block: 'nearest' })"), true,
    'the act result must be brought into view');
});

// AN OLDER DAEMON ANSWERS WITHOUT A PROVIDER BLOCK. The surface must name
// that, never invent an empty set of providers that would read as "none
// declared" and invite the operator to enable something that is not there.
test('a projection without a provider block is named, not invented', () => {
  const js = read('cloud.js');
  assert.equal(js.includes('this projection carries no provider block'), true,
    'the missing block must be stated');
});
