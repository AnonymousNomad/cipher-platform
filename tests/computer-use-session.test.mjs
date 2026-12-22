// THE IN-USE INDICATOR MUST LAST THE WHOLE ACTION SEQUENCE.
//
// The overlay used to show for 2.6 s after each signal, so a task with an
// approval in the middle of it showed nothing while the operator was waiting.
// The indicator is now SESSION based: it is ON from the first computer action
// until the sequence ends.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createUseSession } from '../src/capabilities/computer-session.mjs';

function scratch() { return fs.mkdtempSync(path.join(os.tmpdir(), 'cira-cu-')); }

test('a session starts inactive and turns active on the first action', () => {
  const dir = scratch();
  const s = createUseSession({ dir });
  assert.equal(s.state().active, false);
  s.begin({ capability: 'computer_click' });
  assert.equal(s.state().active, true);
  assert.equal(s.state().capability, 'computer_click');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('the session stays active across actions and ends only when told', () => {
  const dir = scratch();
  const s = createUseSession({ dir });
  s.begin({ capability: 'computer_app_launch' });
  s.touch({ capability: 'computer_type' });
  assert.equal(s.state().active, true);
  assert.equal(s.state().capability, 'computer_type');
  s.end();
  assert.equal(s.state().active, false);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('the session state survives a new instance, so the indicator outlives a host restart', () => {
  const dir = scratch();
  createUseSession({ dir }).begin({ capability: 'computer_click' });
  const again = createUseSession({ dir }).state();
  assert.equal(again.active, true);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('ending a session that never started is not an error', () => {
  const dir = scratch();
  const s = createUseSession({ dir });
  s.end();
  assert.equal(s.state().active, false);
  fs.rmSync(dir, { recursive: true, force: true });
});
