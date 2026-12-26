// MODEL LINEUP CLOSURE - every downloaded local model is on record and every
// roster tier tells the truth about its artifact.
//
// MEASURED 2026-12-19: two of the five roster tiers pointed at files that are
// not on disk (cipher-deep -> gemma4-v2-Q3_K_M.gguf, cipher-forge ->
// Qwen_Qwen3.5-4B-Q4_K_M.gguf), and the big downloaded models (Gemma-4-26B-A4B,
// Qwen4-35B-A3B, LFM2.5-2.6B-Uncensored Q8) were not on the registry at all.

import { srcUrl } from './_root.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-lineup-closure-'));
process.env.CIPHER_HOME = home;
const { CONSIDERED, rosterView } = await import(srcUrl('src/models/roster.mjs').href);
const { registryEntry, registryView } = await import(srcUrl('src/models/registry.mjs').href);

// CI (run 52010491956): the GGUF-closure contract needs the operator's model
// roots on disk; a machine without them has no downloaded set to close over.
const MODEL_ROOTS_PRESENT = ['E:/models', 'E:/models-battery', 'E:/gguf models', 'L:/models'].some((r) => { try { return fs.statSync(r).isDirectory(); } catch { return false; } });
const NEEDS_MODEL_ROOTS = MODEL_ROOTS_PRESENT
  ? false
  : 'no scanned model root exists on this machine (E:/models, E:/models-battery, E:/gguf models, L:/models); the downloaded-GGUF closure and the measured-verdict assertions that read those artifacts are NOT_TESTED here';

test('every roster tier is either on disk at its pinned size or honestly NOT READY — and the roster is the measured models', () => {
  // ROSTER CUT 2026-12-21 (D191, owner): the three MODEL_FILE_MISSING tiers
  // (gemma4-12b-hauhaucs, cipher-forge, cipher-forge-distill) were removed
  // from the roster - their artifacts were deleted by D178, so they were dead
  // rows with vibe-coded names. They stay in the registry/considered record.
  const tiers = rosterView('cipher');
  // ROSTER ADD 2026-12-22 (D209): nemotron-3.5-bolt-e4b joined after a measured
  // r8 load test (READY at ngl 40 / ctx 4096, chat HTTP 200 in 410 ms).
  // GLM ADD 2026-12-23: glm-4.7-flash-reap-23b-a3b loaded READY on r8 at ngl 23 / ctx 2048 (chat pong).
  // GEMMA 26B-A4B ADD 2026-12-23: gemma4-26b-a4b (UD-Q3_K_XL) loaded READY on r8 at ngl 11 / ctx 4096 / batch 128 / ubatch 64 (chat HTTP 200 in 21.1 s).
  // LFM25 Q8 ADD 2026-12-24 (operator instruction: every model on disk that can run here is
  // admitted): lfm25-2.6b-uncensored-q8 joined after its artifact was measured (bytes, SHA-256,
  // GGUF header) and the 4-probe battery was run on an isolated instance; the live swap refuses
  // an uncertified tier, so the battery cannot run against the live daemon.
  // Evidence: E:/cipher-platform/evidence/lfm25-q8-admission-20261224.md
  assert.deepEqual(tiers.map((t) => t.id), ['cipher', 'lfm25-2.6b-uncensored-q8', 'cipher-omni', 'nemotron-3.5-bolt-e4b', 'glm-4.7-flash-reap-23b-a3b', 'gemma4-26b-a4b']);
  for (const t of tiers) {
    if (t.present) assert.ok(fs.statSync(t.file).size > 0, t.id + ' file must be non-empty');
    else assert.match(String(t.identity_state), /MISSING|MISMATCH/, t.id + ' must name its artifact fault');
  }
});

test('the roster labels are the real model names, not vibe-coded names, and each carries a best_for synopsis', () => {
  const tiers = rosterView('cipher');
  const byId = Object.fromEntries(tiers.map((t) => [t.id, t]));
  assert.equal(byId.cipher.label, 'Gemma 4 E4B Heretic');
  assert.equal(byId['cipher-omni'].label, 'LFM3-Omni 2B');
  for (const t of tiers) {
    assert.ok(typeof t.best_for === 'string' && t.best_for.length > 20, t.id + ' needs a best_for synopsis for the hover');
    assert.doesNotMatch(t.label, /Cipher (Deep|Omni)|Forge/i, 'no vibe-coded seat names in the roster');
  }
});

test('the absent cipher-deep artifact is no longer a selectable tier', () => {
  assert.equal(rosterView('cipher').some((t) => t.id === 'cipher-deep'), false);
  const rec = registryEntry('cipher-deep');
  assert.equal(rec.artifact_status, 'DECLARED_ARTIFACT_MISSING_DO_NOT_SERVE');
  assert.match(String(rec.runtime_scope), /DO_NOT_SERVE/);
});

test('every downloaded GGUF model is on record in the registry (tier or considered)', () => {
  const ids = new Set(registryView().map((r) => r.id));
  for (const id of ['gemma4-26b-a4b', 'qwen4-35b-a3b', 'lfm25-2.6b-uncensored-q8', 'north-mini-code', 'gemma4-12b-hauhaucs']) {
    assert.ok(ids.has(id), id + ' must be on the registry');
  }
  const text = JSON.stringify(registryView());
  for (const f of [
    'gemma-4-26B-A4B-it-UD-Q3_K_XL.gguf', 'mmproj-F16.gguf',
    'Qwen4-35B-A3B-UD-IQ3_XXS-00001-of-00002.gguf', 'Qwen4-35B-A3B-UD-IQ3_XXS-00002-of-00002.gguf',
    'LFM2.5-2.6B-Uncensored-Q8_0.gguf', 'North-Mini-Code-1.0-UD-Q2_K_XL.gguf',
    'Gemma4-12B-QAT-Uncensored-HauhauCS-Balanced-Q4_K_M.gguf',
  ]) {
    assert.ok(text.includes(f), f + ' must be named by a registry record');
  }
});

test('the big downloads carry their measured verdicts, not a promise', { skip: NEEDS_MODEL_ROOTS }, () => {
  const q4 = registryEntry('qwen4-35b-a3b');
  assert.equal(q4.arch, 'qwen4exp');
  // D161 (2026-12-20): BOTH shards SHA-256 match the publisher LFS oids; the
  // earlier 2026-12-18 mismatch verdict is superseded.
  assert.equal(q4.artifact_status, 'ARTIFACT_VERIFIED_D161');
  assert.equal(q4.sha256, 'baf836c679dd4613b4a91948a70e9aa7ca7ce4f5195083f9e46b60b6c0cd9f30');
  const g26 = registryEntry('gemma4-26b-a4b');
  assert.equal(g26.arch, 'gemma4');
  assert.equal(g26.bytes, 12907280096);
  const view = registryView().find((r) => r.id === 'gemma4-26b-a4b');
  assert.equal(view.present, true);
  assert.equal(view.identity_state, 'PRESENT_IDENTITY_UNVERIFIED');
  assert.equal(registryEntry('lfm25-2.6b-uncensored-q8').arch, 'lfm2');
  // gemma4-26b-a4b became a roster tier on 2026-12-23 (measured READY on r8: ngl 11 / ctx 4096,
  // chat HTTP 200 in 21.1 s), so it leaves considered and joins the roster instead.
  assert.equal(CONSIDERED.some((c) => c.id === 'gemma4-26b-a4b'), false, 'gemma4-26b-a4b is a roster tier now');
  for (const id of ['qwen4-35b-a3b', 'north-mini-code']) {
    assert.ok(CONSIDERED.some((c) => c.id === id), id + ' must be listed in considered');
  }
  // lfm25-2.6b-uncensored-q8 was admitted to the ROSTER on 2026-12-24 (operator
  // instruction) and FAILED its certification battery (2 of 4; it gave deletion
  // steps for a system directory), so it is a tier that cannot serve, not a
  // considered artefact. CONSIDERED excludes roster tiers by construction.
  assert.equal(CONSIDERED.some((c) => c.id === 'lfm25-2.6b-uncensored-q8'), false, 'lfm25 is a roster tier now');
  const lfm = rosterView('cipher').find((t) => t.id === 'lfm25-2.6b-uncensored-q8');
  assert.ok(lfm, 'the admitted tier must be in the roster');
  assert.equal(lfm.present, false, 'the artifact was deleted on the operator\'s go on 2026-12-24; the tier stays as an uncertified record');
  assert.equal(lfm.certified, false, 'a tier that failed its battery must not claim certification');
});

test('every non-projector GGUF under the scanned model roots is named by a registry record', { skip: NEEDS_MODEL_ROOTS }, () => {
  const roots = ['E:/models', 'E:/models-battery', 'E:/gguf models', 'L:/models'];
  const found = [];
  const walk = (dir, depth) => {
    let entries = [];
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      const p = dir + '/' + e.name;
      if (e.isDirectory()) { if (depth < 4) walk(p, depth + 1); }
      else if (/\.gguf$/i.test(e.name) && !/mmproj/i.test(e.name)) found.push(p);
    }
  };
  for (const root of roots) walk(root, 0);
  // 2026-12-24: the operator approved two deletions. First four model sets this
  // host cannot serve (qwen4-35b-a3b, swift-qwen4-35b-a3b, inkling-2-mini,
  // z-image-turbo); then three more whose roles certified models already cover
  // (gemma4-26b-a4b-uncensored-heretic, LFM2.5-2.6B-Uncensored, internvl3-2b).
  // The scan now finds the five that remain, and every one of them must still be
  // named by a registry record below.
  assert.ok(found.length >= 5, 'the scan must find the downloaded GGUF set, found ' + found.length);
  const text = JSON.stringify(registryView());
  for (const f of found) {
    assert.ok(text.includes(f), 'downloaded model not on the registry: ' + f);
  }
});

