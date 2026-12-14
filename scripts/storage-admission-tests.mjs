// Storage-awareness focused tests — deterministic, synthetic fixtures only.
// No real disk is probed; the classifier and admission matrix are pure.
//
// Run: node scripts/storage-admission-tests.mjs

const { classifyEvent, projectStorage, storageAdmission, admissionForLetter, WORKLOAD_CLASSES } =
  await import('../src/workstation/v0/storage.mjs');

let pass = 0;
let fail = 0;
const failures = [];
const check = (name, cond, detail = '') => {
  if (cond) { pass++; console.log(`  ok   ${name}`); }
  else { fail++; failures.push(name); console.log(`  FAIL ${name}${detail ? ' — ' + detail : ''}`); }
};

// ---- synthetic payloads -----------------------------------------------------
const NOW = Date.parse('2026-10-26T12:00:00.000Z');
const healthyDisk = { index: 1, model: 'KINGSTON SSD', serial: 'KX1', status: 'OK', media_type: 'SSD', device_id: '\\\\.\\PHYSICALDRIVE1' };
const degradedDisk = { index: 0, model: 'Seagate ST1000', serial: 'SG0', status: 'OK', media_type: 'HDD', device_id: '\\\\.\\PHYSICALDRIVE0' };
const relHealthy = { device_id: '1', health_status: 'Healthy', read_errors_uncorrected: 0, write_errors_uncorrected: 0, reliability_probe_ok: true };
const relDegraded = { device_id: '0', health_status: 'Warning', read_errors_uncorrected: 5426, write_errors_uncorrected: 0, reliability_probe_ok: true };

const rawBase = {
  ts: '2026-10-26T12:00:00.000Z',
  disks: [degradedDisk, healthyDisk],
  volumes: [
    { letter: 'E:', fs: 'NTFS', total_bytes: 1e12, free_bytes: 1e11, volume_health: 'Healthy', operational_status: '' },
    { letter: 'L:', fs: 'NTFS', total_bytes: 1e12, free_bytes: 5e10, volume_health: 'Healthy', operational_status: '' },
    { letter: 'C:', fs: 'NTFS', total_bytes: 2.5e11, free_bytes: 5e10, volume_health: 'Healthy', operational_status: '' },
  ],
  mapping: [
    { letter: 'E:', disk_indices: [0] },
    { letter: 'L:', disk_indices: [0] },
    { letter: 'C:', disk_indices: [1] },
  ],
  reliability: [relDegraded, relHealthy],
  events: [],
  probe_errors: [],
};

console.log('1. classification: healthy disk');
{
  const proj = projectStorage(structuredClone(rawBase), NOW);
  const d1 = proj.disks.find((d) => d.index === 1);
  check('Kingston SSD classified HEALTHY', d1.classification === 'HEALTHY', d1.classification);
}

console.log('2. classification: degraded disk (SMART uncorrected errors)');
{
  const proj = projectStorage(structuredClone(rawBase), NOW);
  const d0 = proj.disks.find((d) => d.index === 0);
  check('Seagate classified DEGRADED', d0.classification === 'DEGRADED');
  check('reason cites uncorrected read errors', d0.reasons.some((r) => /uncorrected read errors/.test(r)), JSON.stringify(d0.reasons));
}

console.log('3. volume → physical mapping (multiple volumes, one disk)');
{
  const proj = projectStorage(structuredClone(rawBase), NOW);
  const e = proj.volumes.find((v) => v.letter === 'E:');
  const l = proj.volumes.find((v) => v.letter === 'L:');
  const c = proj.volumes.find((v) => v.letter === 'C:');
  check('E: maps to disk 0', JSON.stringify(e.physical_disk_indices) === '[0]');
  check('L: maps to the SAME disk 0', JSON.stringify(l.physical_disk_indices) === '[0]' && l.backing_models[0] === e.backing_models[0]);
  check('E: inherits DEGRADED from physical disk', e.classification === 'DEGRADED');
  check('L: inherits DEGRADED from physical disk', l.classification === 'DEGRADED');
  check('C: stays HEALTHY on its own disk', c.classification === 'HEALTHY');
}

console.log('4. event evidence: bad-block message downgrades a healthy disk');
{
  const raw = structuredClone(rawBase);
  raw.events = [{ ts: '2026-10-26T10:00:00Z', provider: 'disk', level: 'Error', event_id: 7, message: 'The device, \\Device\\Harddisk0\\DR0, has a bad block.' }];
  const proj = projectStorage(raw, NOW);
  const d0 = proj.disks.find((d) => d.index === 0);
  check('bad-block event forces DEGRADED', d0.classification === 'DEGRADED');
  check('reason quotes the event', d0.reasons.some((r) => /bad block/i.test(r)), JSON.stringify(d0.reasons));
  // classification via classifyEvent directly
  check('classifyEvent: bad block → DEGRADED', classifyEvent('has a bad block') === 'DEGRADED');
  check('classifyEvent: benign msg → null', classifyEvent('volume mounted successfully') === null);
}

console.log('5. missing SMART/reliability → UNKNOWN, never HEALTHY');
{
  const raw = structuredClone(rawBase);
  raw.reliability = [relHealthy]; // degraded disk has NO reliability row
  const proj = projectStorage(raw, NOW);
  const d0 = proj.disks.find((d) => d.index === 0);
  check('degraded-classified disk without SMART still not HEALTHY', d0.classification !== 'HEALTHY', d0.classification);
  const raw2 = structuredClone(rawBase);
  raw2.disks = [{ ...healthyDisk, status: 'OK' }];
  raw2.reliability = []; // healthy disk loses SMART too
  raw2.mapping = [{ letter: 'C:', disk_indices: [1] }];
  raw2.volumes = [rawBase.volumes[2]];
  const proj2 = projectStorage(raw2, NOW);
  const d1 = proj2.disks.find((d) => d.index === 1);
  check('healthy disk without SMART → UNKNOWN', d1.classification === 'UNKNOWN', d1.classification);
}

console.log('6. stale evidence is visibly stale');
{
  const staleTs = new Date(NOW - 20 * 60 * 1000).toISOString(); // 20 min old
  const r = admissionForLetter(
    { volumes: [{ letter: 'E:', classification: 'HEALTHY' }], ts: staleTs },
    'E:', 'WRITE_HEAVY', { nowMs: NOW },
  );
  check('20-min-old HEALTHY evidence → GATED_UNKNOWN (stale)', r.verdict === 'GATED_UNKNOWN' && r.stale === true, JSON.stringify(r));
  const freshTs = new Date(NOW - 60 * 1000).toISOString();
  const r2 = admissionForLetter(
    { volumes: [{ letter: 'E:', classification: 'HEALTHY' }], ts: freshTs },
    'E:', 'WRITE_HEAVY', { nowMs: NOW },
  );
  check('1-min-old HEALTHY evidence → PERMITTED', r2.verdict === 'PERMITTED' && r2.stale === false, JSON.stringify(r2));
  // negative age (clock skew: evidence timestamp in the future) is also stale
  const futureTs = new Date(NOW + 10 * 60 * 1000).toISOString();
  const r3 = admissionForLetter(
    { volumes: [{ letter: 'E:', classification: 'HEALTHY' }], ts: futureTs },
    'E:', 'WRITE_HEAVY', { nowMs: NOW },
  );
  check('future-dated evidence → GATED_UNKNOWN (clock skew)', r3.verdict === 'GATED_UNKNOWN' && r3.stale === true);
}

console.log('7. admission matrix: healthy vs degraded vs unknown');
{
  const matrix = [];
  for (const cls of ['HEALTHY', 'DEGRADED', 'UNKNOWN']) {
    for (const wc of WORKLOAD_CLASSES) {
      matrix.push([cls, wc, storageAdmission(cls, wc).verdict]);
    }
  }
  const get = (cls, wc) => matrix.find((m) => m[0] === cls && m[1] === wc)[2];
  check('HEALTHY + anything → PERMITTED', WORKLOAD_CLASSES.every((wc) => get('HEALTHY', wc) === 'PERMITTED'));
  check('DEGRADED + WRITE_HEAVY → RESTRICTED', get('DEGRADED', 'WRITE_HEAVY') === 'RESTRICTED');
  check('DEGRADED + VERIFY_HEAVY → RESTRICTED', get('DEGRADED', 'VERIFY_HEAVY') === 'RESTRICTED');
  check('DEGRADED + BUILD_HEAVY → RESTRICTED', get('DEGRADED', 'BUILD_HEAVY') === 'RESTRICTED');
  check('DEGRADED + READ_LIGHT → PERMITTED_WITH_WARNING', get('DEGRADED', 'READ_LIGHT') === 'PERMITTED_WITH_WARNING');
  check('DEGRADED + WRITE_LIGHT → PERMITTED_WITH_WARNING', get('DEGRADED', 'WRITE_LIGHT') === 'PERMITTED_WITH_WARNING');
  check('UNKNOWN + anything → GATED_UNKNOWN', WORKLOAD_CLASSES.every((wc) => get('UNKNOWN', wc) === 'GATED_UNKNOWN'));
  check('read-light is NOT a blanket denial on degraded storage',
    get('DEGRADED', 'READ_LIGHT') !== 'RESTRICTED' && get('DEGRADED', 'READ_LIGHT') !== 'GATED_UNKNOWN');
  check('operator approval overrides degraded heavy-write restriction',
    storageAdmission('DEGRADED', 'WRITE_HEAVY', { approval: true }).verdict === 'PERMITTED_WITH_WARNING');
}

console.log('8. projection errors surface, never synthetic healthy');
{
  const proj = projectStorage({ ts: 'x', disks: [], volumes: [], mapping: [], reliability: [], events: [], probe_errors: ['events: boom'] }, NOW);
  check('probe_errors preserved', proj.probe_errors.includes('events: boom'));
  const r = admissionForLetter({ ...proj, ts: new Date().toISOString() }, 'Z:', 'WRITE_HEAVY');
  check('unprojected drive → GATED_UNKNOWN', r.verdict === 'GATED_UNKNOWN');
}

console.log(`\nstorage-admission-tests: ${pass} passed, ${fail} failed`);
if (failures.length) { for (const f of failures) console.log('  - ' + f); process.exit(1); }
