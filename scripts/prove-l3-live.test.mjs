import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { createLongitudinalStore } from '../src/harness/longitudinal.mjs';
import { sha256Json } from '../src/harness/evidence.mjs';

test('live proof verifies one real-mission observation and its mission receipt hash', async (t) => {
  const { verifyLiveObservation, missionResponseFromReceipt } = await import('../scripts/prove-l3-live.mjs');
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-l3-probe-contract-'));
  t.after(() => fs.rmSync(scratch, { recursive: true, force: true }));
  const file = path.join(scratch, 'state', 'longitudinal', 'observations.jsonl');
  const store = createLongitudinalStore({ file, identity: { state: 'NOT_MEASURED', reason: 'DOSSIER_BINARY_NOT_CONFIGURED' } });
  const run = {
    schema: 'cipher-harness-evidence/1',
    run_id: 'run-l3-contract',
    mission_id: 'mission-l3-contract',
    model_id: 'cipher',
    requested_model_id: 'cipher',
    role: 'local_candidate',
    provider: 'local:covert-engine',
    execution: 'local',
    model_result: 'REAL_MODEL_RESULT',
    code_sha256: 'a'.repeat(64),
    started_at: '2026-12-16T00:00:00.000Z',
    finished_at: '2026-12-16T00:00:01.000Z',
    ok: true,
    calls: [{ seq: 1, tool_id: 'mission_manifest', capability_class: 'read', execution: 'local', args: {}, ok: true, policy_decision: 'ALLOW' }],
    summary: { calls: 1, ok: 1, failed: 0 },
  };
  const mission = { state: 'COMPLETE', error: null };
  const appended = await store.append({ run, mission, model: 'cipher', requestedModel: 'cipher', provider: 'local:covert-engine' });
  store.close();
  assert.equal(appended.ok, true);
  const observations = fs.readFileSync(file, 'utf8').trim().split(/\r?\n/).map((line) => JSON.parse(line));
  const missionResponse = {
    ok: true,
    run,
    mission,
    honesty: {
      provider: 'local:covert-engine',
      model_result: 'REAL_MODEL_RESULT',
      requested_model: 'cipher',
      executing_identity: 'cipher',
    },
    longitudinal: appended,
  };
  const receipt = {
    kind: 'mission', id: run.run_id, status: 'COMPLETE', error: null,
    provider: run.provider, requested_model: run.requested_model_id, model: run.model_id,
    model_result: run.model_result, evidence: run, evidence_sha256: sha256Json(run),
    provider_identity: { artifact_sha256: 'f9dbbe3bdf396f65aec4e801516a1b868a510d96225417a8aa06763e3c5b97dc' },
  };
  const result = verifyLiveObservation({ missionResponse, observations, receipt });
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.equal(result.observation_id, appended.observation.observation_id);
  assert.equal(result.run_evidence_sha256, receipt.evidence_sha256);
  assert.equal(result.chain_verified, true);
  assert.equal(result.identity.state, 'NOT_MEASURED');
  assert.equal(result.identity.reason, 'DOSSIER_BINARY_NOT_CONFIGURED');
  const reconstructed = missionResponseFromReceipt({ receipt, observations });
  const reverified = verifyLiveObservation({ missionResponse: reconstructed, observations, receipt });
  assert.equal(reverified.ok, true, JSON.stringify(reverified));
});

test('live proof sends the route acceptance_criteria field, not the rejected acceptance alias', async () => {
  const { missionRequestBody } = await import('../scripts/prove-l3-live.mjs');
  const body = missionRequestBody();
  assert.deepEqual(body, {
    model: 'cipher',
    objective: 'State the mission manifest',
    acceptance_criteria: ['the manifest names the objective'],
  });
  assert.equal(Object.hasOwn(body, 'acceptance'), false);
});
