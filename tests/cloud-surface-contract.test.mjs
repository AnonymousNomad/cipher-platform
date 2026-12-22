import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// PHASE 3A CONTRACT - the CIPHER / CLOUD surface.
//
// The law this file locks:
//   1. the cloud surface is a RENAME of the old one, not a second copy;
//   2. no foreign runtime name survives on a surface we ship;
//   3. the surface reads OUR projection, never a foreign store;
//   4. the route table is registered, method-exact and handler-complete;
//   5. the projection never overstates what has actually been run.

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DESKTOP = path.join(ROOT, 'src', 'ui', 'desktop');

const read = (abs) => fs.readFileSync(abs, 'utf8');
const desktop = (name) => path.join(DESKTOP, name);

test('the cloud surface exists under its own name and the retired surface files are gone', () => {
  for (const file of ['cloud.html', 'cloud.js', 'cloud-task.mjs', 'design-cloud-ui.css']) {
    assert.equal(fs.existsSync(desktop(file)), true, file + ' must exist');
  }
  for (const file of ['dsh.html', 'dsh.js', 'dsh-task.mjs', 'design-dsh-ui.css']) {
    assert.equal(fs.existsSync(desktop(file)), false, file + ' must not remain as a live surface');
  }
});

test('no foreign runtime branding survives anywhere on the cloud surface', () => {
  for (const file of ['cloud.html', 'cloud.js', 'cloud-task.mjs', 'design-cloud-ui.css']) {
    const text = read(desktop(file)).toLowerCase();
    assert.equal(text.includes('dsh'), false, file + ' still carries the dsh name');
    assert.equal(text.includes('deepseek'), false, file + ' still carries the foreign vendor name');
  }
});

test('the top navigation points at the cloud surface', () => {
  const index = read(desktop('index.html'));
  assert.equal(index.includes('/desktop/cloud.html'), true, 'the nav must link the cloud surface');
  assert.equal(index.includes('/desktop/dsh.html'), false, 'the nav must not link the retired surface');
  // RETARGETED 2026-12-20 (D168/D37): the approved v6 face has TWO tabs - 01 LOCAL and
  // 02 CLOUD. The old assertion demanded a THIRD tab (<i>03</i>CLOUD), a shape the
  // owner's two-tab decision supersedes. The retarget keeps the intent (the nav points
  // at the cloud surface) and is STRICTER: the approved shape is locked, and a third
  // tab must not exist.
  assert.equal(/<i>01<\/i>LOCAL/.test(index), true, 'the first tab must be labelled LOCAL');
  assert.equal(/<i>02<\/i>CLOUD/.test(index), true, 'the second tab must be labelled CLOUD');
  assert.equal(/<i>03<\/i>/.test(index), false, 'the approved face has exactly two tabs - no third tab may exist');
});

test('the cloud surface reads our own projection and never a foreign session store', () => {
  const js = read(desktop('cloud.js'));
  assert.equal(js.includes('/api/cloud/state'), true, 'the surface must read our projection');
  assert.equal(js.includes('/api/dsh/state'), false, 'the surface must not read the foreign store');
});

test('the cloud route table is registered, method-exact and handler-complete', async () => {
  const routes = await import('../src/cloud/routes.mjs');
  const state = routes.matchCloudRoute('/api/cloud/state', 'GET');
  assert.equal(state && state.method, 'GET', 'the state route must be a GET');
  assert.equal(routes.matchCloudRoute('/api/cloud/state', 'POST'), null, 'the state route must not answer POST');
  assert.equal(routes.matchCloudRoute('/api/dsh/state', 'GET'), null, 'the retired route must not be part of the cloud table');
  for (const route of routes.CLOUD_ROUTES) {
    assert.equal(typeof routes.cloudRouteHandlers[route.id], 'function', route.id + ' has no handler');
  }
  const server = read(path.join(ROOT, 'src', 'server.mjs'));
  assert.equal(server.includes("from './cloud/routes.mjs'"), true, 'the server must import the cloud route table');
  assert.equal(server.includes('/api/dsh/state'), true, 'the legacy dsh route must survive as history');
});

test('the cloud projection reports the cloud tier honestly', async () => {
  const { projectCloudState } = await import('../src/cloud/projection.mjs');
  const state = projectCloudState();
  assert.equal(state.schema, 'cipher-cloud-state/1');
  assert.equal(state.honesty.provider, 'FIXTURE');
  assert.equal(state.honesty.real_model_gate, 'NOT_RUN');
  assert.equal(state.honesty.network_egress, 'NONE');
  assert.equal(state.honesty.credits_spent, 0);
  const cloudModels = state.models.filter((m) => m.tier === 'cloud');
  assert.equal(cloudModels.length >= 2, true, 'both cloud-tier models must be registered');
  for (const model of cloudModels) {
    assert.equal(model.hosted_api_id === null || String(model.hosted_api_id).includes('UNVERIFIED'), true, model.id + ' must not hard-code a hosted id');
    assert.equal(String(model.qualification_scope).includes('NOT_RUN'), true, model.id + ' must not claim a qualification it does not have');
  }
  for (const role of state.roles) assert.equal(role.status, 'HYPOTHESIS_NOT_SCORED', role.role + ' is a hypothesis until it is scored');
  assert.equal(state.policy.read, 'ALLOW');
  assert.equal(state.policy.network, 'DENY');
  assert.equal(state.policy['write-file'], 'ASK');
});

test('the cloud stylesheet adds no animation of its own', () => {
  const css = read(desktop('design-cloud-ui.css')).toLowerCase();
  assert.equal(css.includes('@keyframes'), false, 'the cloud surface must not animate on its own');
  // THE ONE PERMITTED DECLARATION IS THE EXPLICIT NEUTRALISER:
  // animation:none stops the shell motion the cloud surface inherits. Any
  // other animation value is a motion the cloud surface invented for
  // itself, and the old exact-substring check did not even see a value
  // written with a space, so this form is the stricter one.
  const withoutNeutraliser = css.replace(/animation\s*:\s*none[^;}]*/g, '');
  assert.equal(withoutNeutraliser.includes('animation:'), false, 'the cloud surface must not animate on its own');
});

// THE SHELL MOTION THE CLOUD SURFACE MUST NOT INHERIT.
// The chat shell pulses its status dot forever. A readout that moves on
// its own is a decoration pretending to be an instrument, so the cloud
// surface neutralises that motion and adds none of its own.
test('the cloud surface inherits no motion of its own', async () => {
  const { readFileSync } = await import('node:fs');
  const { fileURLToPath } = await import('node:url');
  const css = readFileSync(fileURLToPath(new URL('../src/ui/desktop/design-cloud-ui.css', import.meta.url)), 'utf8');
  assert.equal(/@keyframes/i.test(css), false, 'the cloud stylesheet must not define keyframes');
  assert.equal(/animation\s*:/i.test(css.replace(/animation\s*:\s*none[^;}]*/gi, '')), false, 'the cloud stylesheet must not animate anything of its own');
  assert.equal(/ps-head\s+\.live\s+\.d[^}]*animation\s*:\s*none/i.test(css), true, 'the inherited status-dot animation must be neutralised on the cloud surface');
});

// THE CENTRE IS AN INSTRUMENT, NOT A CONVERSATION.
// Six cards in two columns, every card reachable at 1440x900 without a
// long scroll, and every list inside a card bounded so one card cannot
// flood the pane and hide the other five.
test('the centre column is a one-screen grid of cards', async () => {
  const { readFileSync } = await import('node:fs');
  const { fileURLToPath } = await import('node:url');
  const css = readFileSync(fileURLToPath(new URL('../src/ui/desktop/design-cloud-ui.css', import.meta.url)), 'utf8');
  assert.match(css, /\.app\s+\.inner\s*\{[^}]*display\s*:\s*grid/i, 'the centre must be a grid');
  assert.match(css, /grid-template-columns\s*:\s*repeat\(2/i, 'the centre must be two columns');
  assert.match(css, /\.cloud-list\s*\{[^}]*max-height/i, 'every card list must be bounded');
});
