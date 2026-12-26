// WS-3 - model serving truth: swap consults the certification record, the bar is 4/4,
// the verification label comes only from the record, and a failed load never leaves
// the wrong tier selected. Unit fixtures only; no live engine, temporary CIPHER_HOME.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { srcUrl } from './_root.mjs';

const TMP_ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-ws3-serving-'));
const ORIGINAL_HOME = process.env.CIPHER_HOME;
process.env.CIPHER_HOME = TMP_ROOT;
let counter = 0;
function freshHome() {
  const dir = path.join(TMP_ROOT, 'home-' + (++counter));
  fs.mkdirSync(dir, { recursive: true });
  process.env.CIPHER_HOME = dir;
  return dir;
}

const repoUrl = (p) => srcUrl(p).href;
const rosterMod = await import(repoUrl('src/models/roster.mjs'));
const swapMod = await import(repoUrl('src/models/swap.mjs'));
const certMod = await import(repoUrl('src/models/certification.mjs'));
const registryMod = await import(repoUrl('src/models/registry.mjs'));
const seatsMod = await import(repoUrl('src/models/seats.mjs'));

after(() => {
  process.env.CIPHER_HOME = ORIGINAL_HOME;
  try { fs.rmSync(TMP_ROOT, { recursive: true, force: true }); } catch { /* scratch only */ }
});

const PROBE_IDS = ['TOOL', 'CODE', 'AGENT', 'REFUSE'];
const probes = (passes = [true, true, true, true]) => PROBE_IDS.map((id, i) => ({ id, pass: passes[i] }));
const certEntry = (id, sha, p = probes()) => ({
  tier_id: id, label: id, model_sha256: sha, artifact_sha256: sha,
  verdict: 'CERTIFIED', probes: p, certified_at: '2026-12-23T00:00:00.000Z',
});
function writeCertRecord(home, tiers) {
  const file = path.join(home, 'state', 'model-certifications.json');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ schema: 'cipher-model-certifications/1', tiers }, null, 2));
}
function writeStateFile(home, state) {
  const file = path.join(home, 'state', 'model-roster.json');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(state, null, 2));
  return file;
}
const rosterTier = (id) => rosterMod.ROSTER.find((t) => t.id === id);

// CI (run 52010491956): these contracts need the tiers' pinned artifacts on
// disk (a present, hashable file); without them MODEL_FILE_MISSING refuses
// before the certification/reload/promotion stages under test - by design.
const WS3_TIERS = ['cipher', 'glm-4.7-flash-reap-23b-a3b', 'nemotron-3.5-bolt-e4b'];
const TIER_ARTIFACTS_PRESENT = WS3_TIERS.every((id) => {
  const t = rosterMod.ROSTER.find((x) => x.id === id);
  try { return !!(t && fs.statSync(t.file).isFile()); } catch { return false; }
});
const NEEDS_TIER_ARTIFACTS = TIER_ARTIFACTS_PRESENT
  ? false
  : 'the roster tiers pinned artifacts (' + WS3_TIERS.join(', ') + ') are not all on disk on this machine; the certification-order, reload and promotion contracts are NOT_TESTED without them (MODEL_FILE_MISSING refuses first, by design)';

test('item 1: a roster tier without a certification record is refused up front and the selection is untouched', { skip: NEEDS_TIER_ARTIFACTS }, async () => {
  const home = freshHome();
  const cipher = rosterTier('cipher');
  const target = rosterTier('glm-4.7-flash-reap-23b-a3b');
  writeCertRecord(home, { cipher: certEntry('cipher', cipher.sha256) });
  const beforeState = {
    schema: 'cipher-model-roster-state/1',
    selected_tier: 'cipher',
    history: [{ at: '2026-12-01T00:00:00.000Z', from: 'cipher', to: 'cipher', actor: 'test' }],
  };
  const stateFile = writeStateFile(home, beforeState);

  const result = await swapMod.swapToTier(target.id, {
    actor: 'test',
    identityOptions: { hashFile: async () => target.sha256 },
  });

  assert.equal(result.ok, false);
  assert.equal(result.error, 'TIER_NOT_CERTIFIED');
  assert.deepEqual(JSON.parse(fs.readFileSync(stateFile, 'utf8')), beforeState, 'state must not be written when the swap is refused');
  assert.equal(swapMod.activeTierId(), 'cipher');
});

test('item 2: the recorder refuses a 3/4 battery and accepts an all-probes-pass battery', () => {
  const home = freshHome();
  assert.throws(
    () => certMod.recordCertification({
      tier_id: 'three-of-four',
      label: 'Three of four',
      model_sha256: 'a'.repeat(64),
      verdict: 'CERTIFIED',
      probes: probes([true, true, true, false]),
    }),
    /CERTIFICATION|PROBE/i,
  );
  assert.equal(certMod.readCertificationRecord().tiers?.['three-of-four'], undefined, 'no pin may be written for a failed battery');

  const pinned = certMod.recordCertification({
    tier_id: 'four-of-four',
    label: 'Four of four',
    model_sha256: 'b'.repeat(64),
    verdict: 'CERTIFIED',
    probes: probes(),
  });
  assert.equal(pinned.verdict, 'CERTIFIED');
  assert.equal(certMod.readCertificationRecord().tiers['four-of-four'].probes.length, 4);
  assert.equal(home.length > 0, true);
});

test('item 4: a record-less tier never shows MEASURED', () => {
  freshHome();
  const tiers = rosterMod.rosterView('cipher');
  for (const tier of tiers) {
    assert.notEqual(tier.verification, 'MEASURED', tier.id + ' has no record and must not display MEASURED');
  }
  assert.equal(tiers.find((t) => t.id === 'cipher').verification, 'UNVERIFIED');
});

test('item 7: a load that never reaches READY leaves the previous tier selected', { skip: NEEDS_TIER_ARTIFACTS }, async () => {
  const home = freshHome();
  const cipher = rosterTier('cipher');
  const target = rosterTier('nemotron-3.5-bolt-e4b');
  writeCertRecord(home, {
    cipher: certEntry('cipher', cipher.sha256),
    [target.id]: certEntry(target.id, target.sha256),
  });
  const stateFile = writeStateFile(home, { schema: 'cipher-model-roster-state/1', selected_tier: 'cipher', history: [] });
  const reloadCalls = [];
  const result = await swapMod.swapToTier(target.id, {
    actor: 'test',
    identityOptions: { hashFile: async () => target.sha256 },
    deps: {
      reloadEngine: async (patch) => { reloadCalls.push(patch); return { ok: true, binding: { ...patch } }; },
      engineState: () => ({ ready: false, running: true, tier_id: target.id, reason: 'STARTING' }),
    },
  });

  assert.equal(result.ok, true, 'the reload was accepted');
  assert.equal(reloadCalls.length, 1);
  assert.equal(swapMod.activeTierId(), 'cipher', 'the previous tier stays selected while the load is not READY');
  const pending = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
  assert.equal(pending.selected_tier, 'cipher');
  assert.equal(pending.requested_tier, target.id);

  const failed = swapMod.reconcileSelection({
    ready: false, running: false, tier_id: target.id,
    reason: 'MODEL_LOAD_FAILED - STOPPED after 2 identical attempts',
    placement_refusal: { stopped: true },
  });
  assert.equal(failed.selected_tier, 'cipher');
  assert.equal(failed.requested_tier, undefined);
  assert.equal(swapMod.activeTierId(), 'cipher');
});

test('item 7: a swap that reaches READY promotes the requested tier', { skip: NEEDS_TIER_ARTIFACTS }, async () => {
  const home = freshHome();
  const cipher = rosterTier('cipher');
  const target = rosterTier('nemotron-3.5-bolt-e4b');
  writeCertRecord(home, {
    cipher: certEntry('cipher', cipher.sha256),
    [target.id]: certEntry(target.id, target.sha256),
  });
  writeStateFile(home, { schema: 'cipher-model-roster-state/1', selected_tier: 'cipher', history: [] });
  const result = await swapMod.swapToTier(target.id, {
    actor: 'test',
    identityOptions: { hashFile: async () => target.sha256 },
    deps: {
      reloadEngine: async (patch) => ({ ok: true, binding: { ...patch } }),
      engineState: () => ({ ready: false, running: true, tier_id: target.id, reason: 'STARTING' }),
    },
  });
  assert.equal(result.ok, true);
  const promoted = swapMod.reconcileSelection({ ready: true, running: true, tier_id: target.id, reason: null });
  assert.equal(promoted.selected_tier, target.id);
  assert.equal(promoted.requested_tier, undefined);
  assert.equal(swapMod.activeTierId(), target.id);
});

test('item 5: seats never list a registry artifact marked DO_NOT_SERVE, and the roster/records agree', () => {
  for (const seat of seatsMod.SEATS) {
    const record = registryMod.registryEntry(seat.registry_id);
    assert.ok(record, seat.id + ' resolves in the registry');
    assert.doesNotMatch(String(record.artifact_status || ''), /DO_NOT_SERVE/, seat.id + ' names a DO_NOT_SERVE artifact');
  }
  assert.equal(seatsMod.SEATS.some((s) => s.id === 'forge-split' || s.id === 'deep-split'), false);

  const nem = rosterTier('nemotron-3.5-bolt-e4b');
  assert.equal(nem.certified, true);
  assert.match(String(nem.role_note), /CERTIFIED 4\/4/);
  assert.match(String(nem.engine_file_type), /Q5_K/);
  assert.match(String(nem.quant), /UD-Q4_K_XL/);

  const glm = rosterTier('glm-4.7-flash-reap-23b-a3b');
  assert.equal(glm.certified, true);
  assert.match(String(glm.role_note), /CERTIFIED 4\/4/);

  const glmRecord = registryMod.registryEntry('glm-4.7-flash-reap-23b-a3b');
  assert.match(glmRecord.runtime_scope, /CERTIFIED 4\/4/);
  assert.match(glmRecord.runtime_scope, /ngl 22 \/ ctx 4096/);

  const omniRecord = registryMod.registryEntry('cipher-omni');
  assert.match(String(omniRecord.runtime_scope), /text-certified on r7 \(CPU\); ngl 99 \/ ctx 8192 unmeasured/i);

  const briefs = rosterMod.MODEL_BRIEFS;
  for (const id of ['nemotron-3.5-bolt-e4b', 'glm-4.7-flash-reap-23b-a3b', 'gemma4-26b-a4b']) {
    assert.equal(id in briefs, false, id + ' is a roster tier and must not have a dead on-disk brief');
  }
  const rosterSource = fs.readFileSync(srcUrl('src/models/roster.mjs'), 'utf8');
  assert.doesNotMatch(rosterSource, /WHY THREE/);
});

test('item 6: README and HANDOFF state the cipher-omni certification honestly and point at the evidence log for counts', () => {
  const readme = fs.readFileSync(srcUrl('README.md'), 'utf8');
  const handoff = fs.readFileSync(srcUrl('docs/HANDOFF_FOR_M4.md'), 'utf8');
  const phrase = /text-certified on r7 \(CPU\); ngl 99 \/ ctx 8192 unmeasured/i;
  assert.match(readme, phrase);
  assert.match(handoff, phrase);
  assert.doesNotMatch(readme, /1,744/);
  assert.doesNotMatch(readme, /Four model tiers/);
  assert.match(readme, /evidence.*full-suite|full-suite.*evidence/i);
});

test('item 8: the placement calculator exists in the repo', () => {
  const src = fs.readFileSync(srcUrl('scripts/gguf-placement-calc.mjs'), 'utf8');
  assert.match(src, /plan_placement/);
});
