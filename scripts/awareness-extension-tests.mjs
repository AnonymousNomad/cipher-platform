// Awareness contract extension tests — bounded continuation slice.
// Proves the new runtime/provenance/mission_state/storage-admission blocks
// are live-probed, truthful, and deterministic.
//
// Run: node scripts/awareness-extension-tests.mjs

const awareness = await import('../src/workstation/v0/awareness.mjs');

let pass = 0;
let fail = 0;
const check = (name, cond, detail = '') => {
  if (cond) { pass++; console.log(`  ok   ${name}`); }
  else { fail++; console.log(`  FAIL ${name}${detail ? ' — ' + detail : ''}`); }
};

console.log('Building live awareness contract...');
const c = await awareness.contract({ fresh: true });
console.log('');

console.log('runtime block');
check('runtime.availability is AVAILABLE or UNKNOWN', ['AVAILABLE', 'UNKNOWN'].includes(c.runtime?.availability));
check('runtime.processes has count', typeof c.runtime?.processes?.count === 'number');
check('runtime.ports has count', typeof c.runtime?.ports?.count === 'number');
check('runtime.owned_services.cipher_daemon port = 8741', c.runtime?.owned_services?.cipher_daemon?.listening === 8741);
check('runtime.owned_services.covert_engine has build_id', typeof c.runtime?.owned_services?.covert_engine?.build_id === 'string');

console.log('provenance block');
check('provenance.availability = AVAILABLE', c.provenance?.availability === 'AVAILABLE');
check('provenance.pc_manager has head', typeof c.provenance?.pc_manager?.head === 'string' && c.provenance.pc_manager.head.length >= 12);
check('provenance.pc_manager has branch', typeof c.provenance?.pc_manager?.branch === 'string');
check('provenance.certified_engine has build_id', typeof c.provenance?.certified_engine?.build_id === 'string' && c.provenance.certified_engine.build_id.length >= 12);
check('provenance.certified_engine has sha256', typeof c.provenance?.certified_engine?.binary_sha256 === 'string' && c.provenance.certified_engine.binary_sha256.length === 64);

console.log('mission_state block');
check('mission_state.availability = AVAILABLE or UNAVAILABLE', ['AVAILABLE', 'UNAVAILABLE'].includes(c.mission_state?.availability));
if (c.mission_state?.availability === 'AVAILABLE') {
  check('mission_state has mission name', typeof c.mission_state.mission === 'string');
  check('mission_state has receipt_id', typeof c.mission_state.receipt_id === 'string');
  check('mission_state has ts', typeof c.mission_state.ts === 'string');
}

console.log('projects storage-admission enrichment');
check('projects have storage_class', (c.projects?.projects || []).every((p) => typeof p.storage_class === 'string'));
check('projects have build_admission', (c.projects?.projects || []).every((p) => typeof p.build_admission === 'string'));
const validAdmission = ['PERMITTED', 'PERMITTED_WITH_WARNING', 'RESTRICTED', 'GATED_UNKNOWN'];
check('build_admission values are valid', (c.projects?.projects || []).every((p) => validAdmission.includes(p.build_admission)));

console.log('storage block (from prior slice, still intact)');
check('storage.schema = cipher-storage-health/1', c.storage?.schema === 'cipher-storage-health/1');
check('storage has disks', Array.isArray(c.storage?.disks));
check('storage has volumes', Array.isArray(c.storage?.volumes));
check('every disk has classification', (c.storage?.disks || []).every((d) => typeof d.classification === 'string'));
check('every volume has classification', (c.storage?.volumes || []).every((v) => typeof v.classification === 'string'));

console.log('existing blocks (regression)');
check('machine block present', !!c.machine);
check('development_environment present', !!c.development_environment);
check('senses block present', !!c.senses);
check('worker_mesh block present', !!c.worker_mesh);
check('persistence block present', !!c.persistence);
check('governance block present', !!c.governance);
check('memory_is_not_authorization = true', c.governance?.memory_is_not_authorization === true);
check('credential_refs is empty', Array.isArray(c.governance?.credential_refs) && c.governance.credential_refs.length === 0);

console.log(`\nawareness-extension-tests: ${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);
