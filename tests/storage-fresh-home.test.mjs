// REGRESSION (CI class C, run 51991103792): on a fresh home the storage probe
// payload can carry a non-array events field across the PowerShell/JSON
// boundary. projectStorage trusted "raw.events || []" and threw
// "globalEvents.filter is not a function", taking down 18 tests on the runner
// (build-sandbox, jobs, terminal-sandbox, terminal-panel). The projection must
// normalize every array-typed payload field on a fresh home instead of throwing.

import test from 'node:test';
import assert from 'node:assert/strict';
import { projectStorage } from '../src/workstation/v0/storage.mjs';

const NOW = Date.parse('2026-12-26T00:00:00Z');

function freshHomePayload() {
  return {
    schema: 'cipher-storage-health/1',
    ts: '2026-12-26T00:00:00Z',
    events: {}, // the fresh-runner shape that broke the projection
    disks: [{ index: 0, model: 'Samsung SSD 990 PRO', serial: 'S6Z1NJ0X', status: 'OK' }],
    volumes: [{ letter: 'E:' }],
    mapping: [{ letter: 'E:', disk_indices: [0] }],
  };
}

test('a non-array events field does not throw the projection on a fresh home', () => {
  const proj = projectStorage(freshHomePayload(), NOW);
  assert.ok(Array.isArray(proj.volumes) && proj.volumes.length === 1);
  assert.ok(Array.isArray(proj.disks) && proj.disks.length === 1);
});

test('every array-typed payload field is normalized: object, scalar, missing', () => {
  for (const events of [{}, null, 42, 'x', undefined]) {
    const proj = projectStorage({ ...freshHomePayload(), events }, NOW);
    assert.ok(Array.isArray(proj.disks) && Array.isArray(proj.volumes));
  }
  for (const field of ['reliability', 'disks', 'volumes', 'mapping']) {
    const proj = projectStorage({ ...freshHomePayload(), [field]: {} }, NOW);
    assert.ok(Array.isArray(proj.disks) && Array.isArray(proj.volumes));
  }
});

test('well-formed payloads project unchanged: a bad-block event still marks the disk DEGRADED', () => {
  const raw = {
    ...freshHomePayload(),
    events: [{ message: 'The device, \\Device\\Harddisk0, has a bad block.', event_id: 7, provider: 'disk' }],
  };
  const proj = projectStorage(raw, NOW);
  assert.equal(proj.disks[0].classification, 'DEGRADED');
});
