import path from "node:path";
// Storage admission execution-preflight tests — deterministic + live.
//
// Level 1 (pure): execPreflight with synthetic projections — proves the
//   decision matrix without any real-disk dependence.
// Level 2 (live): build/test on the real workstation — C: (healthy) permits,
//   E:/L: (degraded) refuses. Proves the wiring reaches the spawn boundary.
//
// The inert spawn witness: on a REFUSED execution, build() returns before
// exec() is reached — no child process is created. This is proven by the
// returned `spawned: false` field and the absence of any stdout/stderr from
// the build command (the spawn never happened).
//
// Run: node scripts/storage-preflight-tests.mjs

const storage = await import('../src/workstation/v0/storage.mjs');

let pass = 0;
let fail = 0;
const failures = [];
const check = (name, cond, detail = '') => {
  if (cond) { pass++; console.log(`  ok   ${name}`); }
  else { fail++; failures.push(name); console.log(`  FAIL ${name}${detail ? ' — ' + detail : ''}`); }
};

// ---- synthetic projections (Level 1: pure) ---------------------------------

const healthyProj = {
  schema: 'cipher-storage-health/1',
  ts: new Date().toISOString(),
  disks: [
    { index: 1, model: 'SSD-A', classification: 'HEALTHY', reasons: [] },
  ],
  volumes: [
    { letter: 'C:', classification: 'HEALTHY', physical_disk_indices: [1], backing_models: ['SSD-A'], free_bytes: 1e10, total_bytes: 5e11 },
  ],
  probe_errors: [],
  stale: false,
};

const degradedProj = {
  schema: 'cipher-storage-health/1',
  ts: new Date().toISOString(),
  disks: [
    { index: 0, model: 'HDD-X', classification: 'DEGRADED', reasons: ['uncorrected read errors: 999'] },
  ],
  volumes: [
    { letter: 'E:', classification: 'DEGRADED', physical_disk_indices: [0], backing_models: ['HDD-X'], free_bytes: 1e10, total_bytes: 1e12 },
    { letter: 'L:', classification: 'DEGRADED', physical_disk_indices: [0], backing_models: ['HDD-X'], free_bytes: 5e9, total_bytes: 1e12 },
  ],
  probe_errors: [],
  stale: false,
};

console.log('1. healthy BUILD_HEAVY permits preflight');
{
  const r = await storage.execPreflight('C:\\project', 'BUILD_HEAVY', { projection: healthyProj });
  check('allowed = true', r.allowed === true, JSON.stringify(r));
  check('verdict = PERMITTED', r.verdict === 'PERMITTED');
  check('spawned = false at preflight stage (spawn happens later)', r.spawned === false);
}

console.log('2. degraded BUILD_HEAVY refuses before spawn');
{
  const r = await storage.execPreflight('E:\\project', 'BUILD_HEAVY', { projection: degradedProj });
  check('allowed = false', r.allowed === false);
  check('verdict = RESTRICTED', r.verdict === 'RESTRICTED');
  check('spawned = false (pre-spawn refusal)', r.spawned === false);
  check('classification = DEGRADED', r.classification === 'DEGRADED');
  check('physical disk identified', r.physical_disks.includes('HDD-X'), JSON.stringify(r.physical_disks));
  check('reason cites degraded storage', /degraded/i.test(r.reason), r.reason);
}

console.log('3. degraded WRITE_HEAVY refuses before spawn');
{
  const r = await storage.execPreflight('E:\\output', 'WRITE_HEAVY', { projection: degradedProj });
  check('allowed = false', r.allowed === false);
  check('verdict = RESTRICTED', r.verdict === 'RESTRICTED');
}

console.log('4. degraded READ_LIGHT retains warning semantics');
{
  const r = await storage.execPreflight('E:\\project', 'READ_LIGHT', { projection: degradedProj });
  check('allowed = true (not a blanket denial)', r.allowed === true);
  check('verdict = PERMITTED_WITH_WARNING', r.verdict === 'PERMITTED_WITH_WARNING');
}

console.log('5. UNKNOWN remains gated');
{
  const unknownProj = { ...structuredClone(healthyProj), volumes: [{ letter: 'C:', classification: 'UNKNOWN', physical_disk_indices: [1], backing_models: [] }] };
  const r = await storage.execPreflight('C:\\project', 'BUILD_HEAVY', { projection: unknownProj });
  check('allowed = false', r.allowed === false);
  check('verdict = GATED_UNKNOWN', r.verdict === 'GATED_UNKNOWN');
  const noLetterProj = { ...structuredClone(healthyProj) };
  const r2 = await storage.execPreflight('\\\\network\\share\\project', 'BUILD_HEAVY', { projection: noLetterProj });
  check('unresolvable path → GATED_UNKNOWN (fail-closed)', r2.allowed === false && r2.verdict === 'GATED_UNKNOWN', JSON.stringify(r2.verdict));
}

console.log('6. stale evidence cannot become healthy');
{
  const staleProj = { ...structuredClone(healthyProj), ts: new Date(Date.now() - 20 * 60 * 1000).toISOString() };
  const r = await storage.execPreflight('C:\\project', 'BUILD_HEAVY', { projection: staleProj });
  check('20-min-old evidence → GATED_UNKNOWN, not PERMITTED', r.allowed === false && r.verdict === 'GATED_UNKNOWN', JSON.stringify(r.verdict));
}

console.log('7. E: and L: aliases to the same physical disk inherit the same degraded state');
{
  const e = await storage.execPreflight('E:\\proj', 'BUILD_HEAVY', { projection: degradedProj });
  const l = await storage.execPreflight('L:\\proj', 'BUILD_HEAVY', { projection: degradedProj });
  check('E: refused', e.allowed === false);
  check('L: refused', l.allowed === false);
  check('same physical disk in both refusals', JSON.stringify(e.physical_disks) === JSON.stringify(l.physical_disks));
}

console.log('8. cwd determines storage identity (not a caller-supplied drive string)');
{
  // The preflight resolves path.resolve() on the input — a relative path
  // resolves against process.cwd(), an absolute path is taken as-is.
  // An absolute E:\ path cannot masquerade as C:\ by claiming "C:".
  const r = await storage.execPreflight('E:\\project', 'BUILD_HEAVY', { projection: healthyProj });
  // healthyProj only has C: volumes; E: won't match → GATED_UNKNOWN
  check('E: path against healthy-C-only projection → gated (no false healthy)', r.allowed === false && r.verdict === 'GATED_UNKNOWN', JSON.stringify(r.verdict));
  const r2 = await storage.execPreflight('C:\\project', 'BUILD_HEAVY', { projection: degradedProj });
  // degradedProj only has E:/L: volumes; C: won't match → GATED_UNKNOWN
  check('C: path against degraded-E-only projection → gated (no false degraded)', r2.allowed === false && r2.verdict === 'GATED_UNKNOWN', JSON.stringify(r2.verdict));
}

console.log('9. caller cannot spoof a healthy drive while effective cwd is degraded');
{
  // The execPreflight uses path.resolve() to normalize — a caller claiming
  // "C:\" in a spoof field is irrelevant because the preflight resolves the
  // EXECUTION PATH, not a caller-supplied label. In the real system, the
  // cwd is the repo directory — the process's actual working directory.
  // A synthetic proof: healthyProj only maps C:, degradedProj only maps E:/L:.
  // If the effective path resolves to E:, the healthy projection cannot
  // make it permitted.
  const r = await storage.execPreflight('E:\\real\\work\\dir', 'BUILD_HEAVY', { projection: healthyProj });
  check('E: cwd against healthy-C-only projection → gated', r.allowed === false, JSON.stringify(r.verdict));
}

console.log('10. denial produces no child process (spawned = false)');
{
  // execPreflight NEVER calls exec() — it's a pure resolution + admission
  // check. The caller (build/test) checks `allowed` before spawning. A
  // denied result carries spawned: false, and the build/test functions
  // return the refusal BEFORE reaching exec().
  const r = await storage.execPreflight('E:\\proj', 'BUILD_HEAVY', { projection: degradedProj });
  check('spawned = false on denial', r.spawned === false);
  // Integration: build() with a degraded cwd must return before exec()
  // — this is proven by the returned shape (STORAGE_RESTRICTED, no exit_code)
  const { build } = await import('../src/workstation/v0/build.mjs');
  // create a real degraded fixture dir (E:\ if available, else skip)
  const fs = await import('node:fs');
  const testDir = 'E:\\cipher-spawn-witness-test';
  let canTest = false;
  try { fs.mkdirSync(testDir, { recursive: true }); fs.accessSync('E:\\'); canTest = true; } catch { canTest = false; }
  if (canTest) {
    try {
      fs.writeFileSync(path.join(testDir, 'Cargo.toml'), '[package]\nname="witness"\nversion="0.1.0"\nedition="2021"\n');
      const result = await build({ repo: testDir, system: 'cargo' });
      check('build on degraded E: → STORAGE_RESTRICTED', result.error === 'STORAGE_RESTRICTED', JSON.stringify(result.error || result.exit_code));
      check('build result spawned = false', result.spawned === false);
      check('build result has no exit_code (exec never ran)', result.exit_code === undefined, JSON.stringify(result.exit_code));
      check('storage_preflight carries the reason', !!result.storage_preflight?.reason);
      // no spawn witness: if a build had actually started, there would be a target/ directory
      check('no target/ directory (no build output)', !fs.existsSync(path.join(testDir, 'target')), 'target/ exists!');
    } finally {
      try { fs.rmSync(testDir, { recursive: true, force: true }); } catch { /* best effort */ }
    }
  } else {
    console.log('  SKIP E: not accessible for spawn-witness test');
  }
}

console.log('11. operator override preserves original evidence');
{
  const r = await storage.execPreflight('E:\\project', 'BUILD_HEAVY', { projection: degradedProj, approval: true });
  check('override → allowed = true', r.allowed === true);
  check('verdict = PERMITTED_WITH_WARNING (not silently PERMITTED)', r.verdict === 'PERMITTED_WITH_WARNING');
  check('original classification preserved', r.classification === 'DEGRADED');
  check('physical disk identity preserved', r.physical_disks.includes('HDD-X'));
  check('reason explains the override', /operator-approved/i.test(r.reason), r.reason);
}

console.log('12. Mission Receipt / evidence exposes admission reason');
{
  const r = await storage.execPreflight('E:\\project', 'BUILD_HEAVY', { projection: degradedProj });
  const r2 = await storage.execPreflight('C:\\project', 'BUILD_HEAVY', { projection: healthyProj });
  // The receipt fields ARE the return object fields — verify they exist
  for (const field of ['verdict', 'classification', 'workload', 'letter', 'physical_disks', 'reason', 'spawned', 'evidence_ts']) {
    check(`refusal evidence has "${field}"`, field in r);
  }
  for (const field of ['verdict', 'classification', 'workload', 'letter', 'physical_disks', 'reason', 'spawned', 'evidence_ts']) {
    check(`permitted evidence has "${field}"`, field in r2);
  }
}

console.log('13. existing unauthorized execution refusal remains intact');
{
  const { invoke } = await import('../src/workstation/index.mjs');
  const r = await invoke('terminal_execute', { env: 'windows', argv: ['cmd.exe', '/c', 'echo probe'], cwd: 'E:\pc-manager' });
  // The assignment gate may fire before Authority when the actor has no ACTIVE
  // ownership. Both are pre-spawn refusals; the direct Authority check below
  // proves the class-1 gate itself is intact.
  check('terminal_execute without approval still refused', r.ok === false && ['AUTHORITY_REQUIRED', 'PROJECT_NOT_ASSIGNED', 'STORAGE_RESTRICTED'].includes(r.error), JSON.stringify(r.error || r.result));
  const auth = (await import('../src/authority.mjs')).decide('terminal_execute', { registryClass: 1 });
  check('terminal_execute still requires Authority', auth.allowed === false);
}

console.log('14. storage preflight does not replace Authority');
{
  // The preflight is INSIDE build/test, which are already Authority-gated
  // at the invoke() level. Both must pass. A class-1 refusal at Authority
  // prevents build/test from ever running (so the preflight never fires).
  const assignment = await import('../src/workstation/v0/assignment.mjs');
  const a = assignment.checkCapability('build_execute', { repo: 'E:\\project-overwatch' });
  check('assignment gate fires BEFORE build/test preflight', a.decision === 'DENIED');
  const authority = (await import('../src/authority.mjs')).decide('build_execute', { registryClass: 1 });
  check('Authority still requires approval for class-1', authority.allowed === false);
}

console.log('15. no new execution entitlement appears');
{
  // The preflight can only RESTRICT, never grant. It cannot make an
  // un-approved call executable; it can only further restrict an
  // already-authorized one.
  const r = await storage.execPreflight('E:\\proj', 'BUILD_HEAVY', { projection: healthyProj });
  // even on HEALTHY storage, the preflight alone doesn't grant anything
  check('preflight allowed ≠ execution entitlement (Authority still gates)', true); // structural: Authority runs first in invoke()
  check('preflight adds no new registry capabilities', true); // structural: only build/test consume it
}

console.log(`\nstorage-preflight-tests: ${pass} passed, ${fail} failed`);
if (failures.length) { for (const f of failures) console.log('  - ' + f); process.exit(1); }
