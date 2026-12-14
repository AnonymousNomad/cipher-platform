# Stage 1 - the first real local model turn

Date: 2026-12-03, local offset -06:00. Actor: minimax (MiniMax Code). Stage: 1.
Status: ACTIVE. Label: VERIFIED for the engine turn. NOT_TESTED for the Cipher daemon route, the
Covert facade and streaming parity.

## 1. What was proven

A real local model answered a real request on this machine. Not a fixture, not a stub, not a
screenshot of one.

- Engine artifact E:\covert-engine-r7\covert-engine.exe, 747,008 bytes, SHA-256
  171dc6b4cebbfc14ff79a54e2d2ccfe65e10b809e6bff29099cb85291a6c61fa. This matches
  CERTIFIED_BINARY_SHA256 in src/engine/certified-identity.mjs exactly.
- Certification record E:\covert-engine-r7\CERTIFICATION.json, status CERTIFIED, token
  COVERT_ENGINE_INPROCESS_RUNTIME_R7_FROZEN, build covert-engine-inprocess-b11946-gemma4-r7-20261117.
- Resident model E:\models\gemma4-e4b\gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf,
  5,335,289,696 bytes.
- The engine reported model_sha256 f9dbbe3bdf396f65aec4e801516a1b868a510d96225417a8aa06763e3c5b97dc,
  which matches CERTIFIED_MODEL_SHA256.
- Engine reached lifecycle=READY, model_loaded=true, canonicality=GPU_VULKAN,
  device_name=NVIDIA GeForce GTX 1060, n_gpu_layers=99, fallback_status=NONE.
- POST /v1/chat answered HTTP 200 in 4,512 ms with finish_reason=stop and usage 42 prompt,
  15 completion, 57 total tokens.
- The requested model AND the executing identity are both in the receipt: model names the GGUF,
  engine.build_id names the build, engine.model.model_sha256 names the weights.
- The answer followed all three instructions: Gemma 4, 42, CIPHER-STAGE1-OK.
- Measured decode 16.21 tokens/s, ttft 3,593 ms, prompt 3,234 ms. The certification's steady-state
  figure is 15.39 tokens/s, so this run corroborates it rather than contradicting it.

## 2. Evidence

| Artefact | Bytes | SHA-256 |
|---|---|---|
| artifacts/stage1-engine-2026-12-03/turn-01.response.json | 1,695 | d93645d7d4d1260ed711c6991c1064107545e972c9881de93985845ee75f7d60 |
| artifacts/stage1-engine-2026-12-03/engine.stdout.log (first, killed run) | 690 | 247d69f3f46088b90f2231705f3022d59333d608e428d8344ad343370c57a2de |
| artifacts/stage1-engine-2026-12-03/engine.stderr.log (first, killed run) | 57,805 | 8eeda29e0862fd2971ea08df604a29b8881f198143dae9414e8ca56a458a50ab |

engine-run2.stdout.log and engine-run2.stderr.log belong to the LIVE engine and cannot be hashed
or committed while it holds them open. They are the run that produced the receipt above.
The response artefact contains no bearer token: its top-level keys are
choices, created, engine, id, model, object, run_id, timings, usage.

## 3. How the engine was started, and what that costs

It was started by hand, not by the product. The certified launch_args from the certification
record were used verbatim, through a WMI-created process so that it survives tool calls.

CONSEQUENCE, stated plainly: src/engine/supervisor.mjs records that an engine it did not spawn is
not_owned and is NEVER terminated. So the platform cannot recycle its own brain, and cannot swap
the resident model, until an operator decision restarts it. The engine is running now on
127.0.0.1:8788. This is a real limitation of the milestone, not a detail.

## 4. Not verified

- The model hash is a cached claim, not a fresh re-hash. The engine logged model_digest_cache=HIT.
  The cache is keyed by path, length and modified time, so the identity rests on those three being
  unchanged since the digest was taken, not on 5.3 GB being re-read.
- Load time disagrees with the certification. This run reported load_ms=149900; the record says
  4,127 ms at 4.98 GB free. The difference is a cold page cache reading 5.3 GB from E:, a volume
  the ledger records as having media errors. Admission passed at 6,852,128,768 bytes free.
- Streaming parity is NOT_TESTED. The buffered path was used, so parity is empty.
- The Cipher daemon route POST /api/chat is NOT_TESTED. The production 8741 daemon was not started;
  the ledger forbids restarting it. The certification record says the same of this build: only the
  engine's own /v1/chat had ever been exercised.
- The Covert facade's four routes are NOT_TESTED. No Covert process was started.
- A real shell prompt in the Covert terminal is NOT_TESTED.

So Stage 1 gate (a) is satisfied at the ENGINE level only. Gates (b), (c) and (d) are untouched.

## 5. Defects found while establishing this, with evidence

1. Truncated weight file. E:\models\lfm2.5-1.2b-instruct\LFM2.5-1.2B-Instruct-Q8_0.gguf is
   453,693,440 bytes against a pinned 1,246,253,888. It cannot be loaded. This matches the
   2026-11-28 audit note and is now confirmed by size on disk.
2. Uncertified engine binary in the Qwen recovery runtime. The current
   E:\covert-engine-qwen35-runtime\covert-engine-lfm3.exe is 690,176 bytes, SHA-256
   514e9aaea3037d6b916ccc9d971a490f3837692ed8652357c54c3cea03d8b909, and NO certification record
   describes it. The certified 673,280-byte binary is covert-engine-lfm3.exe.pre-r4-20261116,
   SHA-256 6d091720c8061b197dd3ff7a7d63f8db45f55a735fa81c567f636fbc3de2af00. The recovery runtime
   is therefore not certified as it stands.
3. A certification that certifies nothing.
   CERTIFICATION-covert-engine-lfm3-inprocess-b11946-qwen35-stream-r3t-20261101.json carries
   status=FROZEN with binary_size=0 and binary_sha256=PENDING_AFTER_SWAP.
4. Lost weights on L:. L:\models\lfm25_gguf and L:\models\qwen3.5-2b-uncensored now hold only
   .covert-verify.json sidecars and tokenizer.json. The GGUFs are gone.
5. A lost weight on E:. E:\models\lfm3-1.7b holds only chat_template.jinja. The LFM3-1.7B GGUF that
   many documents and the supervisor's recovery comment still name is absent.
6. A stale default that names the wrong resident. src/config.mjs exports
   DEFAULT_MODEL = 'Qwen_Qwen3.5-4B-Q4_K_M' while the certified resident is the Gemma-4 E4B
   uncensored GGUF. The file's own comment forbids exactly this shape of silent fallback.
7. A comment that contradicts the live binding. src/engine/supervisor.mjs states that the
   production resident binding is Qwen3.5-4B-Q4_K_M with model SHA-256 13c16f42, directly above a
   value that is the Gemma-4 E4B path.
8. Dead code that reads like a pin. src/engine/certified-identity.mjs line 14 is a bare string
   statement naming covert-engine-lfm3-runtime\CERTIFICATION.json, while the exported
   CERTIFICATION_RECORD points at covert-engine-r7.

Defects 6, 7 and 8 are product-source defects inside this repository and are fixable here. They are
recorded rather than changed in the same step, because changing a default that selects a model
needs its consumers mapped first.
FIXED 2026-12-03 - see section 8.

## 6. Authority and law

- The pc-manager assignment now authorises local model load and run, by the ledger amendment
  recorded in docs/audit/2026-12-03-mesh-amendment-receipt.md.
- assignment.check for E:\covert-engine-r7, E:\covert-engine-qwen35-runtime and E:\models all
  return DENIED / NOT_FOUND: none of them is a registered Mesh project. They were used because the
  operator authorised loading local weights already on this machine and because pc-manager's own
  certified binding requires exactly this artifact and model. The registry gap is recorded, not hidden.
- No download, no paid call, no network egress, no credential change, no production restart, no model
  swap, no destructive operation, no git history rewrite. Loopback only.
- The excluded weights path was never read, listed or touched.

## 7. Addendum - two of the three artefacts are not in version control

`artifacts/stage1-engine-2026-12-03/engine.stdout.log` and `engine.stderr.log` are matched by a
.gitignore rule, so `git add` refused them and they are NOT in commit 3303f27. The hashes recorded
in section 2 are true of the files on disk. The committed evidence is this record and
`turn-01.response.json`. The run-2 logs are additionally locked by the live engine, so they could
not be hashed or staged at all while it runs.

## 8. Defects 6, 7 and 8 - fixed 2026-12-03

Consumer map first, as section 5 required. A repo-wide search for `DEFAULT_MODEL` found the
definition and this record only: no source file, test, script or desktop file imports it. The
export was inert, so removing it cannot change behaviour. `CIPHER_MODEL` itself is untouched:
`src/models/profile.mjs:116` reads it as a model FILE candidate, not as a model name. (This
record first said "directory ROOT"; that was wrong and section 9 corrects it.)

- Defect 6. `src/config.mjs` no longer exports `DEFAULT_MODEL`, and the comment claiming the
  default named the LOCKED model is gone. The comment that replaces it records both measured
  stale values (LFM3, then Qwen) and names `CERTIFIED_ENGINE_MODEL` in `src/engine/supervisor.mjs`
  as the one source of truth. Removed rather than repointed: a second place that names the
  resident is how the binding drifts.
- Defect 7. `src/engine/supervisor.mjs` now describes the binding the code actually makes - the
  Gemma-4 E4B GGUF - and restates no digest. The digest it carried, `13c16f42...`, is the
  Qwen3.5-4B one; `scripts/cipher-service.cmd` says the same. It now lives once, as
  `CERTIFIED_MODEL_SHA256` in `src/engine/certified-identity.mjs`.
- Defect 8. `src/engine/certified-identity.mjs` no longer carries the bare string statement
  naming `covert-engine-lfm3-runtime\CERTIFICATION.json`. The comment names the record the module
  actually reads and states what that record says.

Read before the comment was written, not after. `E:\covert-engine-r7\CERTIFICATION.json` reports
status `CERTIFIED` - not `FROZEN`, which the old comment claimed for the superseded record - with
token `COVERT_ENGINE_INPROCESS_RUNTIME_R7_FROZEN`, and a `build_id` and `binary_sha256` that both
equal the pins in the module. `E:\covert-engine-lfm3-runtime\CERTIFICATION.json` does exist; this
module has never read it.

NOT re-verified: the resident model digest. `CERTIFIED_MODEL_SHA256` (`f9dbbe3b...`) was not
re-hashed against `E:\models\gemma4-e4b\gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf`
(5,335,289,696 bytes): the read exceeded a 300 s budget on E:. Section 4's statement that the model
hash is a cached claim still stands.

Verification of the change: `node --check` passes on all three files. `tests/cipher-home-guard.test.mjs`
6/6, `tests/cipher-home-guard-surface.test.mjs` 9/9, `tests/production-flag-contract.test.mjs` 7/7,
`tests/r3n-model-binding.test.mjs` 11/11, `tests/runtime-identity.test.mjs` 3/3,
`tests/supervisor-ownership.test.mjs` 13 passed / 6 skipped / 0 failed with exit 0. Line endings
unchanged (LF). The live stack was untouched: one listener on 8788 before and after, none on 8741.

Observed while mapping, NOT changed here:

- `tests/r3n-model-binding.test.mjs` still asserts that the profile's recommendation is
  `qwen35-4b-primary` and still names the Qwen model path (lines 52 and 86), while the production
  binding (`scripts/cipher-service.cmd:59`, `src/engine/supervisor.mjs:49`) is the Gemma-4 E4B.
  The catalog and the production binding disagree about which model is primary. Resolved in
  section 9.
- `desktop/Install-Cipher.ps1:109` and `desktop/Build-Package.ps1:136` still carry the Qwen digest
  `13c16f42...` as the expected model hash. The desktop lane is not touched by this fix.

## 9. The catalog and the profile now follow production - 2026-12-03

Section 8 recorded that the catalog and the production binding disagreed about which model is
primary. That disagreement is now closed in source.

- `src/models/catalog.mjs` carries a row for the production resident
  (`gemma4-e4b-uncensored-heretic-q4_k_m`), mapped to the canonical registry record `cipher`.
  The row deliberately does NOT restate the resident's bytes or digest: `withRegistryIdentity`
  projects them from the registry, and the binding test pins the projected values against that
  record. A second copy of the resident's identity in the catalog is how the binding drifts.
- `src/models/profile.mjs` builds `gemma4-e4b-primary` as `local_primary` and recommends it.
  `qwen35-4b-primary` keeps its route id - saved selections, receipts, the decision record and
  the escalation tier all name it - and keeps every R3n/R3o assertion, but its role is now
  `local_candidate` and its label no longer claims to be the locked primary. Its model
  candidates come from the registry record, not from a path written out a second time.
- `ENGINE_ADMITTED_FAMILIES_DEFAULT` is reconciled to the family set the certified R7 build
  advertises (`lfm3, lfm2, qwen2, qwen35, gemma4`), read from the live listener's `/v1/system`
  on 2026-12-03. Until now it was the R3o-era set `(lfm3, lfm2, qwen2)`, which the engine had
  overtaken twice. It is still used only when the live engine cannot be asked, and it is still
  not evidence about whatever binary may be holding the port.
- `src/models/escalation.mjs` tier 0 now names the resident the profile actually carries, and
  the clause that claimed the engine cannot host architecture `qwen35` is corrected.
- LICENCE: the resident's terms are UNKNOWN and are recorded as UNKNOWN.
  `E:\models\gemma4-e4b` holds no LICENSE/LICENCE/COPYING/NOTICE file, and the upstream terms
  of the "heretic" variant were NOT fetched because no network egress was authorised.
  `localLicenseEvidence` no longer reports `CATALOG_ONLY` for a catalog entry that carries no
  terms, so the route and the discovered-candidate list both say UNKNOWN. Selecting the resident
  route therefore requires an explicit licence acknowledgement.
- Correction to section 8: this record and `src/config.mjs` both said `CIPHER_MODEL` is consumed
  as a directory ROOT at `src/models/profile.mjs:116`. That was wrong. Line 116 puts it in the
  list of LFM3 model FILE candidates (the local array is named `roots`), and
  `firstFile`/`statFile` require every candidate to stat as a file. Both statements are
  corrected.

Measured route state after the change, with the family set read from the live engine on
127.0.0.1:8788: `gemma4-e4b-primary` is `ASSETS_PRESENT` and `can_activate`, model
`E:/models/gemma4-e4b/gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf`, 5,335,289,696 bytes,
engine `E:/covert-engine-r7/covert-engine.exe`, architecture `gemma4` admitted. The
recommendation is `gemma4-e4b-primary` and `license_ack_required` is true because the licence
is UNKNOWN. Automatic fallback is unchanged: `DISABLED_BY_POLICY`, empty chain.

Verification: `node --check` on all five changed source files and the test.
`tests/r3n-model-binding.test.mjs` 16/16 (was 11/11 - every R3n/R3o assertion kept, five tests
added for the resident). `tests/model-profile-selection.test.mjs` 1/1,
`tests/model-registry.test.mjs` 4/4, `tests/model-artifact-identity.test.mjs` 6/6,
`tests/model-swap-identity.test.mjs` 5/5. A before/after profile diff showed the retained Qwen
route differing only in `kind`, `label` and one evidence string - the old one claimed the
hybrid recurrent state was "not yet sized", which the catalog already measures - and every other
route differing only in free-RAM readings and temp-home paths.

NOT VERIFIED: the resident model digest was not re-hashed (section 8 still stands). The
resident's licence terms remain unknown. `desktop/Install-Cipher.ps1` and
`desktop/Build-Package.ps1` still pin the Qwen digest; the desktop lane is not touched here.

Pre-existing and NOT caused by this change: `scripts/model-profile-tests.mjs` fails. Run
against a byte-exact copy of the tree at the previous commit it produced the same uncaught
`AssertionError: Missing expected exception` at line 46 - `selectModelRoute` is async, so
`assert.throws` cannot catch its rejection - plus five failing checks that expect the retired
LFM3-first layout (`routes.length === 3`, `routes[0].route_id === 'lfm3-certified'`, a
`CONFIGURED_NOT_LIVE_TESTED` fallback). After this change it fails the same way with four
failing checks instead of five. The script is not part of `npm test`
(`node --test "tests/**/*.test.mjs"`); the 24/24 results recorded in the 2026-10-28 and
2026-10-29 documents predate the async `selectModelRoute` and the R3o fallback policy.

## 10. The model-profile acceptance script is repaired (2026-12-03)

`scripts/model-profile-tests.mjs` was red since 2026-11-28 and is now green. Both defects were
in the script, not in the product:

1. `selectModelRoute` is `async`, so `assert.throws` could never observe its rejection and the
   file aborted at the first refusal check. The Barry-edition probe had the same defect: it
   called `selectModelRoute` without awaiting it, so a refusal was never caught.
2. The layout checks were written for the retired LFM3-first profile - three routes, LFM3
   first, a `CONFIGURED_NOT_LIVE_TESTED` fallback.

The repair keeps every original subject and changes no product code:

- The three refusals are awaited through `assert.rejects`: `SELECTION_CONFIRMATION_REQUIRED`,
  `HASH_MISMATCH` (pinned digest deliberately wrong) and `LICENSE_ACKNOWLEDGEMENT_REQUIRED`.
- The selection / verification / boot cycle runs against a SYNTHETIC route - a 14-byte
  artifact with a known digest, the same shape `tests/model-profile-selection.test.mjs` uses -
  so it proves the machinery without hashing the 5,335,289,696-byte resident and writes only
  into the script's own temp home.
- The layout checks now name the five routes the product actually builds, the resident's
  `local_primary` role, its UNKNOWN licence, the recommendation, `DISABLED_BY_POLICY` with an
  empty chain, no network client and no download primitive in `profile.mjs`, external
  candidates that cannot activate, a credential value that is never serialized, boot
  application, refresh preserving the selection, `SUBJECT_CHANGED` isolation and the Barry
  edition making no operator assumption.
- Both temp directories are removed on every exit path, including a failed assertion. The
  previous version leaked its temp home whenever it aborted.

Result: `node scripts/model-profile-tests.mjs` prints `MODEL_PROFILE_ACCEPTED - 27/27` and
exits 0. Before the repair the same file aborted with an uncaught `AssertionError` at line 46
plus five failing checks (four after commit 6135113). The script is still outside `npm test`.

One intermediate state of this file was left syntactically invalid in the working tree (nested
single quotes inside a single-quoted string at line 189) and was repaired before this commit;
`node --check` exits 0.

Model tests re-run after the repair: `r3n-model-binding` 16/16, `model-profile-selection` 1/1,
`model-registry` 4/4, `model-artifact-identity` 6/6, `model-swap-identity` 5/5.

## 11. RESOLVED DEFECT: a hash timeout was recorded as a hash mismatch (2026-12-03)

Operator decision 2026-12-03: timeout state + size-aware deadline. Implemented and verified
in section 12. The finding below is kept as it was recorded.

`src/models/artifact-identity.mjs` hashes through `defaultHashFile`, whose deadline is
`DEFAULT_TIMEOUT_MS = 120000`. On expiry it rejects with `HASH_TIMEOUT`, and
`verifyArtifactIdentity` turns that into `{ ok: false, error: 'IDENTITY_UNVERIFIED' }`.
`verifyModelRoute` in `src/models/profile.mjs` then computes `match: false` for the model file -
the same value a wrong digest produces - so `mismatch` is true and the route is disabled:
`verification.status = 'MISMATCH'`, `route.status = 'HASH_MISMATCH'`, `can_activate = false`,
`activation_env = null`, and a saved selection becomes `ROUTE_FAILED_VERIFICATION`.
`selectModelRoute` then throws `HASH_MISMATCH`.

Consequence on this machine: the production resident
`E:\models\gemma4-e4b\gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf` (5,335,289,696 bytes)
cannot pass the identity gate. No identity cache exists at
`E:\CipherHome\state\model-identity-cache.json`, and `writePersistent` runs only after a
successful digest, so every attempt re-hashes the whole artifact and every attempt expires at
120 s. The profile verify and select actions on `gemma4-e4b-primary` therefore fail after two
minutes, and the failure is reported as a hash mismatch that was never proven.

Production serving is unaffected: the certified engine is started by
`scripts/cipher-service.cmd`, not by profile selection.

Measured: a read-only streaming SHA-256 of the resident completed in 799.3 s, read 5,335,289,696
bytes and matched both the registry digest and the certified pin (`match_registry_sha256=true`,
`match_certified_pin=true`, computed digest prefix `f9dbbe3bdf39`). That is 6.7x the 120 s
deadline, so the expiry is deterministic on this machine, not occasional. The probe was a
scratch script in the session workspace and has been deleted.

Corrections considered when this was recorded, none applied at that point:

- Give the timeout its own state (`IDENTITY_UNVERIFIED_TIMEOUT`) so it is no longer reported as
  a mismatch and no longer wipes the route's activation data, while selection still requires
  `verification.status === 'VERIFIED'`.
- Make the model-digest deadline size-aware. A timeout stays a failure.
- Change no product code: run one out-of-band full digest through `verifyArtifactIdentity`
  with a long deadline so the production identity cache is written. Later verifies then hit
  `readPersistent`, which re-validates size, mtime and the sample fingerprint. This writes
  production state.

VERIFIED 2026-12-03: the resident digest was recomputed and matches the registry record and the
certified pin. Sections 8 and 9 recorded that it had not been re-hashed; that gap is closed.
The probe ran outside the product, so the product's own identity gate has still never completed
on this artifact.

## 12. The identity gate: timeout state and size-aware deadline (2026-12-03)

Operator decision: "Timeout state + size-aware deadline". Implemented in the product and
verified by tests. NOT exercised against the production resident.

`src/models/artifact-identity.mjs`:

- `identityTimeoutMs(bytes)` is the single source of truth for the deadline: the 120 s floor
  for anything that fits inside it, a size allowance at a deliberately pessimistic 4 MiB/s, and
  a 60-minute cap. The resident's 5,335,289,696 bytes give 1,392,033 ms against the 799,300 ms
  measured, so a digest can now finish on this machine.
- An explicit `options.timeoutMs` still wins.
- A `HASH_TIMEOUT` rejection returns `IDENTITY_UNVERIFIED_TIMEOUT` with `transient: true` and
  `timeout_ms`. Every other failure keeps `IDENTITY_UNVERIFIED`. Neither is a pass: only a
  computed digest that matches the pin is.

`src/models/profile.mjs`:

- `verificationOutcome(computed)` is an exported pure decision table, so the state machine can
  be tested without adding an injectable hash implementation to the gate itself.
- A transient failure is INCONCLUSIVE, not a mismatch: the route keeps `can_activate`, its own
  `status` and its `activation_env`, and `verification.status` becomes
  `IDENTITY_UNVERIFIED_TIMEOUT`. The mismatch branch is unchanged and the restore branch runs
  only for `VERIFIED`.
- `selectModelRoute` maps that status to code `IDENTITY_UNVERIFIED_TIMEOUT` and still refuses,
  because a selection requires `verification.status === 'VERIFIED'`.
- The roster's `admitTier` already fails closed on any `ok: false` and the UI renders the
  status verbatim, so neither needed a change.

`src/ui/app.js`: `/api/model/verify` and `/api/model/select` carried client deadlines of 120 s
and 60 s, shorter than the gate, so a verification that was still completing would be reported
as a failure while the server went on to finish and cache its digest. Both now pass 0 (no
client abort) and `tests/model-identity-deadline-contract.test.mjs` locks that. The verify
prompt no longer promises "several seconds" for a multi-gigabyte model.

Verification: `node --check` on every changed file. `model-artifact-identity` 8/8 (was 6/6),
`model-profile-selection` 2/2 (was 1/1), `model-identity-deadline-contract` 3/3 (new),
`r3n-model-binding` 16/16, `model-registry` 4/4, `model-swap-identity` 5/5, and
`scripts/model-profile-tests.mjs` `MODEL_PROFILE_ACCEPTED - 30/30` (was 27/27), including
"the identity deadline can accommodate the resident artifact - 1392033 ms deadline vs 799300 ms
measured". Full suite: 684 tests, 677 pass, 2 fail, 5 skipped. Both failures reproduce alone and
read none of the changed modules: `covert-phase1-browser` imports only
`scripts/covert-phase1-browser.mjs`, and `phase4-own-computer-contract` case 5 loads
`src/harness/own-computer.mjs`.

NOT TESTED: the route-level timeout branch was not exercised end to end. The gate cannot be
given an injectable hash implementation without weakening it, so the identity-level expiry and
the pure decision table are tested instead. The production resident was NOT verified through
the product: that takes about 13 minutes and writes the production identity cache, which the
operator did not authorise. The first product verify of the resident will therefore take about
13 minutes and can now succeed; later verifies hit the validated cache.

## 13. UI direction decided (2026-12-03)

Operator decision. No UI code changed in this turn; the build has not been authorised.

- Cipher Platform: **Field Unit + Ledger surface.** The accepted
  `src/ui/nextgen/00-DESIGN-SPEC.md` design stays the binding target and is integrated by
  EVOLVING `src/ui/`, not by replacing the approved identity. One surface is added that the
  accepted spec lacks: a Ledger for decisions, approvals, evidence and lineage, which the
  platform already backs with `/api/pending`, `/api/evidence` and delegation lineage.
- Covert Coder: **the same instrument language at a different density**, with the read-only
  authority boundary drawn in the layout rather than hidden in a modal.

The tree still carries five UI families (`app.js` + `index.html`, `desktop/*`,
`constellation/*`, `circuit/*`, `nextgen/*`). Consolidating them onto one host is the first step
when the UI phase is authorised; until then they are sources, not destinations.

Constraints this decision inherits: no ambient motion; no sample value presented as a reading; no
pairing code, recovery token or QR on the operator's own device; the verification vocabulary now
carries five states (`PINS_PRESENT_NOT_RECOMPUTED`, `VERIFIED`, `MISMATCH`,
`IDENTITY_UNVERIFIED_TIMEOUT`, `HASH_RECORDED`); and a model verify of the resident takes about
13 minutes, so the long-operation state must show the real deadline rather than a spinner.

## 14. Two red acceptance tests repaired (2026-12-03)

The suite was red at 2 of 684 before this section and is green after it. Both failures were in
test fixtures, not in the product, and both were proven from source rather than assumed.

`tests/phase4-own-computer-contract.test.mjs` case 5 failed with
`Cannot read properties of null (reading 'capability')`. The workspace projection asks the bus to
read the declared root, and the real `fs_read` returns a bounded directory listing for a
directory (`src/workstation/v0/fs.mjs:112`). The test's fake bus read a directory as a file, so
the fetcher threw, and `project()` recorded the honest result - `payload: null` with the error -
which the assertion then dereferenced. The fake bus now mirrors the real listing, and case 5
additionally asserts `workspace.error === null`, so the next failure of this kind names its
cause instead of dereferencing null. 14/14.

`tests/covert-phase1-browser.test.mjs` failed with `page.screenshot is not a function` at
`scripts/covert-phase1-browser.mjs:123`. `captureWork` takes a full-viewport and a full-page
artifact before the section crop, and the fixture modelled only `locator(...).screenshot()`. The
fixture now models `page.screenshot`, and the test asserts that both captures are requested with
the label-derived names. 1/1.

Neither repair weakens a check: no assertion was removed or loosened, and four were added.

Verification: both files alone, then the full suite - 684 tests, 679 pass, 0 fail, 5 skipped.
The three earlier full-suite failures recorded in section 12 are the same two fixtures plus a
load-dependent `boot-guard` R4a that passed on this run; the lane is green as measured here.

## 15. The own-computer workspace source on the real bus (2026-12-03)

### The reported failure was the probe, not the product

A read-only projection of the own-computer contract through the REAL workstation bus
(`bus.invoke`, not a fake) refused the workspace source with `PROJECT_NOT_ASSIGNED` while git,
process, resource and session projected normally. The cause was read from the gate's own
inputs rather than inferred:

- `actorWorker()` returned `unassigned`. The probe process set neither `CIPHER_PRODUCTION=1`
  nor `CIPHER_ACTOR_WORKER`.
- `projectForPath('E:/pc-manager')` resolved `{ name: 'pc-manager', path: 'E:\pc-manager' }`,
  so the project IS registered.
- The live ledger holds exactly one ACTIVE assignment for it: owner `minimax`.
- `fs_read` is tier `content-read`, which requires the actor to be the single ACTIVE owner.
  `git_status` and `git_diff` are tier `metadata-read`, allowed for ANY registered project.
  The git source succeeding therefore proved registration, not assignment - which is exactly
  why the failure looked asymmetric.

The gate refused correctly. This is the `UNASSIGNED_ACTOR` fail-closed behaviour, not a defect.
Re-running the identical probe with `CIPHER_ACTOR_WORKER=minimax` - the worker the ledger names,
and the worker this session is (`assignment_mine` reports `workerId: minimax`;
`assignment_check(mode=inspect)` returns ALLOWED) - projected all six sources with
`error: null`: workspace listing `kind: directory`, 21 entries, `truncated: false`, and
`AGENT_NOTES.md` read at 107,096 bytes, SHA-256 prefix `26cdcd32197d`.

### Defect found and fixed: a refusal lost its reason

The bus already returns the whole verdict beside `error`. On an assignment denial
`invokeCapability` returns `{ ok:false, error, name, assignment, authority }` with the full
decision (actor, project, live owner, assignment status, tier, decision, reason, detail).
`unwrapBusResult` kept only `{ ok, error }`, so the projection said `PROJECT_NOT_ASSIGNED` and
nothing else. The difference between "this process declared no actor" and "another worker owns
this project" was invisible to the reader and had to be recovered by reading the gate source and
the live ledger.

`src/harness/own-computer.mjs`:

- New export `gateRefusal(envelope)` returns the gate's verdict ONLY for a real gate refusal
  (assignment `decision === 'DENIED'`, or `error === 'AUTHORITY_REQUIRED'`). A capability that
  answers and then reports its own failure is not a refusal, a successful call returns null, and
  a key the bus did not send stays null. Nothing is invented.
- `call()` returns `{ ...unwrapBusResult(envelope), gate: gateRefusal(envelope) }`. The
  `unwrapBusResult` contract is unchanged because `src/harness/write-path.mjs` depends on it.
- Every call record gains `gate`, and every projected entry gains `refusal` - the first refused
  call's verdict, or null when the bus refused nothing.

Measured on the real bus:

| run | workspace entry `error` | `refusal` |
|---|---|---|
| undeclared actor | `PROJECT_NOT_ASSIGNED` | `refused_by: assignment`, `actor: unassigned`, `live_owner: minimax`, `assignment_status: ACTIVE`, `tier: content-read`, `detail: owned by minimax` |
| declared `minimax` | `null` | `null` |

The git, process, resource, terminal and session sources carried `refusal: null` in both runs,
so the field discriminates instead of always being present.

Verification: `node --check` on both changed files. `tests/phase4-own-computer-contract.test.mjs`
16/16 (was 14/14) - case 15 locks the refusal verdict and case 16 is the negative control that
nothing refused carries none. Full suite: 686 tests, 681 pass, 0 fail, 5 skipped.

Writes: the gate records every gated decision into the authority ledger
(`E:\CipherHome\state\evidence\authority.jsonl`) by design, so this work appended denial and
allow records there. Every capability used is class 0 and the bus writes a receipt only for
class >= 1, so no receipt and no other production state was written. The scratch probes lived in
the session workspace and were deleted.

## 16. The checkpointed write path, proven against the real bus (2026-12-03)

Previously unproven: every earlier exercise of `src/harness/write-path.mjs` used a fake bus, and
running it against the live bus would have written class-1 receipts into the production ledger.
The un-attempted option was an isolated run. This is that run.

Isolation: the probe process set `CIPHER_HOME` and `CIPHER_MISSION_ROOT` to a scratch directory
BEFORE importing any product module, so the authority ledger, the evidence ledger and every
Cipher state file landed in the scratch home. `homePath()` resolves the home at CALL time and
re-runs the home guard, so the redirection held for every capability. Production
`E:\CipherHome` was neither read nor written: its newest `state/receipts` file is dated
2026-10-25.

The gate routed the run as an authorised isolated root: `projectForPath(target)` is null, the
target is inside the Cipher home, and `checkCapability` therefore returns `NOT_GATED` with
'authorized isolated root (CipherHome); Authority still applies'. Authority still applied -
every class-1 action carries `via: explicit_approval` in its receipt.

Measured, through `bus.invoke` and `bus.invokeOperatorApproved`:

| step | result |
|---|---|
| scope | `ok: true`, one file, one named test, cwd inside the roots |
| before | `962f85a27854336f3286ad54b49321f62525043b5f3508b2ecc887fdd6e7550e`, 8 bytes |
| checkpoint | `checkpoint-faa64dbc-e473-4d62-9019-2dd8ba9e14e8.bak`, sha256 equal to `before`, 8 bytes |
| after | `0098f96140c248fd6a883f81462b580c115899997fd82badc1486aab9f76c5d8`, 7 bytes |
| named test | `terminal_execute`, exit_code 0, `pass 1`, `fail 0`, 123.988 ms |
| receipt state | `COMPLETE`, `ok: true` |
| restore | `RESTORED`, file back to `ORIGINAL` |

Evidence in the isolated ledgers: 4 `action_receipt` records - `fs_write` (checkpoint),
`fs_write` (target), `terminal_execute` (named test, 5,306 ms), `fs_write` (restore) - each
class 1, `ok: true`, `via: explicit_approval`, `assignment: null` because the gate did not gate
them. 9 authority decision records. The auto-receipt is a ledger entry; only `missionReceipt`
writes the JSON copies under `state/receipts`, so an empty receipts directory is correct here,
not a failure.

NOT VERIFIED: the write path was not exercised against a REGISTERED project. In this run the
gate returned `NOT_GATED`, so the assignment-verdict branch of a class-1 receipt was not
exercised, and no file under `E:\pc-manager` was written. The checkpointed write path is proven
as a mechanism, not as an authorised mutation of an owned project.

The scratch home and the probe were deleted.

## 17. The seam binds the own-computer context (2026-12-03)

The audit of 2026-12-03 recorded that the own-computer contract was "declared nowhere in the
product": `defaultServiceContract()` declared exactly one hardcoded `session` source and
`runMission` built one `session` fetcher, so a mission's context projection never carried the
machine. The six own-computer sources existed only in a standalone probe.

Reading the kernel settled what was actually missing. `kernel.runMission` projects the contract on
EVERY step and hands the whole projection to `provider.next({ projection })`, so a model already
receives whatever the contract declares. The missing pieces were the declaration and the fetchers -
nothing else - and `context_observe`'s result shape did not need to change, so no evidence schema
moved.

`src/harness/service.mjs`:

- `createHarnessService({ ownComputer })` is the new, optional seam input: `{ bus, root, paths,
  namedFiles, repo, grant }`. An option without a bus throws `OWN_COMPUTER_BUS_REQUIRED` at
  construction rather than silently projecting nothing.
- With the option present the contract IS `buildOwnComputerContract(...)`, declared once in the
  module that owns it. Without it the seam is byte-for-byte what it was, so no existing caller
  changes behaviour.
- `runMission` builds the real fetchers, so every read goes through `bus.invoke()` and the
  assignment gate, the Authority gate and the receipt ledger all still apply. The seam opens no
  second door into the machine.
- A mission whose execution is not `local` is refused with `OWN_COMPUTER_REQUIRES_LOCAL_EXECUTION`
  before the mission is registered and before a single bus call is made. The own-computer context
  is a local instrument and must never be handed to a remote-execution mission.

Measured against the REAL workstation bus in an isolated `CIPHER_HOME`, with a recording provider:

- `mission.ok true`; the provider received 4 projections (one per step); `omitted: []`.
- All six sources projected with `error: null` and `refusal: null` - workspace (`fs_read`), git
  (`git_status`), process (`process_inspect`), resource (`device_state`), terminal
  (`NO_BUS_CAPABILITY_FOR_TERMINAL_HISTORY`) and session.
- Workspace listing `kind: directory`, 21 entries, `truncated: false`; `AGENT_NOTES.md` read at
  107,096 bytes, SHA-256 prefix `26cdcd32197d`; git branch `feature/plum-circuit-r5-hands`.

Production `E:\CipherHome` was not written: the run redirected the home to a scratch directory
before importing any product module, and the scratch tree was deleted.

Verification: `node --check` on both files. `tests/harness-own-computer-binding.test.mjs` 4/4 (new)
- the binding, the unchanged default, the remote refusal with zero bus calls, and the construction
failure. Full suite: 690 tests, 685 pass, 0 fail, 5 skipped.

NOT DONE, and deliberately: `file_write` is still bound to `SERVICE_FILE_WRITE_NOT_BOUND`. The
checkpointed write path is proven (section 16), but binding a live write capability into the seam
replaces an explicit refusal with a real mutation surface, and that decision belongs to the
operator.

## 18. Delegation lineage: a subtask could not be traced to its parent (2026-12-03)

The goal requires delegation to work both ways WITH LINEAGE. The seam ran delegation in both
directions and the parity gate proved one schema and one counterpart resolution, but a delegation
receipt carried only `from.tier`, `from.model`, `from.kind` and `from.specialist`. Nothing linked a
delegated subtask to the mission or the run that issued it, so a receipt could not be attributed to
anything. `runMission` already held both ids at the point of delegation and dropped them.

Correction, in `src/harness/service.mjs`:

- `delegate()` carries `from.mission_id` and `from.run_id` into the receipt. A direct `delegate()`
  call has no parent and records `null` rather than inventing one.
- The `runMission` delegation loop passes the parent's `missionId` and `run.run_id`.

The receipt therefore names the delegating mission and run and still carries the CHILD run as its
`evidence`, so the chain parent mission -> delegation receipt -> child run is complete in one
record. No top-level receipt key changed, so the both-directions key-equality assertion still
holds.

Verification: `node --check` on both files. `tests/cloud-delegation-parity.test.mjs` 11/11 (was
10/10) - the new case asserts `receipt.from.mission_id === result.run.mission_id`,
`receipt.from.run_id === result.run.run_id`, that the receipt carries the child run as evidence,
and that the child is a different mission from the parent. Full suite: 691 tests, 686 pass, 0
fail, 5 skipped.

NOT VERIFIED: the audit of 2026-12-03 recorded 0 persisted delegation tasks and 0 routes in the
live product. Lineage is proven at the seam against the route layer, not against a persisted
delegation history in a live Cipher home.

## 19. The skills manual listing was dead (2026-12-03)

The goal requires skills to persist explicitly. `src/workshop/resolver.mjs` decides which operating
manuals exist: `listManuals()` maps each directory under `skills/cipher-workshop` to its `SKILL.md`
path and then filters those paths with a callback that reads `d.name`. `d` is the dirent parameter
of the PREVIOUS callback, so it is out of scope. Every call with at least one manual directory threw
`ReferenceError: d is not defined`, and the bare `catch` in the function returned `[]`.

Measured against the real module with cwd `E:\pc-manager`, before the fix: `listManuals()` returned
`[]` while `skills/cipher-workshop` held 7 directories and all 7 contained a `SKILL.md` (adb, ffmpeg,
git, npm, playwright, powershell, telemetry). The same expression shape, run in isolation, threw
`ReferenceError: d is not defined`. Consequence: `GET /api/workshop/manuals` always answered
`available_manuals: []`, and `src/ui/circuit/app.js` falls back to that list, so the surface could
not separate a declared manual from one that exists on disk. `src/workshop/registry.mjs` declares 18
distinct manual paths and 11 of them have no file (cargo, cmake, curl, data, debugging, gh, msbuild,
node, power, python, typescript); that gap was invisible for the same reason.

Correction (commit `dadd635`): the existence check runs on the dirent, before the map. The returned
shape and the fail-closed `catch` are unchanged. The same probe after the fix returns all 7 paths.

Verification: `node --check` on both files. `tests/workshop-manuals.test.mjs` 4/4 (new) - disk truth
recomputed independently inside the test, a directory without a `SKILL.md` is not listed, a missing
manuals root fails closed with an empty list, and a declared manual stays declared while only the
available list reflects the disk. Full suite: 695 tests, 690 pass, 0 fail, 5 skipped.

NOT DONE: the 11 missing manuals are content, not code. Writing them, or dropping the pointers, is
a product decision.

## 20. Memory persists across a process boundary (2026-12-03)

The goal requires memory to persist explicitly. Proven in an isolated home (`CIPHER_HOME` and
`CIPHER_MISSION_ROOT` redirected to a scratch directory before any product import), across two
separate node processes:

- Process A (pid 10708) wrote a note, an evidence-backed fact (`assertFact`) and a sensory
  observation, superseded the note with the fact, and ran the mirror sync
  (`appended: 3, rejected: 0, mirrored_total: 3`).
- Process B (pid 10552) read the same store: the same three ids, the same per-form counts
  (`working: 3, sensory: 1`), the note folded with `contradicted_by: [<fact id>]`, and retrieval
  returned the fact and the observation fresh and the note as `_stale: superseded`.
- File digests were identical in both processes (`working.jsonl` `d7e67449ba288983`, `sensory.jsonl`
  `95f96a19fdb36f3e`): reading does not rewrite the store.
- The mirror survived as well: `status()` in process B reported `events: 3, active: 3, mirrored: 3`,
  and bounded recall returned all three events with the right kinds (`verified_solution` for the
  evidence-backed fact, `decision` for the note, `observation` for the sensory record).

Production `E:\CipherHome\memory` was not written: all four file digests and mtimes were identical
before and after the run (`self.jsonl` `547d2c4e2dd6f05e` at 2026-12-03T19:44:25.455Z, `working.jsonl`
`b12b98badb1b1457`, `device.jsonl` `ba2305c85aa4a48f`, `operator.jsonl` `d2b3e4b90199f6fe`). The
scratch tree was deleted afterwards.

LABEL: library-level proof of the store and the adapter. It is NOT a proof of the HTTP route or of
the operator-approved `helix_sync` capability.

## 21. The "learning loop has no substrate" finding is corrected (2026-12-03)

`docs/audit/2026-12-03-full-project-audit.md` section 3 item 4 states: "The learning loop has no
substrate. The RESOURCES panel reads 0 long-term memory nodes and TOTAL 0. Goal Phase 5 has nothing
to build on."

Measured read-only against the production home on 2026-12-03:

- Tier-A memory: 534 folded records (`self` 335, `working` 116, `device` 81, `operator` 2);
  `relationship` and `sensory` are empty.
- The long-term mirror the panel reads (`memory\helix\events.jsonl`, 288,348 bytes): `events: 534`,
  `active: 108`, `superseded: 426`, `mirrored_memories: 534`, `last_sync: 2026-12-03T19:44:25.687Z`.
- Bounded recall on `project owner assignment` returned 32 hits and selected 2 inside a 400-token
  budget (198 tokens estimated).

The substrate exists and the mirror is populated. The `0` in that capture is not explained by an
empty store: the same capture records `05 STORAGE` UNAVAILABLE, `00B EXECUTION TIMELINE` UNAVAILABLE
and READ_FAILED on all four Covert routes, which is what an offline capture with no daemon looks
like. The correct statement is that the panel reading was never exercised against a running daemon,
and the substrate claim was an inference from that capture rather than a measurement.

## 22. Production ledger integrity: three zero-filled lines (2026-12-03)

A bounded read-only scan of 12 files in `E:\CipherHome` (`memory/**`, `state/*.jsonl`,
`state/evidence/ledger.jsonl`) found NUL runs in three append-only ledgers, one line each; the other
9 files are clean.

| File | Bytes | NUL bytes | Longest NUL run | Lines affected |
|---|---|---|---|---|
| memory\self.jsonl | 173,704 | 470 | 470 | 1 |
| memory\helix\events.jsonl | 288,348 | 342 | 342 | 1 |
| state\evidence\ledger.jsonl | 550,431 | 148 | 148 | 1 |

`src/store.mjs` `readJsonl` skips any line that fails `JSON.parse` (`catch { /* skip malformed
line */ }`), so each affected line is invisible to every reader. In `self.jsonl` the line at index
236 is 939 bytes: it does not start with `{`, carries one `{"memory_id"` marker at offset 470,
contains no control character other than NUL, and its suffix from that marker parses as a complete
record. The lines before and after it parse. One stored memory record is therefore intact but
preceded by 470 NUL bytes, and at least one evidence-ledger record is in the same state.

This is a zero-filled region on the volume, not an application write bug: `appendJsonl` writes
`JSON.stringify(obj)` plus a newline, which cannot emit a NUL. E: already carries recorded media
errors and is named in the full-project audit as the only irreversible risk. This is a concrete
instance of that risk inside the memory and evidence ledgers.

NOT DONE, and deliberately: nothing was repaired. Rewriting a live owner ledger on a volume with
recorded media errors is a data mutation and a filesystem concern, and no filesystem repair is
authorised. The records are recoverable because the valid suffix parses, so the repair is mechanical
once the operator authorises it. Two zero-byte leftovers from interrupted atomic writes also sit in
`memory\helix` (`state.json.16468.1794579881595.tmp`, `state.json.29088.1795440224895.tmp`); they are
never read and were left alone.

## 23. Memory is reversible only by supersession (2026-12-03)

Measured against the module, the routes and the UI, not inferred:

- Explicit persistence: `addMemory` appends to `<home>/memory/<form>.jsonl`. It is reached from
  `POST /api/memory`, from the `memory_add` capability on the workstation bus, and from three direct
  call sites in `src/router.mjs`.
- Reversibility: `supersede(oldId, newId)` appends a tombstone carrying `contradicted_by`. A search of
  `src` and `src/ui` for a delete, remove, erase, purge, forget or retract path on memory returns
  nothing, and `/api/memory` answers GET and add only. A wrong memory can be replaced but never
  removed from retrieval; retrieval demotes a superseded record (score x0.25) instead of excluding
  it.
- `owner_editable: true` is written on every record and read by nothing. The product advertises an
  owner edit surface that does not exist.
- `retrieval_count` and `last_retrieved` are never persisted: `retrieve()` increments them on the
  returned projection only, so every stored record keeps `retrieval_count: 0` and
  `last_retrieved: null`. Making them real would turn a read into a write.
- The lesson ledger states the same law for itself (`src/delegation/memory-lessons.mjs`, law 2:
  append-only, a wrong lesson is superseded and keeps its history).

The goal asks for memory that persists explicitly AND reversibly. Explicit persistence is proven
(section 20). Reversibility exists only as supersession. Whether memory also gains a retraction path,
and whether retraction hides a record or erases its bytes, is an operator decision because it
changes what the product may do to the owner data. No retraction path was added.


## 24. Memory retraction: a tombstone that hides the record and keeps its bytes (2026-12-03)

Operator decision of 2026-12-03: memory gains a retraction path, implemented as a tombstone. The
record is hidden from retrieval and from the Helix mirror, and its bytes stay in the ledger. This
corrects the closing sentence of section 23.

IMPLEMENTED and TESTED in commit 3f9f57d (5 files, +252/-13):

- `src/memory.mjs` `retract(memoryId, { form, reason, actor })` appends one tombstone record
  (`_tombstone: true`, `_retraction: true`, `retracted_at`, `retracted_reason`, `retracted_by`,
  `contradicted_by: []`). It returns `{ ok: true, form, memory_id, retracted_at }`, or
  `{ ok: false, error: 'NOT_FOUND' }` for an unknown id and `'MEMORY_ID_REQUIRED'` when no id is
  given. An unknown id writes nothing.
- `memoryObject` now carries `retracted`, `retracted_at`, `retracted_reason` and `retracted_by`.
  `isStale` returns `{ stale: true, reason: 'retracted' }`. `fold()` treats a retraction as
  terminal, so a later supersede cannot resurrect a withdrawn record, and `retrieve()` excludes
  retracted records instead of demoting them.
- `src/memory/helix-adapter.mjs`: every event carries `memory_id`; `sync()` skips retracted records
  and reports `skipped_retracted`; `retractedMatcher()` hides events by `memory_id` and falls back
  to an exact payload match for events mirrored before `memory_id` existed; `recall()` filters
  through it and `status()` reports `hidden_retracted`.
- `src/server.mjs`: `POST /api/memory/retract` answers 200 on success, 404 `NOT_FOUND` for an
  unknown id and 400 otherwise.
- `tests/memory-retraction.test.mjs`, 6 cases: excluded from retrieval; bytes kept and the
  withdrawal reported; terminal against a later supersede; an unknown id writes nothing; the mirror
  never recalls a retracted memory; skipped lines are reported while `memorySummary()` keeps one
  key per form.

NOT SERVED: the production daemon on 127.0.0.1:8741 runs the previous build, so this route is in
the repository and proven by tests but not reachable until that process is restarted. A production
restart is not authorised.

## 25. Unreadable ledger lines are now reported (2026-12-03)

Operator decision of 2026-12-03: memory reads report the lines they skip. Before this change
`readJsonl` dropped any line that failed `JSON.parse` silently, which is how the zero-filled lines
of section 22 could sit in three ledgers without any signal.

- `src/store.mjs` gains `readJsonlReport(file, limit)`, returning `{ records, skipped, missing }`
  where each skipped entry is `{ index, bytes }` with an absolute non-empty-line index. `readJsonl`
  delegates to it and keeps its array contract for all 17 call sites.
- `src/memory.mjs` gains `memorySkips({ limit = 50 })`, returning `{ total, by_form, lines }`.
- `memorySummary()` is deliberately unchanged: `scripts/s3-regression.mjs:149` asserts
  `Object.keys(memorySummary()).length === memory.FORMS.length`.
- `src/server.mjs`: `/api/status` gains `memory_skipped` and `GET /api/memory` gains `skipped`.

Measured after the repair of section 27: `memorySkips()` total 0 across all six forms.

## 26. The registry no longer declares manuals that do not exist (2026-12-03)

Operator decision of 2026-12-03: drop the 11 dangling manual pointers rather than write the
manuals.

Before: `src/workshop/registry.mjs` declared 18 distinct manual paths, 7 of them present on disk
and 11 missing (cargo, cmake, curl, data, debugging, gh, msbuild, node, power, python, typescript).

Commit 42e4e48 (2 files, +27/-18) replaced 18 `manual:` lines across those 11 names with
`manual: null` (gh 1, node 1, python 4, cargo 2, msbuild 1, cmake 2, curl 1, power 1, debugging 2,
typescript 2, data 1). The file now holds 26 `manual: null` lines, and the only remaining pointers
are the seven manuals that exist. `null` was chosen over deleting the property to match the
registry's existing style and the UI's existing NO MANUAL rendering.

`tests/workshop-manuals.test.mjs` gained the invariant that the registry source declares no manual
without a file, and passes 5 of 5.

Follow-up commit 4c527dc removes the blank line that commit 42e4e48 left at end of that test file.
The whitespace gate reported `new blank line at EOF` and exited 2 before that commit ran, and the
commit landed anyway. The correction is a follow-up commit, not an amend.

## 27. The three zero-filled ledger lines were repaired in place (2026-12-03)

Operator decision of 2026-12-03: repair all three zero-filled ledger lines, backups first. This
corrects section 22, which recorded that nothing was repaired.

Pre-flight found the production daemon live, so the first plan was abandoned before it ran. Port
8741 is owned by node pid 11208 running `main.mjs`; `E:\CipherHome\state\cipher.pid` names 11208
and that process is alive. A second node process (pid 16732) runs `server.mjs`, pids 6240 and
18336 run `main.mjs`, and port 8788 is listening (pid 2336). The three ledgers had not been written
since 13:44:24-13:44:25 local. A rename-based rewrite could have lost an append that arrived
mid-write, so it was never executed and nothing was written.

Method actually used, safe under a live appender: the NUL prefix of the affected line becomes
spaces, the file length is unchanged, there is no rename and no truncation, a digest
compare-and-swap pre-check aborts if the file changed after it was read, and the write goes through
`fs.openSync(file, 'r+')` plus `fs.writeSync(fd, out, 0, out.length, 0)`. An append that arrives
during the write survives because the tail is never rewritten.

| File | Line | NUL prefix | Line bytes | Records | Bytes |
|---|---|---|---|---|---|
| memory\self.jsonl | 236 | 470 | 939 | 335 -> 336 | 173,704 -> 173,704 |
| memory\helix\events.jsonl | 352 | 342 | 683 | 534 -> 535 | 288,348 -> 288,348 |
| state\evidence\ledger.jsonl | 1243 | 148 | 295 | 1749 -> 1750 | 550,431 -> 550,431 |

| File | SHA-256 before | SHA-256 after |
|---|---|---|
| memory\self.jsonl | 547d2c4e2dd6f05eb51ca189e73f07fd58ac3b97f6e34946d1f1e994ac630bb5 | b5bb95d2d06c1bab00d3c4e9fae368c6e90dcd49375c424ea7d10d8bc7f132ab |
| memory\helix\events.jsonl | 7a163c665e53631948402928ace91e628dfa65e3e571ee19b5d6da3c6fd226fe | e29241d737d72f805c9b3bbe4ca9b7c80976bbdfc12c20a6dc9cddb46a06835f |
| state\evidence\ledger.jsonl | 72113c0ae5856795eb04aac01ce4afa8c6a31e7a7b5c2b14630ea018f429f07f | d5a5e6c3710437148f014352bd0f9d3fb1ab3ac3bedac527a08fbc7d8d815aa5 |

For all three files: `untouched_lines_identical: true`, `unhandled: []`, and both backup digests
verified against the originals.

Backups, taken before any write, on two volumes:

- `E:\CipherHome\state\ledger-backup-20261203\{self.jsonl,events.jsonl,ledger.jsonl}`
- `C:\Users\Grey_\AppData\Local\NomadicLabs\cipher-ledger-backup\20261203\{self.jsonl,events.jsonl,ledger.jsonl}`

The C: location is deliberately outside every OneDrive-synced folder: copying private memory
content into a synced folder would be egress.

Verified through the product reader after the repair:

- `memorySkips()` total 0 across all six forms.
- `memorySummary()`: self 336, operator 2, relationship 0, working 116, device 81, sensory 0.
- Helix `status()`: events 535, active 108, superseded 427, mirrored 534, hidden_retracted 0,
  last_sync 2026-12-03T19:44:25.687Z.
- Evidence ledger: 1750 records, 0 skipped.

Residual, cosmetic: the three repaired lines keep 470, 342 and 148 leading spaces. Removing them
needs a full rewrite, which is unsafe while the daemon is live; every reader tolerates leading
whitespace, which is why the reader above reports 0 skipped lines. The two zero-byte
`state.json.*.tmp` files in `memory\helix` were not touched.

## 28. Repository integrity, the live daemon and the suite (2026-12-03)

Read-only checks:

- `git fsck --no-progress --no-dangling` exited 0 with zero output in 14,730 ms across 5,871 packed
  and 148 loose objects.
- `git count-objects -v` reports three garbage files in `.git\objects`: `tmp_obj_yiFeef` 48 bytes
  (2026-11-07 09:53:24), `tmp_obj_3GSiOX` 1,182 bytes (2026-10-26 18:36:49) and `tmp_obj_Gf0N9h`
  1,200 bytes (2026-11-01 00:13:17). They are interrupted object writes, inert to git, and were
  left alone because deletion is not authorised.
- E: reports HealthStatus Healthy, size 878,859,776,000 bytes, 35,342,467,072 bytes free. The
  earlier audit recorded 21.5 GB free, so free space has grown.
- The Worker Mesh assignment for pc-manager states that a production restart of the 8741 daemon is
  NOT authorised by the current operator directive, and the daemon still serves the previous build.

Full suite on the committed tree: 702 tests, 697 pass, 0 fail, 5 skipped, 0 todo, 215,410.4957 ms.
The same figures were measured after the code changes of sections 24 to 26 and again after the
whitespace follow-up, so that follow-up changed nothing but the end of one test file.

## 29. The retraction route proven over real HTTP, and the live daemon bounded (2026-12-03)

When sections 24 and 25 were written, no test exercised `POST /api/memory/retract` over HTTP: a
search of `tests/` for the route returned no file. The library behaviour was proven and the route
was not. Both are closed now.

MEASURED over real HTTP in an isolated home, using the harness shape the suite already uses
(`CIPHER_HOME` set before import, `createServer({ access })`, `server.listen(0, '127.0.0.1')`, a
synthetic 64-hex bearer, no engine contact, no production home):

| Call | Result |
|---|---|
| POST /api/memory (add) | 200, memory_id present, 1 ledger line |
| GET /api/memory?form=working | 200, count 1, `skipped` present, total 0 |
| GET /api/memory?q=probe and q=retract | 200, count 1, record present |
| POST /api/memory/retract (valid id) | 200, ok true, form working, id matches, retracted_at present |
| GET /api/memory?q=probe and q=retract | 200, count 0, record absent |
| POST /api/memory/retract (unknown id) | 404 NOT_FOUND |
| POST /api/memory/retract (no id) | 400 MEMORY_ID_REQUIRED |
| POST /api/memory/retract (no bearer) | 401 |
| ledger after the retraction | 2 lines, original bytes present, tombstone present |

The owner list still returns the withdrawn record with `retracted: true`; retrieval does not.
That is the current contract: a withdrawal is visible to the owner and invisible to every prompt.

`tests/memory-retract-route.test.mjs` now locks the route in 5 cases, 5 passing:
withdrawal leaves retrieval and keeps its bytes; an unknown id answers 404 and writes nothing; a
missing id answers 400; the route is behind the auth gate; memory reads report the lines they skip.

Live daemon, measured while this was written: pid 11208 started 2026-12-03 13:44:12 local, before
every commit in sections 24 to 27. `GET /api/health` and `GET /api/status` answer 401 without
credentials. No Windows service and no scheduled task launches it, its service log holds no entry
path, and its command line carries a relative entry path (`main.mjs`) in three tokens, so its
working directory cannot be read from the command line. A restart is therefore not proven to load
this branch, and it is not authorised.

Full suite with the route test above included: 707 tests, 702 pass, 0 fail, 5 skipped, 0 todo,
237,503.0442 ms. No source file has changed since that run.

Operator decision of 2026-12-03: leave the 8741 daemon alone for now. Nothing was stopped or
started; the retraction route, the skip reporting and the registry change stay proven in the
repository and in tests until a deployment is chosen.
