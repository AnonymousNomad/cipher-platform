# Engine, model serving, roster / registry / certification — audit 2026-12-23

Read-only audit of E:\pc-manager (main = 7ad176c, feature/plum-circuit-r5-hands). Every finding carries a file reference.

## Goal item status

**What gates a SWAP** — roster id known, arch in `ADMITTED_ARCHITECTURES`, then `verifyArtifactIdentity`: file exists, size == `tier.bytes`, full SHA-256 against the pin (streamed, timeout-scaled). Chain: `src/models/roster.mjs:334-342` (admitTier) → `src/models/swap.mjs:80` → selection persisted `swap.mjs:90-98` → `reloadEngine` `swap.mjs:104` → `applyBinding` `supervisor.mjs:159` → `startEngine` model-known check `supervisor.mjs:648-676`. **No certification-record check anywhere on this path.**

**What gates an ANSWER** — `src/router.mjs:1140` `providerGate()` → `certified-gate.mjs` `verifyCertifiedEngine`: bearer token; `engine.build_id === CERTIFIED_BUILD_ID` (`certified-gate.mjs:154`, r8 build); loaded model digest from `/v1/models.loaded` must equal the resident pin `f9dbbe3b…` OR a digest in `certifiedDigests()` (`certified-gate.mjs:171-201` → `certification.mjs:81-93`, verdict must be `CERTIFIED`); listener PID → exe path → binary SHA-256 (`certified-gate.mjs:214-255`). Harness path repeats the same gate per step (`src/harness/local-provider.mjs:267-278`). Refusal is returned before `residentWithDelegation` (`router.mjs:1151-1195`).

Verdict: an uncertified tier **cannot answer through Cipher's turn path** (it fails MODEL_HASH_MISMATCH), so this is not a BLOCKER. It is a HIGH gap: the swap is admitted, the engine loads and serves it on 8788, the selection is persisted, and only the next turn refuses — the swap itself never consults the certification record.

- HIGH · src/models/roster.mjs:334-342 + src/models/swap.mjs:80,104 · `admitTier`/`swapToTier` never read the certification record (`certificationFor` has zero callers); a ROSTER tier with no CERTIFIED digest is admitted, loaded and persisted, then every turn fails MODEL_HASH_MISMATCH · fix: refuse the swap up front when the verified digest is not in `certifiedDigests()`.
- MEDIUM · src/models/swap.mjs:147-149 and src/models/roster.mjs:361-363 · the swap response `verification` and rosterView fallback use static roster flags (`tier.measured`, `tier.certified`) when no record exists, so a record-less tier could display MEASURED · fix: derive the label only from `readCertificationRecord()`, as the comment at `roster.mjs:348-350` claims.
- MEDIUM · E:\CipherHome\state\model-certifications.json (tiers.cipher-forge) · the store still pins removed tier `cipher-forge` (13c16f42…, CERTIFIED 4/4 2026-11-17; file deleted D178 per `roster.mjs` MODEL_BRIEFS), and `certifiedDigests()` (`certification.mjs:81-93`) would still accept those bytes · fix: revoke/remove the record and require the digest to belong to a current ROSTER tier.
- LOW · src/engine/certified-gate.mjs:286-297 · verdict cached 30 s and a swap/reload never calls `resetCertifiedEngineGate()`; a pre-swap CERTIFIED verdict can outlive the swap window · fix: reset the cache in `reloadEngine`.

## Certification rule

- HIGH · scripts/certify-tier.mjs:221-224 · the code writes the pin at `passed >= 3` ("Three of four is the bar"); README.md:192,202 and docs/HANDOFF_FOR_M4.md:94,104 state 4/4, and `roster.mjs:232,262` notes say 4/4 · the code is authoritative, so the real bar is 3/4 (all six current records happen to be 4/4) · fix: change to `passed === results.length` or correct every document to 3/4.
- MEDIUM · src/models/certification.mjs:55-78 · `recordCertification` enforces no pass count and accepts any `probes`/verdict, so any caller can pin a tier · fix: validate the probe bar inside the recorder.
- LOW · src/models/certification.mjs:96-114 · `certificationFor` and `allCertifications` are exported but unused in src/scripts · fix: use them or delete.

## Table drift

- MEDIUM · src/models/roster.mjs:186-187 (nemotron) and 222-223 (glm) · `certified: false` plus "Role battery NOT YET RUN" / "battery pending" contradict the certification record (both CERTIFIED 4/4 on 2026-12-23) and registry.mjs:366 (nemotron CERTIFIED) · fix: set flags/notes from the record.
- MEDIUM · src/models/registry.mjs:401 (glm) · runtime_scope ends at "LOADED READY… earlier ngl 23/ctx 2048 passed 4/4" and never states the shipped ngl 22/ctx 4096 placement is CERTIFIED 4/4 (record 2026-12-23T08:03Z) · fix: append the current certification.
- MEDIUM · src/models/registry.mjs:57-68 (cipher-omni) + README.md:202 + HANDOFF_FOR_M4.md:94 · docs claim all five tiers are "certified 4/4 on the r8 engine"; cipher-omni's record is dated 2026-11-20, r7 isolated binary, CPU placement ngl 0 (`roster.mjs:147,149`; placement_status says ngl 99/ctx 8192 is unmeasured; registry still says R7) · fix: state engine/placement of the record or re-certify on r8 at the shipped placement.
- MEDIUM · README.md:15 · "Four model tiers are certified on the r8 engine" contradicts README.md:190-192 ("five certified tiers") and the record (five roster tiers + stale cipher-forge) · fix: five.
- LOW · README.md:15,246 · "1,744 / 1,744" tests vs verified 1,766/1,766 · fix: update count.
- LOW · src/models/roster.mjs:5,13-17 · header still says "WHY THREE, AND WHY THESE THREE" with CIPHER DEEP/FORGE and calls the engine R7 · fix: rewrite header for five tiers/r8.
- LOW · src/models/roster.mjs MODEL_BRIEFS (nemotron, glm, gemma4-26b-a4b) · three briefs are now dead (CONSIDERED filters roster ids) and gemma4-26b-a4b's says "superseded by the uncensored 26B", contradicting its certified deep-tier status · fix: delete the three briefs.
- LOW · src/models/roster.mjs:166,174,185 vs evidence/r8b-bolt-ngl40.json · nemotron labelled UD-Q4_K_XL while the engine metadata reports "Q5_K - Medium" · fix: record the engine-reported file_type beside the filename label.
- LOW · src/models/seats.mjs:124-144,170-183 · 2026-12-04 SEATS still list `deep-split` (cipher-deep, registry artifact_status DECLARED_ARTIFACT_MISSING_DO_NOT_SERVE) and `forge-split` (cipher-forge, file deleted D178) as seats · fix: drop or refuse seats whose registry artifact_status says DO_NOT_SERVE.

## Verified working

- Turn-path gate is real and honest: `router.mjs:1140-1195` refuses before any resident call; incomplete identity checks are their own class (PROBE_TIMEOUT / LISTENER_LOOKUP_INCOMPLETE, `certified-gate.mjs:138-145,208-231`).
- Swap preserves ownership: `reloadEngine` re-adopts only an owned record and refuses to kill unowned engines (`supervisor.mjs:1191-1260, 536-580`); binding and persisted selection are rolled back on refusal (`swap.mjs:117-140`; `supervisor.mjs:1207-1222`).
- `applyBinding` handles the placement contract: empty `cpu_tensor` clears the pin, tri-state `swa_full`, batch/ubatch passed explicitly and re-synced into state (`supervisor.mjs:159-216`); all ROSTER placement keys are consumed (`swap.mjs:104-120`).
- `artifact-identity.mjs:29-34,199-214`: timeout scales with size (4 MiB/s floor, 60 min cap), persistent cache keyed on size+mtime+1 MiB head/tail sample, timeout reported as IDENTITY_UNVERIFIED_TIMEOUT, never a pass.
- `startEngine` refuses an unknown model (`supervisor.mjs:675`) and a missing artifact.
- `ADMITTED_ARCHITECTURES` (`roster.mjs:76`) includes gemma4, lfm3, deepseek2, qwen35, qwen2, qwen4exp, inkling2_loop.
- `seats.mjs` is NOT dead: used by `server.mjs:329` (`/api/seats`), `seat-router.mjs`, `seat-launcher.mjs`, `seat-client.mjs`, `delegation/local-helper.mjs:4-6`.
- No TODO/FIXME/XXX/HACK in `src/engine`.

## Broken

- MEDIUM · scripts/gguf-placement-calc.mjs · the script named in the audit brief does not exist in `E:\pc-manager\scripts` (only `gguf-info.mjs`, `gguf-attention-facts.mjs`, `inspect-gguf.mjs`); the placement calculator exists only at `E:\cipher-platform\scratch\placement-wide.mjs` (out of repo) · fix: add it to the repo or fix references.
- MEDIUM · src/engine/supervisor.mjs:175-176 · `applyBinding` requires `n > 0` for `n_gpu_layers`/`threads`, so a CPU-placement tier (`n_gpu_layers: 0`) can never set its binding and silently inherits the previous tier's 99 · fix: accept `n >= 0`.
- LOW · src/engine/certified-gate.mjs:44-57 · `sha256File` hashes only the first 64 MiB of the listener exe; a modified tail is not hashed (and a >64 MiB exe would always mismatch) · fix: hash the whole file with a bounded timeout.
- LOW · src/engine/supervisor.mjs:648-656 · `rosterKnowsModel` checks `MODEL_REGISTRY` (all historical records) + existence, not the selectable ROSTER, so a removed-but-registered artifact would pass the start gate if a binding ever named it · fix: check ROSTER/admitted tiers.

## Half-wired or left behind

- MEDIUM · src/models/swap.mjs:90-98,117-140,156-190 · selection is persisted before the load and rolled back only when `reloadEngine` is refused; an admitted tier whose loader fails (OOM / RESOURCE_ADMISSION_REFUSED) leaves `selected_tier` on it and boot re-applies it (cached identity), so the daemon comes up on a tier whose gate refuses every turn · fix: roll back selection on failure-to-READY or keep a separate requested_tier.
- MEDIUM · src/models/roster.mjs:348-363 · the documented rule "verification label comes from the CERTIFICATION RECORD" has a static-flag fallback (see Goal item status) · fix: remove the fallback.
- LOW · src/models/swap.mjs:147-149 · swap response `tier.verification` is derived from static flags, not the record (duplicate of the goal-status finding; kept here as the UI-visible symptom).

## Stale claims

- README.md:15 "Four model tiers are certified"; README.md:190-192 and HANDOFF:94 "five certified tiers… signed off by the 4-probe battery" while code accepts 3/4; HANDOFF:104 "swappable only after a battery AND pinned digest" is not enforced at swap.
- roster.mjs:186-187,222-223 nemotron/glm "certified: false", "battery pending" vs CERTIFIED 4/4 records.
- roster.mjs:147,149 cipher-omni "NOT measured in a swap context, ctx 8192 at ngl 99 is unmeasured" vs README/HANDOFF listing it certified on r8 at ngl 99/ctx 8192.
- roster.mjs:5-17 "THE ROSTER - five" then "WHY THREE"; R7 engine references in roster.mjs:59-72 and registry R7-era runtime_scope for cipher/cipher-omni.
- MODEL_BRIEFS gemma4-26b-a4b "superseded by the uncensored 26B" while gemma4-26b-a4b is the certified deep tier.

## Traps for the executor

- TUI `/model` swap uses a 60 s HTTP timeout (`src/tui/commands.mjs:340`) while `admitTier` does a full SHA-256 on identity-cache miss (12.9 GB gemma4-26b-a4b measured 210.7 s; `identityTimeoutMs` allows up to ~52 min). A cold-cache swap from the terminal can print "swap refused" while the daemon continues and completes it — warm the cache or wait/check `/api/models`.
- Boot `applyPersistedSelection` uses `cachedOnly: true` (`swap.mjs:162`): with no matching persistent identity-cache entry (size+mtime+sample), the chosen tier is silently not applied and the resident `cipher` boots instead (`main.mjs:196-204` records the fallback).
- A failed load after an accepted swap leaves the wrong tier selected and persisted (no rollback) — swap back to `cipher` manually.
- batch/ubatch: supervisor defaults are 256/128 (`supervisor.mjs:114-115`); gemma4-26b-a4b needs 128/64 (`roster.mjs:249-251`) — a 26B tier without explicit batch/ubatch will OOM the 6 GB card.
- ctx: a real daemon chat turn needs ~2,000 prompt tokens; ctx 2048 failed CONTEXT_EXCEEDED on GLM (`roster.mjs:220`, HANDOFF §3/§6). Keep ctx >= 4096 for any tier expected to answer turns.
- Single engine, single flight: one process on 8788; swap kills then respawns and waits up to 30 s for the port (`supervisor.mjs:1240-1255`). Never run two swaps, two big loads, or the test suite during a turn/load.
- Deterministic load failures stop after 2 attempts (`supervisor.mjs:251-258,814-844`); RESOURCE_ADMISSION_REFUSED is deliberately not deterministic and retries with backoff (`supervisor.mjs:246-250`) — a big model that cannot fit right now will keep retrying until the RAM window opens.
- `certify-tier.mjs` requires the daemon up (`/api/session/start`, operator token, `/api/models/swap`, engine 8788 token), waits up to 12 min for the file_name to load, and needs the free-RAM window (~8.6 GB+ for 26B; ~530 s through the daemon swap). It swaps via the same ungated path — certificate is written only after probes pass (subject to the 3/4 bar above).
- `cipher-omni` shipped placement (ngl 99/ctx 8192) is unmeasured; its measured numbers are ngl 0 CPU and 50.89 tok/s beside the resident at ctx 4096 (`roster.mjs:147,149`).
- Raw `POST /v1/chat` on 8788 with the engine bearer token bypasses the Cipher gate entirely (certify-tier relies on this); only Cipher's router/harness paths are gated.
- Engine binary identity is checked on the live listener each turn (cached 30 s); a build-id change or exe swap mid-session produces BUILD_ID_MISMATCH / BINARY_HASH_MISMATCH, not a silent answer.
