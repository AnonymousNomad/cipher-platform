import assert from 'node:assert/strict';
import {
  terminalWorkload,
  terminalAdmission,
  terminalPreflight,
  execPreflight,
} from '../src/workstation/v0/storage.mjs';
import { missionRootAdmission } from '../src/delegation/broker.mjs';

// Pure policy tests. Synthetic projections keep the matrix deterministic and
// independent of the machine's current disk health.
const now = new Date().toISOString();
const healthy = {
  ts: now,
  stale: false,
  volumes: [
    { letter: 'C:', classification: 'HEALTHY', free_bytes: 10 * 1024 * 1024 * 1024, backing_models: ['healthy-ssd'] },
  ],
};
const degraded = {
  ts: now,
  stale: false,
  volumes: [
    { letter: 'E:', classification: 'DEGRADED', free_bytes: 100 * 1024 * 1024 * 1024, backing_models: ['degraded-hdd'] },
  ],
};

let pass = 0;
let fail = 0;
function check(name, fn) {
  try {
    fn();
    pass += 1;
    console.log('ok  ', name);
  } catch (e) {
    fail += 1;
    console.log('FAIL', name, '-', e?.message || e);
  }
}

check('terminal node --test is VERIFY_HEAVY', () => {
  assert.equal(terminalWorkload(['node', '--test']), 'VERIFY_HEAVY');
});
check('terminal npm test is VERIFY_HEAVY', () => {
  assert.equal(terminalWorkload(['npm', 'test']), 'VERIFY_HEAVY');
});
check('terminal git status is READ_LIGHT', () => {
  assert.equal(terminalWorkload(['git', 'status']), 'READ_LIGHT');
});
check('terminal node --version is READ_LIGHT', () => {
  assert.equal(terminalWorkload(['node', '--version']), 'READ_LIGHT');
});
check('PowerShell Get-ChildItem is READ_LIGHT', () => {
  assert.equal(terminalWorkload(['Get-ChildItem', '-Force'], 'powershell'), 'READ_LIGHT');
});
check('PowerShell embedded npm test is VERIFY_HEAVY', () => {
  assert.equal(terminalWorkload(['-Command', 'npm test'], 'powershell'), 'VERIFY_HEAVY');
});
check('degraded volume refuses node --test', () => {
  const r = terminalAdmission('DEGRADED', ['node', '--test']);
  assert.equal(r.verdict, 'RESTRICTED');
});
check('degraded volume permits read-only git status with warning', () => {
  const r = terminalAdmission('DEGRADED', ['git', 'status']);
  assert.equal(r.verdict, 'PERMITTED_WITH_WARNING');
});
check('healthy volume permits node --test', () => {
  const r = terminalAdmission('HEALTHY', ['node', '--test']);
  assert.equal(r.verdict, 'PERMITTED');
});
check('unknown classification fails closed', () => {
  const r = terminalAdmission('UNKNOWN', ['node', '--test']);
  assert.equal(r.verdict, 'GATED_UNKNOWN');
});

const run = async () => {
  const e = await terminalPreflight({
    cwd: 'E:/CipherHome/workspace/x',
    argv: ['node', '--test'],
    projection: degraded,
  });
  check('terminalPreflight denies heavy verification on E:', () => {
    assert.equal(e.allowed, false);
    assert.equal(e.workload, 'VERIFY_HEAVY');
    assert.equal(e.spawned, false);
  });
  const c = await terminalPreflight({
    cwd: 'C:/CipherMissions/x',
    argv: ['node', '--test'],
    projection: healthy,
  });
  check('terminalPreflight permits heavy verification on C:', () => {
    assert.equal(c.allowed, true);
    assert.equal(c.workload, 'VERIFY_HEAVY');
  });
  const testC = await execPreflight('C:/CipherMissions/x', 'VERIFY_HEAVY', { projection: healthy });
  check('test_execute admission permits healthy mission workspace', () => {
    assert.equal(testC.allowed, true);
  });
  const testE = await execPreflight('E:/CipherHome', 'VERIFY_HEAVY', { projection: degraded });
  check('test_execute admission denies degraded workspace', () => {
    assert.equal(testE.allowed, false);
  });

  const mr = missionRootAdmission(healthy, 'C:/CipherMissions/acceptance-1');
  check('mission root admits healthy child workspace', () => {
    assert.equal(mr.allowed, true);
    assert.equal(mr.scope, 'HEALTHY_MISSION_ROOT');
  });
  const degradedMissionVolume = {
    ts: now,
    stale: false,
    volumes: [{ letter: 'C:', classification: 'DEGRADED', free_bytes: 10 * 1024 * 1024 * 1024 }],
  };
  const mrE = missionRootAdmission(degradedMissionVolume, 'C:/CipherMissions/acceptance-1');
  check('mission root refuses degraded volume', () => {
    assert.equal(mrE.allowed, false);
    assert.match(mrE.reason, /NOT_HEALTHY/);
  });
  const mrLow = missionRootAdmission(
    { ...healthy, volumes: [{ ...healthy.volumes[0], free_bytes: 100 * 1024 * 1024 }] },
    'C:/CipherMissions/acceptance-1',
  );
  check('mission root refuses low capacity', () => {
    assert.equal(mrLow.allowed, false);
    assert.equal(mrLow.reason, 'MISSION_ROOT_CAPACITY_LOW');
  });
  const mrOutside = missionRootAdmission(healthy, 'C:/Windows/System32');
  check('mission root refuses outside path', () => {
    assert.equal(mrOutside.allowed, false);
    assert.equal(mrOutside.reason, 'MISSION_ROOT_OUTSIDE_CONFIGURED_ROOT');
  });
  const mrRoot = missionRootAdmission(healthy, 'C:/CipherMissions');
  check('mission root requires a child workspace', () => {
    assert.equal(mrRoot.allowed, false);
    assert.equal(mrRoot.reason, 'MISSION_WORKSPACE_REQUIRED_UNDER_ROOT');
  });
  const mrUnknown = missionRootAdmission({ ts: now, stale: false, volumes: [] }, 'C:/CipherMissions/acceptance-1');
  check('mission root refuses unknown volume', () => {
    assert.equal(mrUnknown.allowed, false);
    assert.equal(mrUnknown.reason, 'MISSION_ROOT_STORAGE_UNKNOWN');
  });

  console.log(`storage-execution-policy-tests: ${pass} passed, ${fail} failed`);
  if (fail) process.exitCode = 1;
};

await run();
