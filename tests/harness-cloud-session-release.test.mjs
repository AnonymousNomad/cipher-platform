// A REMOTE MISSION END MUST RELEASE THE COMPUTER-USE INDICATOR.
// MEASURED 2026-12-20T03:30:47Z (night attempt #3): the mission finished and
// the session file stayed active:true - the operator's screen kept the
// in-use indicator (banner + cursor) with nothing running. endComputerUse
// was only wired into the resident turn path, never the mission path.
process.env.CIPHER_COMPUTER_OVERLAY = 'off';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-session-release-'));
process.env.CIPHER_HOME = home;
const { createHarnessService } = await import(pathToFileURL('E:/pc-manager/src/harness/service.mjs').href);
const { createUseSession } = await import(pathToFileURL('E:/pc-manager/src/capabilities/computer-session.mjs').href);

function fakeBus() {
  const calls = [];
  return {
    calls,
    async invoke(name, args) { calls.push({ name, args, approved: false }); return { ok: true, result: { ok: true, op: name } }; },
    async invokeOperatorApproved(name, args) { calls.push({ name, args, approved: true }); return { ok: true, result: { ok: true, op: name } }; },
  };
}

test('a remote mission end releases an active computer-use session', async () => {
  const stateDir = path.join(home, 'state');
  const session = createUseSession({ dir: stateDir });
  session.begin({ capability: 'computer_use' });
  assert.equal(session.state().active, true, 'precondition: the indicator is active');
  const seam = createHarnessService({ bus: fakeBus() });
  const res = await seam.runMission({
    objective: 'look at the desktop',
    acceptance_criteria: ['the screen was observed'],
    model: { id: 'cloud:test', tier: 'cloud', execution: 'remote', qualification_scope: 'CLOUD_TIER_DISCOVERED' },
    tier: 'cloud',
    execution: 'remote',
    provider: {
      id: 'cloud:test', real_model: true, model_result: 'REAL_MODEL_RESULT',
      next: async ({ step }) => (step === 0 ? { tool: 'computer_desktop_state', args: {} } : { done: true, text: 'done' }),
    },
  });
  assert.equal(res.ok, true, 'the mission itself must succeed');
  const after = JSON.parse(fs.readFileSync(path.join(stateDir, 'computer-use-session.json'), 'utf8'));
  assert.equal(after.active, false, 'the indicator must release when the mission ends');
});
