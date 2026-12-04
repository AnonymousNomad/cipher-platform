# AGENT_NOTES - pc-manager (Cipher platform)

Persistence log for the Cipher platform (`E:\pc-manager`). Append-only.
Newest entries at the top of the RUNNING LOG. Timestamps `YYYY-MM-DD HH:MM`.
Actor identity recorded per entry. Companion record: the durable onboarding
packet at `E:\covert-engine-north-mini-code\records\CIPHER_PROJECT_INIT.md`.

> **START HERE:** `docs/CIPHER_MASTER_HANDOFF_20261126.md` is the consolidated
> index of the whole project - every component path, every law, every open item,
> the live evidence, and the boot recipe. Read it before touching anything.


## STATUS 2026-12-04 22:29Z (PHASE 0 CLOSED - THE SEAT-CHOICE CONTROL AND THE 2026-12-04 LANES ARE COMMITTED)

- **Two commits on `feature/plum-circuit-r5-hands`, each after a mesh
  `assignment_check(mode=mutate)` returned ALLOWED.** `6141351` is the seat-choice
  control increment (6 files, 1,154 insertions, 1 deletion). `c9f7b21` is the
  accumulated verified 2026-12-04 work (61 files, 9,507 insertions, 711 deletions,
  including the DSH surface removal).
- **The suite was re-run immediately before committing, not assumed:** 845 tests,
  840 pass, 0 fail, 5 skipped, 211,882 ms, exit 0.
- **Staged by explicit path, never blanket.** 61 paths were named; `artifacts/`
  (1,006 untracked files, 175.1 MB) and `.patched-b15/` (24 files, a copy of the
  Worker Mesh server source including `token.mjs`) were asserted absent from the
  index before the commit. The evidence tree stays on disk; each audit record
  carries its report path and SHA-256.
- **No secret entered either commit.** Every 64-hex value in the committed records
  is a labelled content hash; every credential-shaped match is a variable
  assignment, not a literal.
- **The mesh mode enum is `inspect` / `mutate`.** The earlier `mode: "check"` attempt
  was a wrong value, not a refusal. `covert-nightshift-integration` is ACTIVE to
  minimax, but its mission text still says do not reset, stash, clean, blanket-stage,
  commit or rewrite history - so Covert inspection is in lane and a Covert commit is
  a separate decision, to be checked at the moment.
- **Working tree after both commits:** 0 staged, 0 tracked modified, 0 untracked
  outside `artifacts/` and `.patched-b15/`.

## STATUS 2026-12-04 22:12Z (THE OPERATOR CAN NOW CHOOSE WHICH LOCAL MODEL ANSWERS A DELEGATED TURN)

- **The last gap in the "team of local models" ask is closed on the surface.** The Missions
  local-helper form built its payload without seat or job, so no surface let a person choose.
  There is now one control, "Which model answers": the resident by default, "best seat for a
  kind of work" (job), or a specific sidecar seat. Unconfigured seats are offered disabled with
  the reason; the production seat is never offered as a seat; the note says a seat's engine must
  already be running and that Cipher never substitutes another model.
- **Test first, watched fail.** 11 tests failed on a missing module, then 10 passed with the two
  wiring tests still red, then 12/12. One expectation of mine was wrong before implementation
  (an attribute is emitted by the module, not by deck.js) and was corrected, not worked around.
  Regression subset: 11 files, 123 tests, 0 fail.
- **Proven through the product's own entry point: PASS_SEAT_CONTROL, 40 checks, 40 true.** The
  deck was opened by the real /delegate command; a seat-named turn posted seat only and a
  job-routed turn posted job only; both COMPLETE on distill-cpu with the card reading "Answered
  by Cipher Forge distill (CPU sidecar)" and attribution independent_model true. Node-side
  requests were 7, all to the seat this proof started; 158 browser requests, all loopback;
  production pids unchanged; the seat was started and stopped by the product's own launcher.
- **Five defects in my instrument, each corrected before the verdict** - the first-run
  commissioning dialog blocking every click; two checks passing vacuously over an empty option
  list; reading the previous turn's card instead of the new one (a probe "settled" in 624 ms);
  a forced disabled option that clicked submit and posted a default resident turn the proof never
  intended; and a credential check that assumed every turn posts.
- **A useful accident:** that unintended default turn FAILED with LOCAL_ENGINE_NOT_CERTIFIED
  while the resident port was held - no seat was substituted, which is the law, measured.
- **MEASURED GAP, decision is the operator's:** the shipped desktop app (src/ui/desktop) has no
  delegation surface at all. The control lives on the deck, where delegation already lives; the
  desktop RUN surface is owner-accepted and was not edited.
- **Not proven:** the default resident choice was not driven end to end; one seat only
  (distill-cpu, CPU); a seat still cannot be started or stopped from the product, so a seat
  option only works when its engine is already running; no owner visual acceptance; no commit.
- **Changed:** new src/ui/local-helper-routing.js (5,371 bytes), src/ui/deck.js +12/-1, new
  tests/local-helper-seat-control.test.mjs (7,864 bytes), new scripts/prove-seat-control.mjs
  (29,425 bytes). Nothing staged, nothing committed.
- Artifact `artifacts/seat-control-2026-12-04T22-10-34-599Z/report.json`, 23,464 bytes,
  SHA-256 `3688D8E6...`, scanned: 0 64-hex values. MODEL lease `7667eac8` RELEASED 22:12:35Z.
- Record: `docs/audit/2026-12-04-seat-control-surface.md`.
## STATUS 2026-12-04 21:52Z (THE DELEGATION LANE ANSWERS OVER ITS OWN HTTP ROUTES, AND A SEAT NAMES ITSELF IN THE RECEIPT)

- **`POST /api/delegation/local` had never been driven.** It existed in `src/server.mjs`; the seat
  proofs called `runLocalHelper` directly. It is now driven over real HTTP through the product's own
  operator session: **38 checks, 38 true, `PASS_DELEGATION_HTTP`**, zero failed.
- **Both selectors work and both refusals fire.** Naming the seat and naming the job `sidecar` each
  produced a COMPLETE task served by `distill-cpu` with `independent_model: true`,
  `shared_model: false`, the certified build id and a written receipt. An unknown seat is refused
  `LOCAL_HELPER_SEAT_UNKNOWN` and the running seat is NOT substituted; naming both a seat and a job
  is refused `LOCAL_HELPER_SEAT_AND_JOB_BOTH_NAMED`; a POST without the operator's `approved` flag
  is 403 `OPERATOR_CONFIRMATION_REQUIRED`.
- **A job-routed task leaves `task.seat` null BY DESIGN.** `create()` writes `task.seat` only when a
  seat is NAMED; the answering seat is in `engine.seat` and in the verification attribution. My
  first expectation asserted the wrong field; the check now reads both and two attribution checks
  were ADDED rather than removed.
- **Four defects in the instrument, all mine, each corrected before the verdict.** No session
  handshake (every POST was `403 CSRF_REQUIRED` - the shipped surfaces send `X-Cipher-CSRF` from
  `GET /api/session`); two refusal probes missing `acceptance_criteria`; the wrong field above; and a
  credential-path regex so broad it flagged `_TOKEN_FILE` inside an unconfigured seat's instruction
  string. `seatProjection()` was measured directly and carries no digest and no token path, exactly
  as its own comment claims. **No product source was changed.**
- **Isolation measured, not asserted.** Node-side requests: exactly two origins, both the seat this
  proof started on 8794. Zero external requests. Production pids unchanged (8741 -> 11208,
  8788 -> 2336). The seat was started and stopped by the product's own launcher (ready 3,150 ms,
  stop `OWNER_RECORD_VERIFIED`, port released). The scratch daemon's resident port was held by the
  script's own socket, so the supervisor could only refuse - no resident engine was spawned.
- **Artifact** `artifacts/delegation-http-2026-12-04T21-50-25-179Z/report.json`, 20,394 bytes,
  SHA-256 `A221C620...`, scanned: **0** 64-hex values. MODEL lease `d668a871` taken 21:37:44Z,
  RELEASED 21:51:52Z.
- **Not proven:** production was never contacted; one seat only (`distill-cpu`, CPU); the seat
  launcher is still not exposed over HTTP; cancelling a RUNNING helper turn over HTTP; no visual
  acceptance; no commit.
- Record: `docs/audit/2026-12-04-delegation-http-route.md`.
## STATUS 2026-12-04 18:42Z (STORAGE MEASURED, E: AND L: ARE ONE FAILING DISK, AND THE MoE MODEL IS ALREADY ON DISK)

- **Bounded E: read measured, and it does not explain the slow loads.** 512 MiB in 8 MiB chunks,
  two named unloaded model files, 0 errors, 0 stalls over 1 s: 65.4 MB/s on the 6.09 GB Gemma-4-12B
  Q3_K_M and 101.8 MB/s on the 3.01 GB Qwen3.5-4B Q4_K_M. Sequential read of the 5.34 GB resident at
  that rate is 52-82 s, against a measured 9.4-118 minute start-to-ready. **The cause is still not
  established.**
- **E: and L: are the same physical disk.** The Seagate ST1000LX015-1U7172 (931.51 GB) holds E:
  (818.5 GB) and L: (113.01 GB) as its only two partitions; the Kingston NVMe (119.24 GB) holds C:
  plus the system and recovery partitions. There is no second copy of anything on E: or L: on this
  machine. A `NomadicLabs-DR` directory exists on L: - on the same failing disk.
- **`Get-Volume` "Healthy" is not trustworthy here.** 407 `disk` Id 7 bad-block errors on
  `\Device\Harddisk0\DR0` between 2026-11-28 08:25:13 and 2026-12-03 13:01:31, plus one Ntfs Id 55
  error and two Ntfs Id 98 entries. Harddisk0 is the Seagate. Shadow copy storage is small (C: 0 B,
  L: 509 MB, E: 589 MB) and does not account for the space a file walk cannot see.
- **The MoE model is already on disk, and its header is read.**
  `E:\models-battery\gemma-4-26B-A4B-it-UD-Q3_K_XL.gguf`, 12.02 GB: arch gemma4, 128 experts, 8 used
  per token, 30 blocks, context 262144, Apache-2.0, with fused `ffn_gate_up_exps` and
  `ffn_down_exps` tensors and a separate `ffn_gate_inp` router. The pattern
  `.*ffn_(gate|up|down|gate_up)_exps.*` matches the two expert tensors and excludes the router.
  **No download is needed for the MoE lane**, and the family gate already admits gemma4.
- **The blocker is still RAM.** 12.02 GB against 2,944 MB available and 71 % commit. The model has
  not been loaded, run or qualified; only its header was read.
- **Inventory**: the storage inventory the operator asked for is reported in chat. At the time of
  writing, E: had 64.08 GB of 788.17 GB used measured in pass 1 and 105.83 GB over 38 further
  directories in pass 2; L: 41 GB of 98.32 GB; C: 74 GB of 110.86 GB. The remainder is unmeasured,
  not accounted for. No deletion, no download, no model swap, no restart, no commit.
- Record: `docs/design/2026-12-04-moe-gpu-cpu-offload.md` section 9.

## STATUS 2026-12-04 16:52Z (MOE GPU/CPU OFFLOADING: THE CERTIFIED RUNTIME CAN ALREADY DO IT, THE MACHINE CANNOT HOST IT TONIGHT, AND THE PRIZE IS A QUALITY TIER)

- **The certified engine can place expert weights on the host today.** `covert-engine.exe` has no
  `--n-cpu-moe`, but its `--cpu-tensor` IS llama.cpp's buffer-type override with **patterns** (its own
  strings: "patterns exceed the ... slots llama.cpp reports", "the resolved buffer type is ..., not the
  CPU"), and `llama.dll` carries the expert tensor names (`ffn_gate_exps`, `ffn_up_exps`,
  `ffn_down_exps`, `ffn_*_shexp`, `exp_probs_b`) and the MoE architectures (cohere2moe, lfm2moe, deepseek2,
  olmoe, qwen3moe, gpt-oss/openai_moe, llama4, arctic, dbrx, granite, ernie, hunyuan). One pattern
  `.*ffn_(gate|up|down|gate_up)_exps.*` pins every routed expert in a single override slot.
- **The machine cannot host a competitive MoE tonight.** 2,944 MB RAM available, 2,130 MiB VRAM free,
  commit at 71 % with 4,976 MB of pagefile in use, and a 5.34 GB resident whose own start-to-ready time is
  9.4 minutes at best (latest 612,067 ms) on a degraded E:. The engine's admission gate charges the
  host-resident part against free RAM, so a 12 GB MoE would be refused outright.
- **Sourced ceiling and prize.** About 14 tok/s by bandwidth for a 30B-A3B MoE with experts in RAM
  (1.86 GB/token over about 25 GB/s); the only all-experts-on-CPU measurement for a 20B MoE is 6.8 tok/s
  (7x penalty). Quality is the reason: gpt-oss-20b SWE-bench Verified 53.2 / 60.7; Qwen3-30B-A3B about
  equal to Qwen3-32B on base evaluations. The 7B-class MoEs are not worth a lane.
- **Design**: two tiers - dense on GPU for interactive work (unchanged), ONE MoE lane for quality as a
  **resident swap, not a sidecar seat** (12 GB cannot sit beside a resident on 16 GB). Order of work:
  storage, RAM, product family gate plus a measured placement, then the model. No engine change is
  required for expert offload; KV-cache types, `--mlock` / `--no-mmap` and `--fit` are worth certifying
  later.
- **Not proven**: no partial-offload measurement exists for a 6-8 GB VRAM + 16-32 GB DDR4 laptop; the
  8750H's CPU matvec throughput is unmeasured; the wrapper's pattern matcher has not been run with an
  expert pattern; three model sizes and one licence field unverified. No download, swap, rebuild or
  repair; no commit.
- Record: `docs/design/2026-12-04-moe-gpu-cpu-offload.md`.

## STATUS 2026-12-04 16:38Z (BOTH LOAD-SENSITIVE FAILURES ARE EXPLAINED AND FIXED: A BUSY ENGINE IS NO LONGER AN ABSENT ENGINE, AND THE FULL SUITE IS GREEN ON THE FINISHED TREE)

- **Both causes are established.** My own first hypothesis was wrong: the gate's `/v1/system` probe was not
  the problem (165 probes, 0 failures, slowest 1,499 ms). The engine answers one turn at a time and refuses
  the rest with `ENGINE_BUSY` HTTP 503 in about 100 ms (probe 2: 9 of 12 chat calls refused while 32/32
  system probes, 32/32 models probes and 12/12 gate checks were fine), and the goal loop filed that under
  "the engine is not available". Separately the gate's port-owner lookup - a PowerShell process - took
  28,086 ms under load and returned nothing, and the daemon's token provisioning failed once after
  10,361 ms (`HTTP_AUTH_STORE_UNAVAILABLE`).
- **The product now classifies instead of guessing.** `src/engine/certified-gate.mjs` asks `netstat.exe`
  first and answers which event happened (`PROBE_TIMEOUT`, `LISTENER_LOOKUP_INCOMPLETE`, both carrying
  `identity_check_incomplete: true`); `certified` is still false on every new path and the live binary is
  still hashed. `src/resident.mjs` has `isEngineBusy` and the `ENGINE_BUSY` kind; `src/router.mjs` tells
  the operator the identity check did not finish; `src/goals.mjs` says what the goal waited for;
  `src/http-credential.mjs` has a second deadline; `tests/acceptance/outcome.mjs` grades a busy engine as a
  limit, not a dead end (this changes `grader.checks_sha256`).
- **19 new tests, each proved RED before GREEN**: `tests/certified-gate-classification.test.mjs` 12 (9 failed
  before), `tests/failure-handling.test.mjs` +4 (3 failed before), `tests/http-credential-hardening.test.mjs`
  2 (0 passed before), `tests/acceptance/task-completion.contract.test.mjs` +1 (`dead_end` before).
- **Two test corrections, both specification corrections with added invariants**: boot-guard R4a's token
  wait is condition-based (120 s budget, elapsed time in a diagnostic); L3 S8's claim is about real attempts,
  and wait states are held to their own invariants and reported in a diagnostic.
- **Full suite on the finished tree: 833 tests, 828 pass, 0 fail, 5 skipped, 213,171 ms, exit 0.** The whole
  stream was re-read; there is no `not ok` line. Diagnostics: token after 2,949 ms; wait states 0. The
  13:20Z entry's "neither cause is established" is now resolved; nothing was weakened.
- **Live**: the new gate against the real engine returns `CERTIFIED` in 815 ms (owner 2336 from the OS
  table, certified artifact path) and `LISTENER_UNRESOLVED` with `identity_check_incomplete: false` against
  an unused port.
- **Not proven**: production (pid 11208) still runs the pre-change code - nothing was restarted;
  determinism under heavier contention is unmeasured (probe 1: two of four children never reached the
  engine); the `incomplete` branch is hermetic only; no acceptance re-grade under the new classifier; no
  commit (Git index empty).
- Record: `docs/audit/2026-12-04-engine-identity-classification.md`.

## STATUS 2026-12-04 13:20Z (THE PRODUCT NOW STARTS AND STOPS A SEAT ITSELF, PROVEN LIVE; AND A SEAT THAT CANNOT NAME ITS BYTES IS NO LONGER SERVED)

- **The seat launcher exists.** `src/engine/seat-launcher.mjs` starts and stops ONE sidecar seat on
  demand: certified artifact only, never the resident, never the production port or token, the
  engine's working directory inside the seat's own state directory, an ownership record plus the
  supervisor's re-verified identity, and a failed start cleans up the child it spawned. No timer, no
  auto-start, no retry loop. The argv is the measured placement, reproduced exactly.
- **Proven live.** `scripts/prove-seat-launcher.mjs` -> `PASS_SEAT_LAUNCHER`, 16/16 checks: seat
  `distill-cpu` on 8793, ready 15,455 ms, a real 316-character turn in 22,997 ms through the
  product's own delegation path, stopped in 1,450 ms; port released, record cleared, seat no longer
  addressable, a second stop refused, production pids unchanged.
- **23 hermetic tests** (`tests/seat-launcher.test.mjs`, 23/23) cover every refusal and the whole
  start/stop flow with injected doubles - no engine, no network, no process.
- **Defect closed: a seat that could not name its bytes was still served.** `seatChat` and
  `runLocalHelper` refused only `matches === false`, so an engine reporting NO digest
  (`matches: null`) was served - contradicting their own comment that null means UNKNOWN. Both now
  refuse `SEAT_MODEL_IDENTITY_UNPROVEN` for a SIDECAR seat; production keeps its own path.
  `tests/seat-identity-gate.test.mjs` 6/6. The first version of its positive cases passed vacuously
  (`chatB5` returns `INVALID_MESSAGES` before any request) and the fixture was corrected.
- **Full suite on the final state: 814 tests, 808 pass, 1 fail, 5 skipped** - all 29 new tests pass.
  The failures are in pre-existing tests and are not the same one every run: `l3-goal-recovery.test.mjs`
  L3 S8 (a LIVE-resident test; attempts `[1,1,1,1,1,2]` instead of `[1,2]`) in the 808-test runs, and
  `boot-guard.test.mjs` R4a (spawns a daemon; "the first daemon must provision its protected HTTP
  token") in the final 814-test run. Both pass alone (3/3 in 72.7 s; 7/7 in 21.6 s), L3 S8 passes
  beside the four seat files (65/65), and the suite is green with the launcher test file excluded
  (785/780/0/5, exit 0). **Neither cause is established and nothing was weakened.**
- **Not proven:** no HTTP route, no workstation capability and no UI control for start/stop; no
  auto-start; the stop path was proven live once; only `distill-cpu` was started; no commit.
- Record: `docs/audit/2026-12-04-seat-launcher.md`.
## STATUS 2026-12-04 12:40Z (THE BROKER SEAT THREADING IS TESTED, AND THE TESTS FOUND AND FIXED THREE DEFECTS IN LAST NIGHT'S SEAT WIRING)

- **The gap is closed.** `tests/seat-delegation-broker.test.mjs` - 7 hermetic tests - proves a
  named seat or job reaches the task record, the dispatch, the model call, the history and the
  task view, and that every refusal still refuses (`SEAT_REQUIRES_LOCAL_HELPER`,
  `LOCAL_HELPER_SEAT_MUST_BE_TEXT`, `LOCAL_HELPER_JOB_MUST_BE_TEXT`).
- **Defect 1: a cancelled seat turn kept generating.** `cancel()` aborted only a
  `local-resident` run; a seat run is `local-seat`, so a cancel reported success, freed the
  admission slot and left the seat producing tokens - and `cancelAll('cipher_shutdown')` had
  the same hole. Fixed with `LOCAL_CONTROLLER_KINDS`; both local kinds are now aborted.
- **Defect 2: a live seat owner was reported as an unproven process.** The continuity
  projection knew only `local-resident`, so a running seat turn read as
  `LIVE_PROCESS_OWNER_NOT_PROVEN`. Fixed: `ownerKind: 'LOCAL_SEAT'` and its own matched
  reason and fail-closed codes; every resident code string is unchanged.
- **Defect 3: the task record contradicted itself.** A seat turn left
  `attribution.shared_model: true` on the task beside a verification block saying an
  independent model had answered. Fixed: the outcome's attribution is merged onto the task.
- **Each defect was proven by a failing test before the fix** (7 tests, 3 pass, 4 fail), then
  fixed (7 pass). Full suite from the repo root: **785 tests, 780 pass, 0 fail, 5 skipped,
  exit 0** (was 778/773/0/5 - the seven new tests are the whole delta).
- **Not proven:** no seat ran live tonight, so a real cancel of a real seat turn has not been
  observed; `POST /api/delegation/local` is still unexercised; nothing in the product starts a
  seat engine; no commit (Git index empty).
- Record: `docs/audit/2026-12-04-seat-delegation-broker.md`.

## STATUS 2026-12-04 12:35Z (A SEAT CAN NOW SERVE A DELEGATION TURN AND IT IS PROVEN LIVE; THE VISION SEAM IS BUILT, TESTED AND REFUSES SAFELY ON THE CERTIFIED RUNTIME)

- **The seat team is no longer only a document.** A named seat - or a named job the
  product's own router resolves - may serve a **local-helper delegation turn**: bounded,
  tool-free, fresh context, with lineage. The operator asks Cipher; Cipher delegates; a
  seat may serve it. `src/delegation/local-helper.mjs`, `src/delegation/broker.mjs`,
  `src/workstation/index.mjs`, `src/server.mjs` (plus a read-only `GET /api/seats`) and
  `src/models/seats.mjs` (`seatProjection`).
- **The chat face was deliberately not touched.** `design-instrument-chat.css` records
  that the model selector is not on 01 CHAT and that not even a disabled one is drawn; a
  seat control would look and behave like it, and in production no seat endpoint is
  configured, so it would also be a control that cannot act. The resident turn path is
  byte-identical: with no seat named, every path is the one it was.
- **A seat is admitted by its own identity gate, never by the resident's.** The registry
  pin is compared with the digest the seat's own engine reports, and a mismatch is refused
  before any chat request. Seven refusals exist and none of them falls back to the
  resident - a silent fallback would misreport who answered.
- **Verified.** 11 new hermetic contract tests, 11 pass, every request origin asserted so
  no test can reach 8741 or 8788. Full suite on the final source: **778 tests, 773 pass,
  0 fail, 5 skipped, exit 0, 220,995 ms** (was 767/762/0/5). Live proof on the CERTIFIED
  engine, seat `distill-cpu` on 8793: ready in 25.7 s, identity matched the pin, a named
  turn answered 316 chars in 24.5 s with `independent_model: true` and zero tool calls, a
  job-routed turn picked the same seat, an unknown seat was refused in 0 ms, `/api/seats`
  answered 200 with no digest, and every request origin was the seat's own port.
  Verdict `PASS_SEAT_DELEGATION`. Ports 8741 (pid 11208) and 8788 (pid 2336) unchanged;
  8793 closed afterwards.
- **What it does not prove.** The HTTP route `POST /api/delegation/local` was not driven
  end to end (it needs an operator session; the live proof drove `runLocalHelper`, the
  product's own path, directly). Only the CPU sidecar seat ran tonight. Nothing in the
  product starts or stops an engine. No seat is an agent brain, and the coding seat still
  cannot lead anything because of its empty reply.
- **The vision seam is implemented, tested and safe - and it refuses on the certified
  runtime by design.** `crates/covert-engine-runtime/src/mtmd.rs` (new) binds the
  projector only when `--mmproj` is passed; the params block is opaque, oversized and
  filled from the library's own defaults, and the three fields the engine sets are written
  only after a signature gate accepts them. On the certified `mtmd.dll` the gate refused:
  `MTMD_ABI_MISMATCH: default byte at offset 1 is 26, not a bool`. The certified library is
  llama.cpp b11946; the pinned `third_party/llama.cpp` is an older generation, proven by
  the engine's own production params mirrors. No b11946 header exists on this machine and
  no download is authorised. `cargo test -p covert-engine-runtime`: **60 passed, 0 failed,
  1 ignored, exit 0**. The no-mmproj path was A/B'd against the certified binary and is
  measured unchanged.
- **Vision capability is nonetheless proven, blind.** Using the self-consistent b11960
  pair (`E:\llama-bench\b11960-vulkan\llama-mtmd-cli.exe`, which reads its own headers) on
  a synthetic ground-truth image the prompt never described, LFM3-Omni-2B reported the red
  field, the blue disc, the yellow band AND the red strip below it. The engine seam stays
  honest: `/v1/system` publishes `vision.input: false` because no media chat path exists.
- **Operational finding.** Even with `--device cpu`, llama.cpp still initialises Vulkan and
  reserved a 721.08 MiB compute buffer on the GTX 1060. CPU-only runs are not VRAM-free.
- **Open for the operator:** how to unblock in-process vision on the certified runtime
  (authorise a b11946 `mtmd.h` download, or rebuild the runtime library from a llama.cpp
  whose headers this machine holds - which changes what the runtime is and needs
  recertification); whether a seat control belongs on the WORK surface rather than the
  chat face; the GLM-4 parts; the North metadata-only question; and the truncated
  WhiteRabbitNeo file. No commit was made.

## STATUS 2026-12-04 11:38Z (R7 ENGINE SOURCE TRANSFERRED TO MINIMAX AND VERIFIED; MOE AND VISION ARE ENGINE-GATE WORK, NOT COMPUTE-LIBRARY WORK)

- **The transfer is done.** `covert-engine-r7-source` (`E:\covert-engine-thinking-20261103`)
  moved from `glm-zcode` to `minimax` at the operator's explicit instruction. The Mesh has no
  general transfer tool: `operator-amend-assignment.mjs` changes status and mission but never
  owner, and the three existing transfers are hardcoded one-offs. A purpose-built script was
  therefore authored by copying the closest precedent
  (`operator-assign-covert-nightshift-to-minimax-20261130.mjs`) byte-for-byte and changing only
  the target constants, the notice text, and two path asserts that had been written for a
  forward-slash path. The stale `Set-WorkerAssignment.ps1` was NOT run - it targets a dead
  E:-resident ledger copy and would print success while changing nothing the Mesh reads.
- **Governed pattern, verified.** Hash-verified backups of `team-state.json` and `nomadic.db`,
  staged write, atomic rename, `BEGIN IMMEDIATE` commit, audit line, receipt. Outcome
  `OWNER_TRANSFER_VERIFIED_IN_JSON_AND_SQLITE`; 35 unrelated assignments and the policy block
  preserved; live `assignment_check(mode=mutate)` returns `ALLOWED / ACTIVE_ASSIGNMENT_MATCH`
  by project name and by canonical path. Backups and receipt are in
  `C:\NomadicLabs\WorkerHarness\mesh\`.
- **A binding constraint surfaced and is honoured.** The retained previous mission makes
  `E:\covert-engine-r7` the certified runtime artifact and `E:\covert-engine-r6-swa` the
  recovery reference, both protected and read-only. Any rebuild must land in a NEW artifact
  directory. Neither was written.
- **The MoE premise is half right, and the half matters.** The shipped `llama.dll` b11946
  (3,695,616 bytes) already carries `cohere2moe`, `qwen3moe`, `deepseek2`, `granitemoe`,
  `olmoe` and `phimoe`, plus `mtmd` and `mmproj`. What has never admitted a MoE family is the
  engine's own gate: a five-family allowlist in `chat()`, the same five names hardcoded twice
  in `http.rs`, no renderer, no measured `state_bytes()` branch, and `cp.moe_cache_size` never
  set although the FFI mirror carries the field.
- **Vision is the first engine change, MoE the second.** Vision needs no new architecture -
  gemma4 is already admitted with a byte-exact renderer - and every asset is on disk:
  `mtmd.dll`, the symbols, and an mmproj for the certified resident family. MoE cannot be
  proven at all, because the only MoE weight on disk is North-Mini-Code under the RED storage
  gate and no download is authorised.
- **Two broken weights found, reported, not repaired.** `glm-4-9b-0414` is a split GGUF that
  was never concatenated (four `.gguf.part0..3`, 2.38 GB total) so it cannot load;
  `WhiteRabbitNeo-V3-7B-Q4_K_M.gguf` is 41,381,888 bytes with a valid `GGUF` magic, i.e. a
  truncated download rather than a 7B model. `deepseek-coder-v2-lite` is an empty directory.
- **Design written, nothing implemented.**
  `E:\covert-engine-thinking-20261103\docs\MOE_AND_VISION_ADMISSION_PLAN_20261204.md`.
  No engine source changed, no model loaded, no service touched, no commit, Git index empty.
- **Open for the operator:** concatenate the GLM-4 parts; whether the North RED gate can be
  relaxed for a metadata-only header read (without it MoE can be written but never measured);
  the truncated WhiteRabbitNeo file; and confirmation of the vision-first ordering.
## STATUS 2026-12-04 05:45Z (THREE OPERATOR DECISIONS TAKEN: NO EMPTY-REPLY RETRY, ROSTER OMNI CORRECTED TO ngl 99, R7 ENGINE SOURCE TRANSFER REQUESTED)

- **Decision 1 - no recovery retry.** An empty model reply fails honestly with
  `EMPTY_MODEL_REPLY` and the turn ends. Nothing Cipher sends to the model changes
  and the resident's instruction stack is never stripped from a turn. The coding
  seat therefore stays unusable as an agent brain until the model itself stops
  emitting an immediate stop - a model question, not a product one.
- **Decision 2 - the swap roster's cipher-omni placement is corrected.**
  `src/models/roster.mjs`: `n_gpu_layers` 0 -> 99 and `cpu_tensor` cleared. The
  previous CPU measurement is now explicitly labelled `measured_placement` so it
  cannot be misread as a measurement of the new placement, and a `placement_status`
  records that ngl 99 is NOT measured in a swap context, that ctx 8192 at ngl 99 is
  unmeasured (the 50.89 tok/s figure is ctx 4096), and that the 4/4 behavioural
  battery was run at the CPU placement. This is a data correction only; no swap was
  performed and any swap still needs the operator's word.
- **Decision 3 - the R7 engine source transfer is requested and NOT yet performed.**
  The operator chose to transfer it to minimax. The Worker Mesh exposes no tool by
  which a worker can change project ownership: `task_enqueue` and `room_post` both
  state they never change ownership, and `assignment_check` is deterministic. The
  transfer is a control-plane ledger action, not a project file change, and it was
  not attempted by hand.
- **Verification after the roster correction:** the module loads and reads
  NGPU=99 / cpu_tensor='' / ctx 8192 / measured_placement labelled / placement_status
  present. Full suite 767 tests / 762 pass / 0 fail / 5 skipped / exit 0.
- **Preservation:** branch feature/plum-circuit-r5-hands at 6c6b02f with an EMPTY
  Git index. No commit, no stage, no stash, no reset.

## STATUS 2026-12-04 05:30Z (AN EMPTY MODEL REPLY IS NO LONGER PRESENTED AS A COMPLETED ANSWER; THE RECOVERY RETRY IS NOT BUILT AND NEEDS THE OPERATOR'S WORD)

- **The lying turn is fixed, at the cause, in one place.** `src/engine/covert-client.mjs`
  now refuses to report an empty assistant reply as a completed answer: it returns
  `available: false, reason: EMPTY_MODEL_REPLY` and still carries the engine's own
  usage, timings, provider and build id so the failure can be measured. Whitespace-only
  is treated the same; every non-empty reply is unchanged; a response with no assistant
  content is still MALFORMED_RESPONSE. Because the guard is in the engine client, it
  covers the resident, the seats and the instruments at once - one wire contract, one
  place where an empty answer could be mistaken for a completed one.
- **Proven on the same instrument that recorded the defect.** `probe-model-placements.mjs`,
  same `coder-hybrid` placement, same prompts: the CODE turn was `available: true` with
  `completion_tokens: 0` at 03:39:52Z and is `available: false` with
  `EMPTY_MODEL_REPLY` at 05:18:11Z. The FACT turn is unchanged in both runs.
- **The recovery retry was NOT built, on purpose.** The lineup design was to retry once
  without the injected system message. `src/resident.mjs:1638` builds the resident's OWN
  system message from the operator's instruction stack, so that retry means stripping
  the operator's instructions from a turn - a change to what Cipher sends to the model
  and to what authority the turn carries. That is the operator's decision. The product
  now fails honestly instead of lying, and the coding seat is still not an agent brain.
- **The seat table was corrected so it does not go stale.** Its coder gating code moved
  from `EMPTY_REPLY_GUARD_REQUIRED` to `EMPTY_REPLY_NO_RECOVERY` and its text no longer
  claims the product presents the empty turn as a completed answer.
- **Verification.** `tests/engine-empty-reply.test.mjs` 5/5. `tests/seat-team.test.mjs`
  21/21. Full suite on the final source: 767 tests / 762 pass / 0 fail / 5 skipped /
  exit 0 / 211,841 ms (was 762/757/0/5). MODEL lease
  786d2e61-9088-4738-9733-499856cd9db5 taken and released.
- **Preservation:** branch feature/plum-circuit-r5-hands at 6c6b02f with an EMPTY Git
  index. No commit, no stage, no stash, no reset. No service restarted, no production
  listener contacted, no download, no provider call, no credit spent.

## CURRENT STATUS (2026-12-04 05:20Z - THE SEAT TEAM IS BUILT, TESTED AND PROVEN WITH TWO ENGINES ANSWERING AT ONCE; THE ENGINE SOURCE IS NOT MINE TO ADJUST)

- **A team now exists in the product, not only in a document.** `src/models/seats.mjs`
  is a SEAT table: an engine endpoint serving one model at one MEASURED placement,
  beside the resident, on its own port with its own token. It is deliberately not
  `src/models/roster.mjs`, which is the SWAP table (one model resident at a time,
  a change is an engine reload).
- **Two seats answered at the same time on this machine.** omni-gpu (LFM3-Omni-2B,
  ngl 99) and distill-cpu (LFM2 2.6B distill, ngl 0), both started from the table by
  `scripts/prove-seat-team.mjs` in one scratch home on L:. Both digests matched the
  registry pin. The GPU seat was NOT slowed by the CPU sidecar: 75.22 tok/s alone,
  75.66 tok/s concurrently (ratio 1.006). The sidecar paid about ten percent
  (6.66 tok/s against 7.39 alone). ONE run, not a distribution.
  Artifact: artifacts/seat-team-2026-12-04T05-09-20-680Z/report.json, verdict
  PASS_SEAT_TEAM with all nine checks true.
- **A defect was found in this work by its own test, and it was a real one.** The
  seat health probe did not pass the seat's endpoint to the engine client's `get`,
  so it fell through to the DEFAULT base - the production engine port 8788. A seat
  would have read production's identity and reported it as its own. Two tests had
  passed for the wrong reason (they checked the path, not the origin) and now check
  the full origin. A second leak of the same shape - the thinking-capability probe -
  was found by reading the call path and has its own test.
- **The laws are enforced, not documented.** A seat is NOT_CONFIGURED until its
  endpoint is set; a sidecar seat configured with the production port, the
  production token or the Cipher daemon port is REFUSED; and no sidecar seat may
  serve an autonomous request, because no TOOL/AGENT/REFUSE battery has been run at
  any of these placements. The only seat that allows autonomy is the resident.
- **RUNTIME-ENGINE ADJUSTMENTS ARE BLOCKED BY OWNERSHIP.** The operator authorised
  engine adjustments for other models. The Worker Mesh denies them: the R7 SOURCE
  repository E:\covert-engine-thinking-20261103 (project `covert-engine-r7-source`)
  is assigned ACTIVE to glm-zcode, and assignment.check returned DENIED /
  OWNED_BY_OTHER_WORKER. E:\covert-engine-r7 holds binaries only. No engine change
  was made or attempted. This needs an operator assignment transfer.
- **What is NOT claimed.** The omni rate did not reproduce (50.89 tok/s at 03:37Z,
  75.22 tok/s at 05:09Z, same seat, same prompt, same engine figure); the cause was
  not established and the lineup number was NOT updated. The empty-reply defect is
  still open, so the coding seat is still not usable as an agent brain. MoE is still
  blocked on the weight under the RED North storage gate. No UI control was drawn
  for seat selection, because a selector that cannot work in production is a
  placeholder. Nothing was run against production.
- **Verification.** `tests/seat-team.test.mjs` 21/21. Full suite on the final source:
  762 tests / 757 pass / 0 fail / 5 skipped / exit 0 / 214,572 ms (was 741/736/0/5).
  Production PIDs identical before and after: 8741 = 11208, 8788 = 2336. Both seat
  ports closed afterwards. Worker Mesh MODEL lease
  e887d982-8100-4ca0-a7af-e3be187e0ac2 taken for the run and released.
- **Preservation:** branch feature/plum-circuit-r5-hands at 6c6b02f with an EMPTY
  Git index. No commit, no stage, no stash, no reset. The three pre-existing tracked
  deletions were not touched. No service was restarted, no production listener was
  contacted, no model or weight outside the isolated lane was loaded, no provider
  was contacted, no download and no deployment occurred.

## CURRENT STATUS (2026-12-04 02:38Z - THE OPERATOR STATUS STRIP IS BUILT, VERIFIED, COMMITTED AND OWNER-ACCEPTED; THE REAL-MODEL GATE IS STILL NOT_RUN)

- **The WORK surface now carries the operator status strip, and the operator accepted it.**
  The RUN view carries a strip across the top of the plate: a lamp whose colour carries the KIND
  of act, a word that carries the EXACT act, one plain sentence, and a right-hand reading naming
  the model and the last rate the engine measured. It reads the platform's own turn truth layer
  only - /api/turn plus turn, hello and execution.trace frames - and an unread turn route leaves
  the lamp on UNKNOWN rather than a plausible act. Committed as 655ebb4 (six files, +490/-10);
  the owner acceptance is recorded and committed as 1a42824 in
  docs/audit/2026-12-04-status-strip-owner-acceptance.md.
- **The beat tempo and height follow the engine measured rate.** One number from the closed-turn
  receipt sets both, through the product's own mapping (bpm = clamp(tps * 2.2, 36, 96)), so the
  CHAT face and the RUN face mean the same thing by the same number. With no measured rate the
  line rests at the default tempo and the strip says NO RATE MEASURED.
- **The live verifier now PHOTOGRAPHS each lamp state** (surface-b-lamp-decode.png, -web.png,
  -closed.png) and the report carries lamp_positive, lamp_column and expected_lamp_word. Three
  states were read by eye: violet REPLYING, cyan WEB (from a real browser_search tool event)
  and red FAULT.
- **Two defects in this slice were found BY EYE and fixed at the cause.** The plain sentence
  slid sideways when the act word changed length; the word now holds a fixed 76 px column and
  the sentence stays at x=121 for the widest word the surface can show. The rate line read
  ENGINE NOT ANSWERED - 24.5 TOK/S, which contradicts itself; it now names the turn the rate
  came from (LAST TURN 24.5 TOK/S (ENGINE)), because a rate is a receipt of a FINISHED model
  call and a live turn publishes tps: null.
- **No context-window fill is shown, and none was invented.** No route on this platform
  publishes how full the context window is. An example sentence shown to the operator earlier in
  this session carried a window percentage; it is not in the build and the acceptance record
  says so.
- **Evidence on the final source.** Focused contracts 44/44 pass. The live verifier returns
  PASS_SURFACE_B_LIVE with every check true and failure: null
  (artifacts/surface-b-live-2026-12-04T02-24-19-942Z/report.json). The full suite on a fresh run
  is 723 tests / 718 pass / 0 fail / 0 cancelled / 5 skipped / 0 todo.
- **The four failures retained on 2026-12-03 do NOT reproduce in this environment.** The three
  files that carried them (covert-phase1-browser.test.mjs, l3-goal-recovery.test.mjs,
  runtime-identity.test.mjs) were run on their own and pass 11/11. That record attributed them
  to the absence of a live engine; a live covert-engine process is listening on 8788 here and
  the production daemon on 8741 was never touched.
- **What is NOT claimed.** No picture of this surface with a REAL engine answering exists - every
  capture came from the verifier's isolated scratch home, where no engine answers, so the lamp
  reads FAULT there. The amber NEEDS YOU state was never photographed. The normal form of the
  rate reading (model name plus a measured rate) has not been seen with a real engine. The
  real-model gate is still NOT_RUN: no model was loaded, no provider was contacted, no credits
  were spent, no network egress was made. Phases 4 (own-computer write path), 5 (the Droid as a
  real agent) and 6 (full acceptance) are still unbuilt.
- **Preservation:** Cipher is feature/plum-circuit-r5-hands at 1a42824 with an EMPTY Git index
  and 163 porcelain entries; Covert was re-read this session and is unchanged at the same head
  with an empty index. Nothing was deleted, no service was restarted, no production listener was
  touched, no model or weight was loaded, no provider was contacted, no download and no
  deployment occurred. Worker Mesh assignment.check returned ALLOWED before every mutation and
  every commit; the HEAVY_CPU lease taken for the verifier was released.

## STATUS 2026-12-03 12:57Z (SUPERSEDED BY THE 2026-12-04 ENTRY ABOVE - RETAINED AS HISTORY)

- **CIPHER / CLOUD is now a third Cipher Platform surface, running on our own harness.**
  `src/ui/desktop/cloud.html` is a deliberate surface, not a renamed specimen: the nav reads
  `01 CHAT / 02 WORK / 03 CLOUD`, the DSH mark is gone from the surface and its assets, and the
  surface carries the name CIPHER / CLOUD because DSH is the DeepSeek mark. The legacy
  `/api/dsh/state` route is preserved deliberately as mined history.
- **The harness seam is the single execution path.** `src/harness/service.mjs` is the seam that both
  the HTTP cloud route and the broker cloud specialist enter. `src/cloud/routes.mjs` owns the route
  kinds; the harness never knows the product routes - the counterpart is resolved through an injected
  `resolveRoute` - and the approval matrix stays ONE product default read from
  `DEFAULT_POLICY_BY_CLASS` instead of a second copy registered inside the seam.
- **THE RECORD NAMES THE IDENTITY THAT RAN AND THE MODEL THAT WAS REQUESTED, AS TWO FIELDS.**
  `model_id` is the executing identity (`fixture/cloud-tier`, `fixture/local-tier` or the route own
  model); `requested_model_id` is what the operator asked for. A hosted candidate can never appear
  as the executing identity. The structural weakness patch binds to the REQUESTED model profile, so the
  patch keeps applying when a fixture executes.
- **The cloud centre is an INSTRUMENT, not a conversation.** Two columns of 407 px, six cards, every
  list bounded to 160 px with internal scroll, all six cards inside a 900 px viewport, centre pane not
  scrolling. Measured rather than eyeballed: `inner_grid_template_columns "407px 407px"`,
  `pane_client_height 809 == pane_scroll_height 809`, `centre_scrolls: false`, and 0 animations at rest across
  three samples. A surface may neutralise inherited motion explicitly (`animation:none`) while adding
  none of its own; the contract now forbids every animation value except that neutraliser.
- **The Phase 3 instrument is green with an honest verdict.**
  `artifacts/cloud-phase3-2026-12-03T02-02-25-506Z/report.json` (9,458 bytes, SHA-256
  `e480cb5e1d38b8128d0f862877616f0fd65e4e24f585c38955be95bedb71dee9`): `phase3_gate: PASS` with every
  sub-gate true (`route_identity_ok`, `hosted_candidates_unverified`, `route_registration_ok`,
  `parity_ok`, `provenance_ok`, `matrix_parity_ok`, `replay_ok`, `delegation_ok`,
  `negative_controls_ok`), 9/9 negative controls refused as required, delegation proven in both
  directions (`cloud_to_local: cipher-code`, `local_to_cloud: cipher-cloud-fixture`), and replay with
  0 model calls. `real_model_gate: NOT_RUN`; provider FIXTURE; `model_result NOT_A_MODEL_RESULT`; network
  egress NONE; credits spent 0; hosted ids UNVERIFIED.
- **The live capture is green and was inspected by eye.**
  `artifacts/cloud-ui-live-2026-12-03T02-22-43-591Z/report.json` (36,788 bytes, SHA-256
  `3d684e289541f873449121e10fdbdcec4215311fe04f66c5fd91a4b2f7a3380c`): verdict `PASS_CLOUD_UI_LIVE`, 22/22 checks
  true, `failure: null`. The PRODUCT console scope is empty - 0 entries and 0 failed responses.
  The one negative-scope entry is the deliberate CSRF refusal resource echo, attributed by exact URL
  plus exact status plus declared cardinality (403 `CSRF_REQUIRED`); there is no status-only fallback
  and nothing is filtered. Complete 1440x900 surfaces and 3x crops were inspected, not only the report.
- **Four defects were found by eye or by measurement in this tranche and fixed at the cause.**
  (1) The chat stylesheet infinite `blink` was inherited by the cloud surface - the surface advertised no
  animation of its own while the browser animated it. (2) The centre was a single vertical stack whose
  ONE REGISTRY card pushed four advertised cards below the fold; it is now a one-screen grid. (3) The
  route table listed `cipher-code` twice and the claw own code tier had vanished, so the header route
  count was a lie; a route now appears once and the row names the lane it stands in for
  (`substitutes: cipher-claw:cipher-code`). (4) The claw route no longer preceded the other lanes, so
  the deterministic selector short-circuited on the fixture lane and the resident vanished from the
  rejected list. That MISSION failure was mine, it was fixed at the cause, and a rejection now names
  the route that was rejected.
- **The canonical full Cipher suite was re-run on the FINAL source:** 604 tests / 594 pass / 4 fail /
  0 cancelled / 6 skipped / 0 todo / 327,884.6998 ms. The four failures are retained and attributed,
  not hidden: the pre-existing Covert-lane `captureWork` defect (diagnosed 2026-12-01, root cause known -
  playwright-core 1.63.0 Promise assimilation of an async `waitForFunction` predicate), `L3 S8` (297.9 s,
  no live engine in the suite environment), and the two `CIPHER-03` cases (`ECONNREFUSED`, the live Covert
  engine is not running there). The MISSION failure is gone and the two new route-table gates are
  counted inside the 604. Six skips remain NOT_TESTED.
- **Cipher WORK is now the approved command centre, in two states, read-only.**
  The operator two approved reference images are one interface in two states: `01 RUN` and
  `02 RESOURCES`. Both references ARE the WORK interface, so the product nav is unchanged
  (`01 CHAT / 02 WORK / 03 CLOUD`), WORK carries the reference state pair in its top bar, and the
  previously retained section stack survives as the visually subordinate `03 RECORD` state. WB-04 INTENT
  stands and its `03 RESOURCES` index does not. WB-07 (the Covert first-run overlay) is out of scope for
  this slice.
- **Every region binds to a route it names.** Each panel and card declares the route it reads, a missing
  value renders an explicit state and never a plausible number, a pre-read placeholder reads
  `READING <route>` instead of asserting a conclusion, and a reading that exists never renders as
  absent. The composition is ONE VIEWPORT at 1440x900, because an internal scroll is evidence, not an
  excuse. The command-centre views add no motion of their own and neutralise the inherited motion.
- **The gate ladder is evidence-bound.** A gate reads as evaluated only when a recorded plan step names
  it and the goal attempts for that step supply the verdict. A bounded list names what it left out. An
  answered route is not a refusal. The field-unit home is a READING bound to `/api/status`, not a static
  label; the static `E:\CipherHome` literal was removed at the cause.
- **The Surface B slice is mechanically green on the FINAL source and was inspected by eye.**
  `tests/surface-b-composition-contract.test.mjs` 17/17 GREEN and
  `tests/surface-b-live-verifier-contract.test.mjs` 8/8 GREEN on the final source, both re-run on the
  exact bytes recorded below. The live verifier run of 2026-12-03 12:25Z:
  `artifacts/surface-b-live-2026-12-03T12-25-37-807Z/report.json` (91,973 bytes, SHA-256
  `03eecea0e77c44f4d25c5e266996955bff81bb21c369cf77d9a661c6ee81454c`) - verdict
  `PASS_SURFACE_B_LIVE`, 34/34 checks true, `failure: null`. Captures: `surface-b-run.png` (318,297
  bytes, `94490860165121c98f531f4016e33fceedc5d57833de3f2c0394652c1fb4eef8`),
  `surface-b-resources.png` (279,518 bytes,
  `8243ebc1aa78df119d163af1c5c4689f672c5c420c528c31efbe8a55060868ae`), `surface-b-record.png`
  (186,739 bytes, `a2ac5997c146e3af70a9afd79d654fa184beb698d5758d2c529c00a4bbe12719`). The field-unit
  home gate compares the rendered text with the home the process actually ran on
  (`L:\CipherScratch\surface-b-2026-12-03T12-25-37-807Z`, `ok: true`), the honesty readings are bound
  to the rendered sample (`strip_traceable`, `memory_ok`, `pulse_ok`, `chip_ok` all true), the engine chip
  agrees with the engine card (`UNREACHABLE` in both, chip class `eng err`), the plan-of-record note is measured
  visible and readable in both states, the PRODUCT console scope is empty (0 entries, 0 page errors) and
  the one negative-control entry is the deliberate refusal echo at 401 `/api/goals`, attributed by
  exact URL and exact status with a declared cardinality. The acceptance ports were the sanctioned
  Cipher 8797 and Covert stub 8796, free before the run and released after it. All three captures were read
  by eye at full frame; the gate ladder, the engine badge and the plan-of-record note were then read again
  at 4x, 5x and 6x from their measured rectangles.
- **The populated composition is a LABELLED SYNTHETIC SESSION, filed separately from the gate.**
  `artifacts/surface-b-synthetic-session-2026-12-03T12-26-01-127Z/report.json` (18,059 bytes, SHA-256
  `631ed53452c652b2685600846e7c25c8d0e86d1a9bae8e3e9ded0a6b59338749`): verdict `CAPTURED`, label
  `SYNTHETIC_SESSION - operator-authored plan of record; ZERO EXECUTED STEPS; no model contacted; NOT
  a restored session, NOT a real mission, NOT the gate artefact`. The goal and the approved plan were
  created through the product own operator routes (`POST /api/goals`,
  `POST /api/goals/:id/plan/approve`), the plan steps are operator-authored because no model run is
  authorised, and `execution: {steps_executed: 0, attempts_recorded: 0, model_contacted: false}` - so every
  gate honestly reads `NOT EVALUATED - NO ATTEMPT RECORDED`. The capture also measured the rendered
  text integrity of the composition (0 truncated elements; 6 of 6 gate verdicts readable at 123/123 by
  20/20) and the plan-of-record note (`PLAN OF RECORD - 3 ACCEPTANCE CRITERIA`, visible, in viewport,
  not clipped). Captures: `surface-b-synthetic-session-run.png` (352,472 bytes,
  `d063f55cd4e3a5e1e8a653286c256adb3ca256f1d20daa2ef54c44f100d5e916`) and `objective-note.png`
  (2,916 bytes, `35e0c83ce740a820ad7426e45b542491d3539d641d517f6e09a65e60cadf7cd9`), the latter the exact
  rectangle the capture measured. Ports free before and released after; console 0 entries, 0 page errors.
- **SEVEN defects in this slice own instruments were found and fixed at the cause; three of them were
  visual acceptance failures caught by reading the rendered pixels.**
  (1) The verifier re-fetched `/api/workshop/telemetry` AFTER the render and token-searched the raw JSON
  for the DOM numbers, so run 6 reported `honesty.strip_traceable: false` against a NEWER sample than the
  one on screen - a stale-sample diagnostic, not a product defect. The verifier now captures the
  browser-received `/api/memory` and `/api/engine` bodies, takes ONE timestamped DOM snapshot after a
  1500 ms quiet settle, and derives traceability from the responses received at or before that read with
  a 400 ms ambiguity window; an unbound reading reports `UNBOUND` with a reason instead of defaulting
  true, enforced by the live gate `honesty_readings_are_bound`. (2) The first synthetic capture ran on
  unsanctioned ports 8795/8794 and cannot be acceptance evidence; the ports were corrected to 8797/8796
  and a hard-coded navigation URL survived the first edit and failed the next run, so every literal was
  changed and not only the environment; the two superseded runs are retained as history and are NOT
  presentable. (3) The subbar carried a STATIC `E:\CipherHome` literal that nothing updated, so an
  acceptance run on a scratch home implied production state; it now reads `/api/status`, renders
  `HOME NOT REPORTED - /api/status` when the route is unreadable, and is enforced live by
  `field_unit_home_is_bound_to_the_running_home`.
  (4) THE GATE VERDICT WAS TRUNCATED ON SCREEN. The retained rule `.step .sb` carried
  `white-space:nowrap; overflow:hidden; text-overflow:ellipsis`, so the populated verdict
  `NOT EVALUATED - NO ATTEMPT RECORDED` was cut at the box edge while the DOM still held the whole
  sentence - proven by a 4x crop of the capture, not by the report. RED-first as composition-contract
  case 15; the fix is a scoped override in the command-centre stylesheet that leaves the retained record
  stack untouched, and the live gates `no_truncated_text_in_command_centre` and
  `gate_verdicts_are_readable` now measure the RENDERED geometry through the new probe
  `scripts/lib/text-integrity.mjs`.
  (5) THE ENGINE CHIP CONTRADICTED THE ENGINE CARD. The topbar chip read `CHECKING` in the live green
  while ENGINE PULSE, MODEL IDENTITY and the ticker all read `UNREACHABLE` from the same
  `/api/engine` route - and the retained `.eng .dot` rule painted the lamp green unconditionally,
  with no fault variant at all. RED-first as composition-contract case 16; the command centre now owns
  the chip through `renderEngineChip()` bound to the same `/api/engine` response the card reads, the
  fault state wears `.eng.err`, and the live gate `engine_chip_agrees_with_engine_pulse` compares the
  two readings.
  (6) THE PRE-READ PLACEHOLDER ITSELF WORE THE LIVE LAMP: the static `CHECKING` markup was a green dot
  claiming a state before any state was read. RED-first as composition-contract case 17 - the case was
  temporarily reverted to prove the RED, because the first attempt failed to apply and a silent no-op
  would have produced a false RED proof; the placeholder now reads `READING /api/engine` and wears
  `.eng.na` in the unknown colour. The exact mechanism that left `CHECKING` in place was NOT
  isolated - the retained probe timing was not instrumented at that granularity - so that cause is not
  claimed.
  (7) THE PLAN-OF-RECORD NOTE WAS NEVER MEASURED. The DOM proved the note held a string, but nothing
  proved it was on screen, whole, or true. The new probe `scripts/lib/objective-note.mjs` measures its
  rendered rectangle, colour, size and clipping, the live gates `objective_note_is_visible` and
  `objective_note_is_readable` were added, and the capture now fails on
  `OBJECTIVE_NOTE_ABSENT`, `OBJECTIVE_NOTE_NOT_VISIBLE`, `OBJECTIVE_NOTE_NOT_READABLE` or
  `OBJECTIVE_NOTE_CONTRADICTS_THE_PLAN`. The measurement found the note healthy in both states.
- **MY OWN READING METHOD FAILED ONCE IN THIS SLICE, AND THE FIX WAS TO MEASURE INSTEAD OF GUESS.**
  I read the synthetic full frame as showing `NO PLAN OF RECORD - THE GOAL LEDGER IS THE ONLY SOURCE`
  and took several approximate crops that landed on empty background, because the note sits at
  x 840-1081 in the live state and x 912-1081 in the synthetic state - outside the x-range I was cropping.
  The note was never defective. The advisor corrected the method: measure the element in the browser, then
  crop exactly that rectangle from the matching PNG. The measured rectangles were then cropped at 6x and
  read: the live note reads `NO PLAN OF RECORD - THE GOAL LEDGER IS THE ONLY SOURCE` and the synthetic
  note reads `PLAN OF RECORD - 3 ACCEPTANCE CRITERIA`, both legible, both agreeing with the DOM. A
  second misread - a small purple tile in MODEL IDENTITY that I took for a `Cipher gemma4` label - is
  the MODEL chip graphic reading `MODEL --`. The lesson is now a live gate, not a memory: a DOM
  string is not a pixel, and a pixel is not a defect until it is measured.
- **What is NOT claimed.** The operator has not re-accepted the corrected Covert shell (owner visual
  acceptance UNGRANTED). The Surface B slice is implemented, gated and inspected, but OWNER VISUAL
  ACCEPTANCE IS UNGRANTED - the capture is evidence for the operator decision, not the decision. WB-07
  (the Covert first-run overlay) is out of scope for this slice and stays open. Installation readiness is
  unproven. No model was loaded, no provider was contacted, no credits were spent and the real-model gate
  is NOT_RUN. Phases 4 (own-computer write path), 5 (the Droid as a real agent) and 6 (full acceptance) are
  unbuilt. The showcase and documentation package for the MiniMax Developer Partner program is
  deliberately NOT created yet - the operator deferred it until the project is finished.
- **Record hygiene:** one leaked backtick-placeholder token survived in the 2026-12-02 12:55 entry of this
  file, inside the sentence that described the earlier research placeholder repair. It was the signature of
  that leak rather than a claim, and it has been reworded so the published record carries no such token.
  No historical claim was changed.
- **Preservation:** Cipher remains feature/plum-circuit-r5-hands at cf5d745 with an empty Git index and
  257 porcelain entries; Covert remains feat/cloudflare-workers-ai-glm-20261106 at 7e417a1 with 48
  porcelain entries and an empty index. No commit, Git-index mutation, branch operation, model load,
  provider contact, paid call, download, installation, production change or deployment occurred. Worker
  Mesh `assignment.check` returned ALLOWED for both owned projects before these records were written.

## RUNNING LOG

---
## [2026-12-04 02:38Z] Actor: minimax
**Type:** implementation

**Summary:** The operator status strip was built into the RUN view, verified by contract, by the live verifier and by eye, committed as 655ebb4, and owner-accepted and recorded as 1a42824. The full suite is 723 tests / 718 pass / 0 fail / 5 skipped, and the four failures retained on 2026-12-03 do not reproduce here.

**Details:** The operator approved the instrument surface and then chose to build the design brief: activity colour plus the exact word, a heartbeat that follows real token output, his resources on screen, and one plain sentence at the top. The strip answers that from the platform's own turn truth layer and nothing else. The lamp never animates; the engine beat remains the only motion on the surface. Verification was threefold: 44 focused contracts (the strip declares /api/turn, every act comes from a real payload field, the lamp wears only the four approved colours, the beat tempo and height come from the measured rate, and the sentence column is fixed); the live verifier with every check true, now photographing each lamp state; and a by-eye reading of the full frame and of the three lamp captures, which is how two of my own defects were found. The operator approved the build through the questionnaire and the acceptance is recorded separately from the evidence, so the verifier report still reads NOT_GRANTED. The 2026-12-03 record attributed four failures to the absence of a live engine; the three files that carried them pass 11/11 here, with a live covert-engine listening on 8788. What is NOT claimed: no model was loaded, the real-model gate is still NOT_RUN, no capture of this surface with a real engine exists, the amber NEEDS YOU state was never photographed, and Phases 4, 5 and 6 are unbuilt.

---
## [2026-12-03 12:57Z] Actor: minimax
**Type:** implementation

**Summary:** The Surface B slice was re-evidenced against its FINAL source after three visual defects were caught by eye and one measurement gap was closed. Contracts 17/17 and 8/8, live verifier 34/34, synthetic capture CAPTURED, all four complete surfaces inspected by eye. OWNER VISUAL ACCEPTANCE IS UNGRANTED - the captures are the evidence for the operator decision, not the decision.

**Details:** This pass exists because the earlier Surface B evidence was superseded three times and the records still cited the stale run. The final source is now fixed and measured: `work.html` (26,133 bytes, SHA-256 `813fd925a77fe605b88d88f492bfdc543c4eb5727045d269794a3dacd7c08c59`), `command-centre.js` (48,747 bytes, `11dcfc9334c541c815a9fd8df63bb8528aad8765d8e1c8753e48c86eb52bf6c3`), `design-command-centre.css` (9,319 bytes, `3ae370f81c6aeafcc4de06fe7a1c16aaa6dc626ca8144feb94c32e14ae80dbff`), `design-work-ui.css` (40,163 bytes, `0325454ed97793a1257e1a76e055cc5f05a8001d0b18cee9f7176a8c3191557c`), `tests/surface-b-composition-contract.test.mjs` (14,214 bytes, `73e8aeb8c3513e2a7eb2c0d0132c4fc9a751e0884fe06c877a33d250d8e7b75a`), `tests/surface-b-live-verifier-contract.test.mjs` (7,385 bytes, `a7264ffb5fcf3489270fc95eadadd2042824d18f377e34fd95ef556e971eb3cf`), `scripts/verify-surface-b-live.mjs` (54,111 bytes, `fc9b1f7e986d260a74f3b7620146b79f4058b66d8a0bf19db3802fed4ed41f88`), `scripts/capture-surface-b-session.mjs` (18,835 bytes, `43134cfbc7fb0b16371d13911dd679c21088a66b4fa91dc1dce33036f8b2f885`), `scripts/lib/text-integrity.mjs` (3,722 bytes, `81b7113371c8f172d8a0d0913b412d974f078ee864e531ffe9325eafaccf18d2`), `scripts/lib/objective-note.mjs` (2,268 bytes, `4784b48fe2cd827a65d4655c3c79932f89c0e69cdcc57faf929eee7ab25c750a`). The live gate: `artifacts/surface-b-live-2026-12-03T12-25-37-807Z/report.json` (91,973 bytes, SHA-256 `03eecea0e77c44f4d25c5e266996955bff81bb21c369cf77d9a661c6ee81454c`), verdict `PASS_SURFACE_B_LIVE`, 34/34 checks true, `failure: null`. Captures: `surface-b-run.png` (318,297 bytes, `94490860165121c98f531f4016e33fceedc5d57833de3f2c0394652c1fb4eef8`), `surface-b-resources.png` (279,518 bytes, `8243ebc1aa78df119d163af1c5c4689f672c5c420c528c31efbe8a55060868ae`), `surface-b-record.png` (186,739 bytes, `a2ac5997c146e3af70a9afd79d654fa184beb698d5758d2c529c00a4bbe12719`). The labelled synthetic session, filed separately from the gate: `artifacts/surface-b-synthetic-session-2026-12-03T12-26-01-127Z/report.json` (18,059 bytes, SHA-256 `631ed53452c652b2685600846e7c25c8d0e86d1a9bae8e3e9ded0a6b59338749`), verdict `CAPTURED`, with `surface-b-synthetic-session-run.png` (352,472 bytes, `d063f55cd4e3a5e1e8a653286c256adb3ca256f1d20daa2ef54c44f100d5e916`) and `objective-note.png` (2,916 bytes, `35e0c83ce740a820ad7426e45b542491d3539d641d517f6e09a65e60cadf7cd9`). Ports: sanctioned Cipher 8797 and Covert stub 8796, free before every run and released after. What was wrong before this pass and is now fixed at the cause: the gate verdict was truncated on screen by the inherited `.step .sb` nowrap/ellipsis rule while the DOM held the whole sentence; the topbar engine chip read `CHECKING` in the live green while the engine card read `UNREACHABLE` from the same route, and the retained `.eng .dot` rule had no fault variant; the pre-read placeholder wore the same green lamp; and the plan-of-record note was never measured at all. The new probes `scripts/lib/text-integrity.mjs` and `scripts/lib/objective-note.mjs` turned three of those into live gates - `no_truncated_text_in_command_centre`, `gate_verdicts_are_readable`, `engine_chip_agrees_with_engine_pulse`, `objective_note_is_visible`, `objective_note_is_readable` - and the capture now refuses to publish a clipped, invisible or contradictory note. RED-first throughout: composition-contract cases 15, 16 and 17 were each proven RED before their fix, and the two new verifier-contract cases went RED at 8 tests / 6 pass / 2 fail before the wiring existed. One honest failure is recorded against ME: I misread the synthetic full frame as showing the no-plan note and burned several approximate crops on empty background, because the note sits at x 840-1081 (live) and x 912-1081 (synthetic), outside the range I cropped. The advisor corrected the method - measure the element, then crop that exact rectangle - and the 6x crops then agreed with the DOM in both states. What is NOT claimed: no model was loaded, no provider was contacted, no credits were spent, the real-model gate is NOT_RUN, the operator has not re-accepted the corrected Covert shell, owner visual acceptance of these Surface B captures is UNGRANTED, WB-07 stays open, installation readiness is unproven, and Phases 4, 5 and 6 are unbuilt. The Worker Mesh receipt `d40fe818-60af-4f51-aa26-895120ccd613` is SUPERSEDED by receipt `b604c356-319f-4e6b-8ea2-8819f6e9e2a5` (verdict PARTIAL, published 2026-12-03T13:55:23.846Z), which names the 12-25-37-807Z live run and the 12-26-01-127Z synthetic capture.

**Next:** present the RUN, RESOURCES, RECORD and labelled synthetic-session captures to nomad for OWNER VISUAL ACCEPTANCE - the decision that only the operator can make - then Phase 4, the own-computer context contract completion and the scoped write path with checkpoints (scoped single-file with a named test first).

---
## [2026-12-03 09:50Z] Actor: minimax
**Type:** implementation

**Summary:** The Surface B slice (WB-01..WB-08) is implemented on the approved two-state command centre, mechanically green on the final source and inspected by eye. OWNER VISUAL ACCEPTANCE IS UNGRANTED - the captures are the evidence for the operator decision, not the decision.

**Details:** The operator two approved references are ONE interface in TWO states, `01 RUN` and
`02 RESOURCES`; both references ARE the Cipher WORK interface, so the product nav stays
`01 CHAT / 02 WORK / 03 CLOUD`, WORK carries the reference state pair in its top bar, and the retained
section stack survives as the visually subordinate `03 RECORD` state. WB-04 INTENT stands and its
`03 RESOURCES` index does not; WB-07 (the Covert first-run overlay) is out of scope for this slice. The
laws the slice is built on: every region and card declares the route it reads; a missing value renders an
explicit state and never a plausible number; a pre-read placeholder reads `READING <route>` and asserts
nothing; a reading that exists never renders as absent; the composition is ONE VIEWPORT at 1440x900
because an internal scroll is evidence, not an excuse; a bounded list names what it left out; the gate
ladder is evidence-bound, so a gate reads evaluated only when a recorded plan step names it and the goal
attempts for that step supply the verdict; an answered route is not a refusal; the field-unit home is a
READING bound to `/api/status`; the command-centre views add no motion of their own and neutralise the
inherited motion; and the slice adds no mutation contract - PAUSE and STOP render disabled, the APPROVAL
panel links to the RECORD state, and every read is a same-origin GET.

RED-first, then GREEN: the composition contract went RED on the missing home binding before the fix and
is 14/14 on the final bytes; the live verifier contract went RED on its own wrong assertion -
`gate.trim().endsWith('true,')` is true for a legitimate `... === true,` expression - and was rewritten
to compare the gate VALUE expression, then 5/5. The live verifier run of 2026-12-03 09:44:54.923Z is
`PASS_SURFACE_B_LIVE` with 29/29 checks true and `failure: null`, its PRODUCT console scope empty, its
one negative-control entry the deliberate 401 `/api/goals` refusal echo attributed by exact URL and
exact status with a declared cardinality, its honesty readings bound to the rendered sample, and its
field-unit home equal to the home the process actually ran on. The sanctioned ports were Cipher 8797 and
Covert stub 8796, free before the run and released after it.

Three defects in this slice own instruments were found and fixed at the cause, and the first two were
found by the advisor. (1) The verifier re-fetched `/api/workshop/telemetry` AFTER the render and
token-searched the raw JSON for the DOM numbers, so run 6 reported `honesty.strip_traceable: false`
against a NEWER sample than the one on screen - a stale-sample diagnostic, not a product defect. The
verifier now captures the browser-received `/api/memory` and `/api/engine` bodies, takes ONE timestamped
DOM snapshot after a 1500 ms quiet settle, and derives traceability from the responses received at or
before that read with a 400 ms ambiguity window; an unbound reading reports `UNBOUND` with a reason
instead of defaulting true, enforced by the live gate `honesty_readings_are_bound`. (2) The first
synthetic capture ran on unsanctioned ports 8795/8794 and cannot be acceptance evidence; the ports were
corrected to 8797/8796 and a hard-coded navigation URL survived the first edit and failed the next run,
so every literal was changed and not only the environment; the two superseded runs are retained as
history and are NOT presentable. (3) The subbar carried a STATIC `E:\CipherHome` literal that nothing
updated, so an acceptance run on a scratch home implied production state; it now reads `/api/status`,
renders `HOME NOT REPORTED - /api/status` when the route is unreadable, and is enforced live by
`field_unit_home_is_bound_to_the_running_home`.

The populated composition is a LABELLED SYNTHETIC SESSION and is filed separately from the gate artefact:
the goal and the approved plan were created through the product own operator routes (`POST /api/goals`,
`POST /api/goals/:id/plan/approve`), the plan steps are operator-authored because no model run is
authorised, and `execution: {steps_executed: 0, attempts_recorded: 0, model_contacted: false}` - so every
gate honestly reads `NOT EVALUATED - NO ATTEMPT RECORDED`. It is NOT a restored session, NOT a real
mission and NOT the gate.

Honest observations carried into the record, not defects: the RESOURCES bottom row (PROCESS OWNERS,
EGRESS, EVENT LOG) carries roughly the lower 60 percent of each card empty after the density pass,
consistent across the row and caused by fitting the third row into the viewport rather than by clipping;
the RECORD state keeps the retained stack pre-existing scrolling behaviour with `07 EVENT STREAM` below
the fold; run 6 `honesty.strip_traceable: false` was the verifier defect above and not a product reading;
run 7 is retained history but no longer describes the final source, because the home-label binding
changed `work.html` and `command-centre.js` after it; and `crop-objective-band.png` exists only in the
superseded failed run, so no crop is cited from the authoritative synthetic set.

**Files:** `E:\pc-manager\src\ui\desktop\work.html` (REBUILT, 26,119 bytes, SHA-256
`76583affec79f0ed57261628be2a1dc582a781b2dc2dc56eae02c066a5d434ec`);
`E:\pc-manager\src\ui\desktop\command-centre.js` (NEW, 47,858 bytes,
`8e22c7b3f49ecbecaa79a0389e3508464c7b72394ca0c6bd865876a23650f9d3`);
`E:\pc-manager\src\ui\desktop\design-command-centre.css` (NEW, 8,393 bytes,
`b48727e277e341ea192f87ae5358dd5bc6a6f9bebe76c7d1689cfaaae82b535f`);
`E:\pc-manager\tests\surface-b-composition-contract.test.mjs` (NEW, 10,072 bytes,
`4894ba7e709d4420a65dbb93d89ac088a418069d7f2e284a68e6b1e2d3bc05fb`, 14 cases);
`E:\pc-manager\tests\surface-b-live-verifier-contract.test.mjs` (NEW, 3,989 bytes,
`2581b0ba7556bb2755bfaa669b2ac6cc16d29fd30e2fe447711711b8eaf6fa90`, 5 cases);
`E:\pc-manager\scripts\verify-surface-b-live.mjs` (NEW, 50,983 bytes,
`e244cf36e655fa049dccacc094da751cef2c701e2d3ba3bcffd4ee878d0475df`);
`E:\pc-manager\scripts\capture-surface-b-session.mjs` (NEW, 14,441 bytes,
`65915667887e4f7993cc3409ff240d0cc83e716084f8ab3764fe3f5e045a81c4`);
`E:\pc-manager\docs\design\2026-12-03-surface-b-command-centre-plan.md` (NEW, 7,311 bytes,
`1de807104635ba0b9a5fd6bbac150d6cd172a37b1d6cb4d4df8571c7f8ff0622`);
`E:\pc-manager\artifacts\surface-b-live-2026-12-03T09-44-30-705Z\report.json` (95,781 bytes,
`1fb934fed785724be19467f3858c1dee7df456da50751cd3f5147e6b879c2157`);
`E:\pc-manager\artifacts\surface-b-synthetic-session-2026-12-03T09-45-26-332Z\report.json` (14,944
bytes, `bc5ff90a907f0652c48891e8adc6a3b7633e2b8d6f07ab20ad6b67b1db7eb332`);
`E:\pc-manager\AGENT_NOTES.md`;
`E:\pc-manager\docs\design\2026-12-02-sovereign-harness-design-brief.md`;
`E:\pc-manager\src\ui\desktop\CHANGES.md`;
`E:\covert-nightshift-integration\.superpowers\sdd\2026-12-01-covert-retro-desktop-recovery\progress.md`.

**Next:** present the run-8 RUN, RESOURCES and RECORD captures and the labelled synthetic-session capture
to the operator for OWNER VISUAL ACCEPTANCE - the slice is not accepted until that decision exists.
Then Phase 4: the own-computer context contract completion and the scoped write path with checkpoints
(scoped single-file with a named test first), then Phase 5 (the Droid as a real agent) and Phase 6 (full
acceptance). The one genuinely operator-only decision stays open: a provider path for real scored runs,
which spends credits and is a separate authorisation.

## [2026-12-03 02:51Z] Actor: minimax
**Type:** implementation
**Status:** verified
**Summary:** Built CIPHER / CLOUD as a third Cipher Platform surface on our own harness, proved it with RED-first contracts, a deterministic instrument and a live browser capture, and fixed every defect the gates or the eye found at its cause.
**Details:** The advisor consulted before implementation directed a sweep of every DSH reference before renaming, a small projection-and-navigation slice before mission execution, and a live capture on the isolated Cipher port 8799 with the complete initial screen inspected for residual DSH branding, fabricated readiness, empty or misleading panels and autonomous animation. The rename was done as a rename: `dsh.html`, `dsh.js`, `dsh-task.mjs`, `design-dsh-ui.css`, their test and their live verifier became the cloud equivalents, and the legacy `/api/dsh/state` route stays as mined history. RED first at every step: the Phase 3A surface contract failed 5 of 7 with the branding still present, the nav still pointing at the old page and both cloud modules missing; the 3B/3C parity gate failed with `ERR_MODULE_NOT_FOUND` for the seam; the replay-through-the-seam case failed with `service.invokeForReplay is not a function` because a replay over a copy of the bindings proves only that the copy is deterministic; the provenance case failed with the record naming `minimax-m3.1-flash` as the identity that ran; the motion and one-screen cases failed; the console-scope contract failed 12 of 13 with the module missing; the route-order case failed with the claw lane behind the fixture lane; and the route-table cases failed with `cipher-code` listed twice. GREEN at every step: cloud surface 9/9, cloud task 4/4, parity 10/10, mission-dispatch 8/8, harness kernel 14/14, console-scope 13/13, and a wider regression over model, harness, catalog, roster, cloud, delegation and mission-dispatch at 95/95. The architecture that landed: one harness seam and one approval matrix, with the route layer owning which routes are Cipher-owned and the harness learning nothing about them; the cloud route identity is the thing that actually runs (`fixture/cloud-tier`), never a hosted candidate; the record carries the executing identity and the requested model as two separate fields; the structural weakness patch binds to the requested model profile so it survives fixture execution; and the cloud centre is an instrument - two columns of 407 px, six cards, every list bounded with internal scroll, all six cards inside the 900 px viewport, centre pane not scrolling, zero animations at rest across three samples. Three defects were found BY EYE on the first cloud capture: the inherited chat `blink` animation on a surface whose own stylesheet says no keyframes and no animation property, the receipt-count grammar (none receipts / 1 recorded receipts), and the centre collapsing into a vertical stack that pushed four advertised cards below the fold. Two more were found by measurement: the route table counted four routes while listing `cipher-code` twice and shadowing the claw own code tier, and the claw route order regression removed the resident from the rejected list, which is what produced the MISSION failure in the full suite. The full suite failure was attributed before it was dismissed: `git diff` against HEAD proved the order change was mine, and the pre-existing `captureWork` failure is retained with its dated 2026-12-01 diagnosis. The advisor re-review after the tranche answered: requirements met except finish the project, Phase 3 mostly met at implementation and test level, honest model claims met, inspected visual evidence met for this capture but NOT owner acceptance, records not durable yet - so the verdict is PARTIAL and the next step is Surface B, not project completion. What is NOT claimed: no model was loaded, no provider was contacted, no credits were spent, the real-model gate is NOT_RUN, hosted ids are UNVERIFIED, the operator has not re-accepted the corrected Covert shell, Surface B is still diverged, installation readiness is unproven, and Phases 4, 5 and 6 are unbuilt. The product remains PARTIAL.
**Files:** `E:/pc-manager/src/cloud/{contract,projection,routes}.mjs` (NEW); `E:/pc-manager/src/harness/service.mjs` (NEW); `E:/pc-manager/src/delegation/cloud-adapter.mjs` (NEW); `E:/pc-manager/src/ui/desktop/{cloud.html,cloud.js,design-cloud-ui.css}` (NEW, renamed from the DSH equivalents); `E:/pc-manager/src/ui/desktop/index.html` (nav re-pointed); `E:/pc-manager/src/server.mjs` (cloud dispatch); `E:/pc-manager/src/harness/{kernel,evidence}.mjs` (provenance fields); `E:/pc-manager/src/delegation/{specialist-adapter,fixture-adapter,broker,mission-dispatch}.mjs` (route order, dedupe, substitution label, rejection reason); `E:/pc-manager/scripts/{cloud-phase3-instrument.mjs,verify-cloud-ui-live.mjs,lib/console-scope.mjs}` (NEW); `E:/pc-manager/tests/{cloud-surface-contract,cloud-delegation-parity,cloud-live-console-scope,cloud-task,delegation-route-availability}.test.mjs`; `E:/pc-manager/artifacts/cloud-phase3-2026-12-03T02-02-25-506Z/` (NEW evidence); `E:/pc-manager/artifacts/cloud-ui-live-2026-12-03T02-22-43-591Z/` (NEW evidence); `E:/pc-manager/AGENT_NOTES.md`; `E:/pc-manager/docs/design/2026-12-02-sovereign-harness-design-brief.md`; `E:/pc-manager/src/ui/desktop/CHANGES.md`; `E:/covert-nightshift-integration/.superpowers/sdd/2026-12-01-covert-retro-desktop-recovery/progress.md`.
**Next:** the Surface B slice (WB-01 through WB-08) with its own RED composition controls, before the Phase 4 own-computer write path; then Phase 5, the Droid hardened from a view into an agent with real inputs, sourced findings, approval-routed actions, provenance and a clean negative control; then Phase 6 full acceptance with installation readiness and the disposition of the captureWork defect and the three persistent suite failures. The one genuinely operator-only decision stays open: a provider path for real scored runs, which spends credits and is a separate authorisation.
---

---
## [2026-12-02 20:40] Actor: minimax
**Type:** implementation
**Status:** verified
**Summary:** Built the Phase 2 harness substrate over the existing product code, proved it with a RED-first contract, and ran the Phase 2 instrument green with an honest NOT_A_MODEL_RESULT verdict.
**Details:** The advisor checkpoint on the design brief produced three corrections that changed this pass. (1) Do NOT stall Phase 2 on the four open decisions: none of them blocks the kernel, registry, evidence format or replay, so asking would have triggered the operator's stop-and-wait rule on work that can be proved independently. Phase 2 was therefore built first and the four decisions were then taken in section 10 of the brief with rationale and reversal conditions. (2) The xAI/Grok research was flagged as missing from the evidence index. The honest correction is that prior Grok research exists (docs/OPENCLAW_GROK_MUSE_RESEARCH_20261106.md, cited by the gap and roadmap) but had not been re-verified against current official sources and was absent from the brief's index; it has now been re-verified and published, and the current xAI analogue is Grok Build, an Apache-2.0 open-source coding agent and TUI that runs local-first against your own inference with context assembly, plan review, skills, plugins, hooks, MCP servers and subagents. The 2026-11-06 position stands and is now evidenced: reject the cloud, adopt the autonomy, keep local, and differ by making context assembly a contract with declared scope, grant, observable projection, revocation and a receipted UNKNOWN refusal. (3) The earlier reading of the AGENT_NOTES tail was not the file tail; the real RUNNING LOG anchor is line 249 and it was read before this entry was written. Implementation: src/harness/ with schema.mjs (the six registries, the capability classes and the default policy matrix), registries.mjs (the only way in), evidence.mjs (raw call list plus the content hash of the code measured), replay.mjs (re-executes recorded tool calls and never the model), context.mjs (the own-computer contract: declare, grant, project, refuse UNKNOWN with a receipt, revoke and record), model-adapters.mjs (the role table as hypotheses plus the structural weakness patches as executable checks) and kernel.mjs (the policy gate and the mission loop). The harness binds to the existing workstation tool bus, so the assignment gate, the Authority gate and the receipt ledger still apply: it composes with the product rather than standing beside it. RED first: the contract was written before the implementation and failed with ERR_MODULE_NOT_FOUND for src/harness/index.mjs, exit 1. GREEN: 14/14 contract tests, and a wider regression over model, catalog, roster and harness gates at 30/30. Two defects were found and fixed at the cause rather than papered over: the kernel default-denied reads when no policy entry existed, which contradicted the product law that a registry entry is the read grant, and the workspace projection was refused by the product's own assignment gate with PROJECT_NOT_ASSIGNED because the commissioning default actor glm-zcode no longer owns pc-manager. The fix for the second was to declare the true actor (minimax) and let the gate decide, not to bypass it. The model registry now carries one registry with two tiers: the cloud entries minimax-m3.1-flash and kimi-k3.1-pro with hosted_api_id UNVERIFIED and qualification_scope CLOUD_TIER_NOT_RUN. The Phase 2 instrument ran 13 missions (one per model per role, local arm plus cloud arm) against real machine projections through the product tool bus: phase2_gate PASS, the tool-call sequence reproduced by replay in every run with 0 model calls, 5/5 negative controls refused as required (network denied before the binding, write asked, undeclared scope refused with UNKNOWN and receipted, revoked grant removed from the next projection, ungranted source omitted), and 3 structural-patch refusals recorded in the raw evidence. The provider was a DETERMINISTIC FIXTURE: model_result NOT_A_MODEL_RESULT on every run, network egress NONE, credits spent 0, real_model_gate NOT_RUN. What is NOT claimed: no model was loaded, no provider was contacted, no credits were spent, the CIPHER / CLOUD surface is unbuilt, the write path is unbuilt, the Droid is still a view rather than an agent, installation readiness is unproven, and the operator has not re-accepted the corrected Covert shell. The product remains PARTIAL.
**Files:** `E:/pc-manager/src/harness/{schema,registries,evidence,replay,context,model-adapters,kernel,index}.mjs` (NEW); `E:/pc-manager/tests/harness-kernel-contract.test.mjs` (NEW); `E:/pc-manager/scripts/harness-phase2-instrument.mjs` (NEW); `E:/pc-manager/src/models/registry.mjs` (cloud tier added); `E:/pc-manager/docs/research/2026-12-01-harness-and-ide-research/xai-grok-build-own-computer-research.md` (NEW); `E:/pc-manager/docs/design/2026-12-02-sovereign-harness-design-brief.md` (section 10 decisions taken, evidence index, state note); `E:/pc-manager/artifacts/harness-phase2-2026-12-02T20-31-40-562Z/` (NEW evidence); `E:/pc-manager/AGENT_NOTES.md`.
**Next:** the Surface B slice (WB-01 through WB-08) before Phase 4; Phase 3 CIPHER / CLOUD re-pointed onto this harness; Phase 4 the scoped write path with checkpoints; Phase 5 the Droid hardened from a view into an agent with findings, provenance and a clean negative control; and the one genuinely operator-only decision, a provider path for real scored runs, which spends credits and is a separate authorisation.
---

---
## [2026-12-02 12:55] Actor: minimax
**Type:** checkpoint
**Status:** verified
**Summary:** Held the operator's design checkpoint, applied every correction the advisor required, hardened the D8 gate, and re-ran the canonical full gate.
**Details:** The consolidated design brief was written to `docs/design/2026-12-02-sovereign-harness-design-brief.md` (19,954 bytes, SHA-256 `5f1cc28616d732fe25f1204d0d041bd563a36b517d8c9398d30cec839beb1eee`) covering the six-registry harness kernel, the goal/round/step mission loop, the own-computer context contract, the model-shaped role table and its structural patches, the CIPHER / CLOUD provider adapter, the real-agent Droid contract, the gap-register-to-phase mapping, the end-game plan and four open operator decisions. The first advisor consultation timed out with no answer; the second answered: on track, keep the product PARTIAL, and five corrections. All five are applied rather than filed: (1) the footer gate was narrower than its name - it checked line bottoms and one centre-point owner, so partial side occlusion could pass - and now asserts complete line containment inside the content box with left, centre and right hit tests on every rendered line, re-run GREEN at both viewports (130 checks, 0 failed each); (2) `npm run check:arch` is re-run in `E:\covert-nightshift-integration` because the cited result predated the D8 edits; (3) publication state is reported exactly - no lease is held (`resource_status` returns `activeLeases=[]`, the release calls were `LEASE_EXPIRED` no-ops, so the leases are expired rather than released) and the four artefact entries were RECORDED (`recorded: true`); (4) the research placeholder repair is recorded - 24 leaked backtick-placeholder tokens per file became real backticks in both the published copies and the staged originals, so the published hashes are now `9a011f3b6d1644edd0188a4912edb69b890395ef4e74833380af20d18f253681` and `0256ead36bf27e54cbf17e37225bf57f26c9ceddedf20899df30b5ccbb9ec885`, identical in both locations; (5) the historical Cipher suite failures and six skips are labelled NOT_REVERIFIED. The advisor also confirmed the honest split: the own-computer contract, the model research and the IDE landscape research are SPECIFIED but not implemented, and the DSH mining and CIPHER / CLOUD architecture are DECIDED but unbuilt.
**Files:** `E:\pc-manager\docs\design\2026-12-02-sovereign-harness-design-brief.md` (NEW); `E:\pc-manager\docs\research\2026-12-01-harness-and-ide-research\ide-landscape-and-gap-register.md` (placeholder repair); `E:\pc-manager\docs\research\2026-12-01-harness-and-ide-research\dsh-reference-mining.md` (placeholder repair); `E:\covert-nightshift-integration\tests\e2e\workstation-retro-contract.mjs` (hardened footer gate); `E:\pc-manager\AGENT_NOTES.md`; `E:\covert-nightshift-integration\.superpowers\sdd\2026-12-01-covert-retro-desktop-recovery\progress.md`.
**Next:** take the four open decisions in section 10 of the brief to nomad, then turn WB-01 through WB-08 into a dedicated Surface B implementation slice, and design the Cipher own-computer context contract and the real-agent Droid under the brainstorming gate before any build.
---

---
## [2026-12-02 12:01] Actor: minimax
**Type:** checkpoint
**Status:** verified
**Summary:** Closed the D8 Resource Monitor defect at its cause with a RED-first gate, rebuilt the bundle, and re-ran the real isolated-daemon acceptance to PASS_PHASE1_LIVE_ACCEPTANCE against that new bundle.
**Details:** The run-E capture was inspected by eye and the Resource Monitor footer was clipped mid-sentence, hiding the honesty clause `not exposed by this product` while every gate was green. Root cause measured: the window height is a fraction of the work area (layout.ts 0.1984) while the panel content is fixed-pixel, aggravated by an inner SYSTEM RESOURCES heading the locked reference does not have (18px). The footer needed 155.19px inside a 133.86px content box at 1440x900; its second rendered line (195.52 to 205.52) fell below the content bottom (194.78), and scrollWidth === clientWidth (419/419) so the horizontal-overflow detector could not see it. RED first: the contract now reconstructs the footer rendered line boxes from the DOM Range API, hit tests every line for its painting owner and requires every line inside the window visible content box with the clause as the last words read - proven RED on the unfixed bundle (130 checks, 6 failed, all six the new footer checks). Fix: the duplicated heading and its dead CSS rule are removed and the footer is one line keeping the source, the timestamp and the full limitation. GREEN: contract 130/130 at 1672x941 and 1440x900; the footer probe shows one rendered line with 18.26px clearance at 1440x900 and 26.39px at 1672x941; typecheck and eslint EXIT 0. The rebuilt bundle is `assets/index-DFEehSOA.js`, 4595944 bytes, SHA-256 `8b79f6545289b6d08199daaadfec47d65ef1691b6bdce798525bc73b10c67f1d`. Run F then re-ran the real acceptance under fresh lease `ba5a8783-6f8d-4184-bfc5-d0fc305554f1` with neither repository written during the run: PASS_PHASE1_LIVE_ACCEPTANCE, errors [], ledger_errors [], the four approved GET reads only, two pre-network mutation refusals, 4/4 negative controls REJECTED_AS_REQUIRED, 401 ACCESS_REQUIRED unauthenticated, silent automatic session, daemon ONLINE/state ok, zero console/page/dialog/request failures across the five captured surfaces, all six isolated ports closed, repositories preserved, production listeners unchanged and no generated token files. The Cipher WORK Surface B comparison was re-verified against that run: WB-01 through WB-07 still hold and WB-08 was added - the `00 COMMAND CENTER` left region is completely empty, not merely sparse. The three research deliverables are published into `docs/research/2026-12-01-harness-and-ide-research/` with hashes identical to the staged originals.
**Files:** `E:\pc-manager\artifacts\covert-phase1-live-20261202\acceptance-record.json` (NEW, verdict PARTIAL); `E:\pc-manager\artifacts\covert-phase1-visual-review-20261202\surface-b-review-run-f.json` (NEW); `E:\pc-manager\docs\research\2026-12-01-harness-and-ide-research\` (5 NEW research files); `E:\covert-nightshift-integration\browser\src\desktop\resource-monitor.ts`; `E:\covert-nightshift-integration\browser\src\desktop\desktop.css`; `E:\covert-nightshift-integration\tests\e2e\workstation-retro-contract.mjs`; `E:\covert-nightshift-integration\scripts\probe-resource-footer-metrics.mjs`; `E:\pc-manager\AGENT_NOTES.md`; `E:\covert-nightshift-integration\.superpowers\sdd\2026-12-01-covert-retro-desktop-recovery\progress.md`.
**Next:** hold the advisor checkpoint on the complete design, unified harness, own-computer context contract, DSH-as-reference architecture and end-game plan; then turn WB-01 through WB-08 into a dedicated Surface B implementation slice; design the Cipher own-computer context contract and the real-agent Droid under the brainstorming gate before any build.
---

---
## [2026-12-02 06:23] Actor: minimax
**Type:** checkpoint
**Status:** verified
**Summary:** Recovered the newer Phase-1 live PASS from disk, confirmed its cleanup and zero active leases, and recorded a separate same-viewport WORK Surface B visual rejection with seven bounded findings.
**Details:** The compacted conversation summary was stale relative to repository truth. The existing plan and product implementation already existed, and `artifacts/covert-phase1-2026-12-02T11-01-50-860Z/report.json` (SHA-256 `f31b295d6f8bdeb575c055aba843bda08fae08e3bbe82bc2555ef60046d8562d`) already reported `PASS_PHASE1_LIVE_ACCEPTANCE` at 2026-12-02T11:02:45.878Z with no errors, four allowed reads, silent same-device authentication, negative controls, honest degraded/unavailable states, clean browser observations, and repository/process/token preservation. I did not repeat the heavy run. A fresh read-only resource.status returned `activeLeases=[]`; a fresh TCP census returned no listeners on 4174, 4780, 4781, 4782, 4898, 8799, 8741 or 8788. Separately, I inspected the full 1440x900 and 1440x2214 WORK captures, degraded/unavailable/CHAT states, real Covert UI, both owner-approved 1440x900 Surface B references, and the 3x command-center crop. The new `surface-b-review.json` records VISUAL_ACCEPTANCE_NOT_GRANTED and WB-01..WB-07: absent three-column mission anatomy, mission rail/objective/gates, 60-step timeline, RUN/RESOURCES surface switch, resource/model/memory substrate, curated event feed, plus the bounded first-run Covert visual limitation. The advisor was consulted before this decision but timed out; the decision is grounded in direct report and image evidence, not advisor assent. Worker Mesh assignment.check returned ALLOWED for both owned projects. No product source was edited and no model/provider/production/installation action occurred.
**Files:** `E:\pc-manager\artifacts\covert-phase1-visual-review-20261202\surface-b-review.json` (NEW); `E:\pc-manager\AGENT_NOTES.md` (current status and this checkpoint).
**Next:** minimax completes the three research deliverables, then holds the unified-harness/own-computer/real-Droid/end-game advisor checkpoint before planning the Surface B and next sovereign-platform implementation tranche.
---

---
## [2026-12-02 01:25] Actor: minimax
**Type:** checkpoint
**Status:** done
**Summary:** Corrected the last Covert retro shell composition defect (D7b), closed the Phase 1 technical gates at both viewports, and published a PARTIAL acceptance record and Worker Mesh receipt.
**Details:** The full-surface inspection at 1440x900 found ENVIRONME / NT — the laptop label column broke ENVIRONMENT mid-word while every gate was green. Root cause measured, not guessed: the label track was 16.79% of the window, so at 1440x900 it left 71.95px of usable text width while ENVIRONMENT measures 79.85px. Fix: the track is floored at min-content, the label only breaks at spaces, and both label/detail pairs share one grid so every detail cell starts at the same x; the reference viewport track is unchanged at 114.672px. The new contract gate reconstructs each rendered label line from the DOM own line boxes and requires whole words only; it was proven RED on the unfixed bundle before the fix and GREEN after. Evidence: contract PASS 118 checks / 0 failed at 1672x941 and at 1440x900; 69/69 focused controls; typecheck EXIT 0; geometry within 3px of the reference target table; resize probes EXIT 0; bundle `assets/index-DPYwv0JM.js` SHA-256 `b30dd2f680df78381c29d5fc12b935c8921bf84607ff6fc64d82cf444cab3f45`. Worker Mesh receipt `69a731db-ffa3-4eb6-b3d8-ab464a0decd5` was published with verdict PARTIAL — operator visual acceptance is NOT granted, the real isolated-daemon acceptance with a fresh lease is still open, and the reference wallpaper logo, nav list and tab row remain open divergences that were not faked.
**Files:** `E:\pc-manager\artifacts\covert-phase1-corrected-20261202\acceptance-record.json` (NEW, 9,466 bytes); `E:\pc-manager\AGENT_NOTES.md`; `E:\covert-nightshift-integration\browser\src\panels\cipher-laptop.ts`; `E:\covert-nightshift-integration\browser\src\desktop\desktop.css`; `E:\covert-nightshift-integration\tests\e2e\workstation-retro-contract.mjs`; `E:\covert-nightshift-integration\scripts\probe-laptop-label-metrics.mjs` (NEW); `E:\covert-nightshift-integration\.superpowers\sdd\2026-12-01-covert-retro-desktop-recovery\progress.md`.
**Next:** run the real isolated-daemon acceptance with a fresh Worker Mesh lease, capture Cipher full-WORK Surface B, then land the three research deliverables before the advisor checkpoint.
---

---
## [2026-12-01 06:12] Actor: minimax
**Type:** checkpoint
**Status:** done
**Summary:** Published the superseding FAILED visual/product acceptance receipt and preserved the earlier technical PASS as history.
**Details:** Worker Mesh assignment_check returned ALLOWED for the correction receipt. Receipt `a7d3244e-c85c-42a0-88cf-a55e7dea2617` was published at 2026-12-01T12:12:46.513Z under the original `covert-phase1-final-gates-20261201` mission with `inputRef=ae52e76a-fa37-4001-ac15-8425c008da6b`, verdict FAILED, the exact Covert and Cipher visual defects, retained bounded test evidence, and all remaining gates. The new rejection record parsed successfully and its SHA-256 is `155435989df2964e4cdf8a4de1034dba72995a3e3862cc638851382eb1d36b1f`. Cipher status count increased from 498 to 499 only through the new untracked rejection artifact; Covert remained at 18. No product source or Git-index mutation occurred.
**Files:** `E:\pc-manager\AGENT_NOTES.md` — correction receipt identity and this checkpoint recorded. Worker Mesh receipt database — new correction appended, prior receipt retained.
**Next:** minimax traces Covert's actual UI entry point, imported shell, bundle composition, and running acceptance route to identify why the rejected dashboard executed.
---

---
## [2026-12-01 06:06] Actor: minimax
**Type:** event
**Status:** done
**Summary:** Recorded nomad's binding visual rejection and superseded the premature Phase-1 product-closure state without erasing the bounded technical evidence.
**Details:** Re-inspected the locked Covert reference, rejected Covert capture, both owner-approved Cipher Surface B references, and the three insufficient Cipher captures. `covert-connected.png` is the old blue resident dashboard, not the standalone green phosphor movable-window IDE. The three Cipher images are only cropped `00C COVERT WORKBENCH` panels (1652x374, 1652x374, and 1652x343), so full WORK fidelity remains unproven. Updated CURRENT STATUS to UNFINISHED / VISUALLY REJECTED and recorded the separate Cipher Platform, Covert Coder, DSH, Covert Engine, and read-only WORK-panel boundaries. Preserved the 28/28 focused Cipher result, 25/25 Covert controls, real route/protocol acceptance, independent nine-gate audit, and exact 557/548/3/0-cancelled/6-NOT_TESTED suite totals strictly as bounded technical evidence. Worker Mesh assignment_check returned ALLOWED for this journal/evidence correction. Current Git observations are Cipher HEAD cf5d745 with 498 dirty/untracked entries and Covert HEAD 7e417a1 with 18; both staged diffs are empty. No product source, service, model, provider, download, deployment, installation, or Git-index mutation occurred.
**Files:** `E:\pc-manager\AGENT_NOTES.md` — current status corrected and this event appended; `E:\pc-manager\artifacts\covert-phase1-visual-rejection-20261201\rejection-record.json` — new hashed visual findings, product boundaries, retained technical evidence, open gates, and exact next action.
**Next:** minimax publishes a superseding FAILED product/visual acceptance receipt under the original final-gates mission, then traces the executed Covert source-to-bundle-to-browser lineage before proposing or making a UI repair.
---

- [2026-11-30 23:10] Actor: minimax - Type: Phase-1 mission receipt - Status: verified/final-goal-closure-pending - Summary: Worker Mesh published bounded PASS receipt `ae52e76a-fa37-4001-ac15-8425c008da6b` at 2026-12-01T05:10:07.112Z for `covert-phase1-final-gates-20261201`. Details: the receipt binds Cipher HEAD cf5d745bd7a3cf4528491382e998f27a6d1feda1 and Covert HEAD 7e417a12b8c6732b5d4b4f4a0a4b7eca8b6815f4 to the live acceptance, independent nine-gate audit, final journal-only delta, focused controls, and exact 557/548/3/0-cancelled/6-skipped suite totals. It preserves the three live-engine failures, six NOT_TESTED skips, retained L: scratch, absent independent PNG interpretation, and unproven prompt-fallback/installation/later-phase scope. Next: rerun the journal-only gate after this receipt append, mark the final todo complete, close only tg_lr25skfg8jmx2jusz0, and deliver the evidence.

- [2026-11-30 23:02] Actor: minimax - Type: Phase-1 journal-delta closure - Status: verified/receipt-and-goal-closure-pending - Summary: the only repository-content delta after the independent audit is AGENT_NOTES.md; all other Cipher content and all Covert content are preserved, and cleanup still passes. Details: `artifacts/covert-phase1-final-audit-20261201/post-journal-audit.json` reports PASS_PHASE1_JOURNAL_ONLY_DELTA at 2026-12-01T05:01:18.612Z with zero errors. Cipher without AGENT_NOTES.md exactly matches the 486-file pre-journal baseline; the complete dirty state remains 487 files, HEAD cf5d745bd7a3cf4528491382e998f27a6d1feda1, index SHA-256 326f605158fd7a5666440b455f40b86f0162de004339c0cb44d8d659336572ab and empty staged diff. Covert remains exactly at the acceptance-after state, including 18 dirty/untracked files and index SHA-256 9059fafdbd7d3579448db8d78c8f8e6a28257080d3c2619b4f420e5c7f4fa333. Fresh netstat and TCP-connect probes show all six isolated ports closed; production listeners remain unchanged and empty; both generated token paths remain absent; Worker Mesh resource_status at 2026-12-01T05:00:27.502Z reports zero active leases. Correction to the preceding entry: the final baseline-bound nine-gate audit timestamp is exactly 2026-12-01T04:50:59.780Z, not the approximate 04:47Z written there. No product source or Git-index mutation occurred during closure. Next: rerun this same journal-only gate after the final append, publish the bounded mission receipt, close tg_lr25skfg8jmx2jusz0, and deliver exact evidence and limitations.

- [2026-11-30 22:45] Actor: minimax - Type: Phase-1 independent closure audit - Status: verified/journal-delta-pending - Summary: the real isolated acceptance and all nine independent specification §9 gates pass, with exact suite limitations and no remaining live-acceptance blocker. Details: final run `artifacts/covert-phase1-2026-12-01T03-38-17-556Z/report.json` is PASS_PHASE1_LIVE_ACCEPTANCE with `errors=[]`, four-route reads, two pre-network mutation refusals, unauthenticated HTTP 401, automatic same-device session establishment, only GET in Cipher browser requests, and empty console/page/dialog/request-failure arrays in all four observations. Fresh complete suite: 557 tests / 548 pass / 3 fail / 0 cancelled / 6 skipped / 0 todo in 319953.2178 ms; the added regression passed and `new_failures=[]`, while the three known live-engine failures and six NOT_TESTED skips remain. Independent auditor `artifacts/covert-phase1-final-audit-20261201/run-audit.mjs` reclassified 38 adapter rows and 84 Covert UI rows against 319 actual authority events and current OPERATION_POLICY: zero adapter/UI errors, 101 consumed + 101 execution-success receipts, zero self-approval and zero non-read receipts. It also verified honest DEGRADED/DEGRADED and UNAVAILABLE/READ_FAILED states, removed WORK QR/manual-recovery contracts, retained honest CHAT failure state, exact bundle/source hashes, seven sanitized evidence files, all six isolated ports closed by two methods, no surviving process candidate, absent generated token files, unchanged empty production listener snapshots, and zero active Mesh leases. The first audit run failed only because added worktree metadata was included in the expected public snapshot projection; the hashes matched, the projection was corrected without weakening any check, and the rerun passed. A root-file pathspec was then corrected so the pre-journal baseline excludes exactly AGENT_NOTES.md (486 files versus 487), followed by another full nine-gate PASS at 2026-12-01T04:47Z. No product source, Git index, production service, model, provider, download, installation or deployment was changed by this audit. L:/CipherScratch/covert-phase1-2026-12-01T03-38-17-556Z-24488 remains retained because recoverable deletion was previously denied; no permanent deletion was attempted. Next: prove the sole post-audit repository-content delta is this journal, publish the bounded mission receipt, close only goal tg_lr25skfg8jmx2jusz0, and deliver installation/prompt-fallback and visual-review limitations.

- [2026-11-30 21:19] Actor: minimax - Type: Phase-1 lifecycle recovery and status-wait root-cause repair - Status: verified/final-gates-pending - Summary: preserved the completed six-listener Covert lifecycle repair and fixed the verifier's false async-predicate wait with deterministic RED/GREEN evidence. Details: the operator-authorized Mesh transfer left Covert ACTIVE to minimax; six Covert `unload` literals are now `pagehide`, browser TypeScript and local Vite build passed, facade/lifecycle controls are 25/25, and exact bundle identity is recorded in `artifacts/covert-unload-hardening-20261201/repair-record.json`. The prior fresh complete suite is 556 tests / 547 pass / 3 fail / 0 cancelled / 6 skipped; failures remain the three live-engine cases and skips remain NOT_TESTED. A new instrumented live run (`artifacts/covert-phase1-2026-12-01T02-49-36-573Z/report.json`) captured `matched:false` followed by `DEGRADED`, proving the old async `page.waitForFunction` predicate could return false instead of establishing UNAVAILABLE. Installed playwright-core 1.63.0 `lib/coreBundle.js:24385-24427` shows the Promise-assimilation path. Added `tests/covert-phase1-browser.test.mjs`: RED 0/1 with the same false/DEGRADED mismatch, then changed only `scripts/covert-phase1-browser.mjs` to use the existing awaited Node `waitFor` and assert the same actual response; GREEN 1/1 and complete focused Cipher Phase-1 controls 28/28. Evidence `artifacts/covert-status-wait-repair-20261201/diagnosis.json`, `red.log`, `green.log`, and `focused-phase1.log`; harness SHA-256 `58889b1c74f89c5ee5d7be5d4f79c52ec71e4ff372ef81341b02008d5327b1a9`. Diagnostic lease `585dcf68-ce28-4a42-88ea-5c373889152c` is RELEASED; all isolated ports closed and both repositories/production listeners preserved. No model load, provider chat, production restart, download, commit, staging or installation occurred. Next: fresh complete suite, fresh real isolated acceptance, final process/port/lease/repository audit and exact limitations.

- [2026-11-29 18:26] Actor: minimax - Type: session recovery checkpoint - Status: verified/planning-resume-pending - Summary: recovered MiniMax Code session `mvs_889cdfeacf5345c2b124f7cb22430043` and grounded the approved Covert Phase-1 specification and current repository state without source mutation. Details: prior session ended with `output_limit_exhausted` while attempting to write the implementation plan; its recorded scratchpad file is absent. Read the master handoff, current journal, approved spec, Covert AGENTS, and blocker rules. Live Worker Mesh `assignment_check(project=pc-manager, mode=mutate)` returned ALLOWED. Verified Cipher at `E:\pc-manager`, branch `feature/plum-circuit-r5-hands`, HEAD `cf5d745bd7a3cf4528491382e998f27a6d1feda1`, with 29 modified tracked files plus preserved untracked state; Covert remains at `E:\covert-nightshift-integration`, branch `feat/cloudflare-workers-ai-glm-20261106`, HEAD `7e417a12b8c6732b5d4b4f4a0a4b7eca8b6815f4`, with no tracked modifications and 11 preserved untracked files. No Covert Phase-1 implementation-plan file exists under `docs/superpowers`; no tests were rerun, no services/models started, no source edited, and no Git index changed. The stored 532/527/0/5 suite result is prior evidence, not a current-session run. Next: operator finishes supplying materials; explicitly recheck pairing-UI locations and Covert OPERATION_POLICY ledger classification, then invoke writing-plans, save the approved implementation plan, and begin its first RED test.

- [2026-11-29 08:44] Actor: minimax - Type: operator-requested USB relevance audit - Status: verified/historical-reference-only - Summary: inspected the nine operator-named D: directories read-only and saved a sanitized relevance report on healthy L:. Details: D: Lexar FAT32 currently reports Healthy/OK with 2,669,031,424 B free, but historical receipts document it as fragile and not a durable DR target. Found no current Cipher/Covert source replacement. `CovertDesktopWindowStartupRepair-20261018` contains a useful historical installer lesson: an early stale embedded-payload failure was followed by Tauri bundle-marker provenance proof at source HEAD f4a98824, but current installation still requires actual embedded-payload verification and installed-window acceptance. `COVERT_HOST_ARCHIVE/INDEX.md` says offload only, never active source/runtime and not durable backup. `NOMADIC-LABS-CRITICAL-20261124` is historical workstation/config backup with credential-bearing files deliberately unopened. STILLWATER ZIP receipt is separate game lineage with restoration_tested=false and missing_external_saves=true; no game files inspected beyond that receipt. `CovertRuntimeProbe20261021` contains only an unexecuted node.exe. `FOUND.000` initially had four CHK files but was absent before the signature read and remains absent; minimax did not delete/rename/move it and no content was read. Sanitized report `L:/CipherScratch/usb-inventory-20261129/usb-relevance-audit-20261129.json`. No executable, installer, private session archive, large hash, USB mutation, or source recovery occurred. Next: finish the approved Covert Phase-1 implementation plan with the embedded-payload/installation acceptance lesson retained.

- [2026-11-28 20:27] Actor: minimax - Type: Covert Phase-1 design approval + specification - Status: design-approved/written-spec-review-pending - Summary: nomad approved the read-only Covert cohabitation design in questionnaire `ask_c13968eb28b73a297b4f7341`; the bounded specification is written and clean, with no implementation started. Details: inspected `src/covert/workbench-client.mjs`, deterministic stub tests, historical live proof, current Covert AGENTS/architecture/start/authority/operation-policy/route-map contracts, actual Covert branch `feat/cloudflare-workers-ai-glm-20261106` HEAD `7e417a12b8c6732b5d4b4f4a0a4b7eca8b6815f4`, current absent listeners, typed frontend/dependencies, and public review Issue #38. The existing client is not wired into the daemon/WORK and its `callApproved()` self-approval path will be made fail-closed. Spec `docs/superpowers/specs/2026-11-28-covert-phase1-readonly-design.md` defines only four allowlisted GET routes, a bounded authenticated `/api/covert/status`, WORK `00C COVERT WORKBENCH`, 2,000 ms single-flight/TTL, no generic proxy, and a real isolated Covert stack/browser/request-ledger acceptance. Covert remains independent; no Covert source mutation, production launch/restart, model load, download, generic mutation, commit, staging, or handoff. Self-review fixed projection/TTL bounds, DEGRADED semantics, and scratch-fixture versus product-commit wording. Gate `artifacts/covert-phase1-design-gate-20261128.json`: 1/1 clean. Next: nomad reviews the written spec; only after approval invoke writing-plans.

- [2026-11-28 19:35] Actor: minimax - Type: bounded mission receipt - Status: verified - Summary: Worker Mesh recorded milestone `cipher-verification-cache-20261128` as VERIFIED, entry `237070c4-1f5d-48a1-9167-653dfee43b7e`, with full-suite, cache, L3, DSH and handoff evidence; authorityEffect NONE and the broader goal explicitly remains open. No handoff was posted.

- [2026-11-28 19:29] Actor: minimax - Type: advisor-driven provenance correction - Status: verified - Summary: refreshed the full-suite source manifest after the final CHANGES edit and proved the suite report links to the new aggregate. Details: final advisor review accepted L3 closure, DSH evidence and cache measurement while flagging that `src/ui/desktop/CHANGES.md` changed after the first manifest. Regenerated all 441 source/script/test/package entries; final aggregate SHA-256 is `eb02edd9eb347f0e4ad08954b591923e3b483b75127f2aef63664aabb24642fc`, superseding the earlier `a7d2721b...d9` value recorded in the historical 19:16 entry. CHANGES SHA-256 `35e3a5893b5807923b2e82956395288f5b3cfb1a6a072e8b7151431696e3483f`; only delivery documentation changed after the suite, not tested executable behavior. Updated `artifacts/full-suite-post-l3-cache-20261128.json` with prior/current aggregate provenance. Independent parse check reports `aggregateMatches:true`, 441 files, verdict PASS_FULL_SUITE, totals 532 / 527 / 0 / 5. Advisor also confirmed optimization, Covert/Direction-A/MCP and larger real-project acceptance remain open; no new goal is needed and the active goal stays open.

- [2026-11-28 19:16] Actor: minimax - Type: full-suite verification + handoff closure - Status: verified - Summary: the complete suite is green at 532 tests / 527 pass / 0 fail / 5 skipped, with exact source identity, released MODEL lease, and final integrity evidence. Details: fresh MODEL lease `ab33374d-6edc-419d-9928-da299bb400a8` granted for `full-suite-post-l3-cache-20261128`; `npm test` exited 0 after 298.250022 s. The corrected L3 live case passed again in 52.2730431 s and all 11 cache contracts passed in-suite. Five skips are the known supervisor fixture `spawn UNKNOWN` scenarios and remain NOT_TESTED, not passes. Post-run census found only pre-existing production 8741 PID 16700 and R7 8788 PID 18488; lease released. Hashed 441 exact source/script/test/package files into `artifacts/full-suite-source-manifest-20261128.json`, aggregate SHA-256 `a7d2721b96fe1697f282743170302aa7b7979e701c2df08e7f8089f4173292d9`. Full report `artifacts/full-suite-post-l3-cache-20261128.json`. Updated `docs/CIPHER_MASTER_HANDOFF_20261126.md` with active goal `tg_x0kewx80fimwy7z0np`, direct ownership/stale-ledger distinction, DSH, L3, cache, full totals and next scope; updated `src/ui/desktop/CHANGES.md` with v05. Final `git diff --check` no errors; corruption gate 7/7 clean (`artifacts/final-integration-gate-20261128.json`); journal gate only two old opencode em-dash findings and zero new after replacing abbreviated cache hashes with full digest (`artifacts/agent-notes-gate-20261128.json`). No commit, Git-index mutation, production restart, model/provider change, engine-source edit, download, or deployment. Next: independent advisor review and milestone delivery, then Covert controlled contracts / Direction-A-MCP and a larger real-project loop; the full sovereign-platform goal remains active.

- [2026-11-28 18:35] Actor: minimax - Type: live cache measurement + instrument correction - Status: verified - Summary: the lease-gated R7 versus thinking-tree measurement completed with exact raw evidence, honest whole-prompt-versus-growing conclusions, and verified resource cleanup. Details: fresh MODEL lease `a365445c-0881-4a12-b595-8669e5dd9b0e` granted for `prefix-cache-measurement-20261128`; both engines ran sequentially on isolated 8798/8797 with the identical LFM2 distill (size 1,563,669,920 B; runtime-reported SHA matches canonical `ecba92ebe421f903dda449c1aac056a42186b590a8041979b92d57a0ee50d96e`). R7: `enabled:false`, COLD_PATH and 0 reused tokens on all turns. Thinking-tree: identical turn 2 `STATE_HIT/RESTORED`, 2,560/2,653 tokens = 96.5%, wall ratio 9.55x; growing-suffix turn 3 `STATE_MISS/COLD_PATH`, 0 tokens. Conclusion: WHOLE_PROMPT_IDENTITY_CONFIRMED, NOT growing-prefix reuse; wall ratio is descriptive, not independent performance proof. Initial normalized report incorrectly said zero because it read `json.state` instead of `json.engine.state`; raw responses preserved the truth. Added RED/GREEN positive and negative controls plus offline rescoring; final cache tests 11/11. Missing state now stays null and yields REUSE_NOT_REPORTED, never fabricated NO_REUSE_OBSERVED. Rescored without another model run into `artifacts/prefix-cache-measurement-2026-11-28T23-55-08-481Z-rescored.json`; original report preserved. Both owned children required forced cleanup after the graceful deadline; independent census shows only pre-existing 8741/8788 listeners, lease released at 2026-11-29T00:11:57.925Z, and both generated token files removed. Saved reusable skill `C:/Users/Grey_/.agents/skills/failure-probe-normalizer-raw-envelope/SKILL.md`. No production restart, model/provider change, engine-source edit, download, or commit. Next: full-suite MODEL lease and rerun, then final handoff/evidence; growing-prefix engine work remains separate after ledger reconciliation.

- [2026-11-28 17:46] Actor: minimax - Type: cache-harness RED/GREEN repair - Status: verified/live-run-pending - Summary: the prefix-cache harness now has honest lease, evidence, identity, and cleanup contracts; 8/8 synthetic tests pass and no live cache engine has started yet. Details: initial RED was 7 tests / 3 pass / 4 fail for missing cache-specific active-lease validation, raw request/response retention, actual shutdown reporting, and startup-failure cleanup; artifact-identity RED was 8 / 7 / 1. Implemented `assertCacheLease`, `smallArtifactIdentity`, exact raw evidence on every turn, owned-engine startup handles, actual post-finally cleanup results, open-port failure, and harness/test/executable SHA-256 identity. The LFM2 model uses canonical registry receipt `ecba92ebe421f903dda449c1aac056a42186b590a8041979b92d57a0ee50d96e` plus current size 1,563,669,920 B; no degraded-E whole-model hash was attempted. Final `node --test tests/prefix-cache-probe.test.mjs`: 8/8 pass. Evidence `artifacts/prefix-cache-harness-repair-20261128.json`. Preflight: 6,065,319,936 B free RAM, R7 executable 747,008 B, thinking executable 11,784,704 B, tokenizer present, no 8797/8798 listener. Next: request a fresh cache-specific MODEL lease in a separate command, then run the two engines sequentially and verify cleanup before releasing it.

- [2026-11-28 17:04] Actor: minimax - Type: L3 root cause + fixture repair - Status: verified/final-suite-pending - Summary: the intermittent L3 S8 `done` versus `exhausted` failure was a flawed test premise, not a demonstrated `runGoal()` budget defect; all three L3 cases now pass. Details: confirmed the existing R7/Gemma engine on 8788 (PID 18488) and production daemon 8741 (PID 16700) without restarting either. The original live fixture called its reply marker secret, but a direct `buildAttemptMessage()` probe returned `markerDisclosedInPrompt:true`; the model could legitimately repeat the criterion and pass. The unchanged fixture passed an isolated rerun in 42.181966 s, proving nondeterminism. Replaced the text marker with an absent-file acceptance criterion under an approved answer-only/no-tool step, retained real engine accounting and hook assertions, and added exact FAILED filesystem checks plus missing-file persistence. Granted MODEL lease `0e4b70f6-3ccf-4edf-be5d-a263e6bfb32e`, ran `node --test tests/l3-goal-recovery.test.mjs`: 3/3 pass, live case 89.0681384 s, total 103.2656414 s; lease released and only pre-existing 8741/8788 listeners remain. Evidence `artifacts/l3-s8-fixture-repair-20261128.json`. Also made `scripts/plan-mode-lease.mjs` requestedAction/note mission-accurate. No product goal-loop change, engine-source edit, production restart, model swap, provider change, or commit. Next: repair cache-harness cleanup/evidence capture with synthetic RED/GREEN tests, request a fresh cache-specific MODEL lease, run R7 versus thinking-tree, then rerun the full suite.

- [2026-11-28 13:11] Actor: minimax - Type: delegation repair + full verification - Status: verified - Summary: all three delegation baseline failures are closed and the full suite is green at 513 tests / 508 pass / 0 fail / 5 skipped. Details: distinguished unmapped routes from mapped-but-unreadable registries in `src/delegation/opencode-adapter.mjs` with optional route-set injection; added test-only `src/delegation/fixture-adapter.mjs` for `cipher-code` under `CIPHER_DELEGATION_FIXTURE=1`, using real owned Node children and existing event contract; wired kind/model/routeState/spawn/cancel/status and preserved active-run provenance in `broker.mjs`; marked `local-fixture` as local permission class. Route tests 4/4, lifecycle tests 2/2, full mission file 8/8 including unchanged external completed-mission control; fixture orphan census 0. Evidence `artifacts/delegation-route-repair-20261128.json`. No provider calls, model load, production route substitution, or commit. Also saved official Kimi/MiniMax benchmark `docs/KIMI_MINIMAX_BENCHMARK_20261128.md` with primary sources and local-first adoption/rejection decisions. Next: isolated R7 prefix-cache measurement with a fresh MODEL lease, then established DSH Direction-B.

- [2026-11-28 12:12] Actor: minimax - Type: implementation + verification - Status: verified/next-slice - Summary: model/runtime truth slice implemented and fully evidenced; only three delegation failures remain. Details: added `src/models/registry.mjs` canonical evidence and `artifact-identity.mjs` streamed SHA with Cipher-owned persistent cache (path+size+mtime+first/last-content fingerprints); roster/catalog now consume registry identity, R7 admits qwen2/qwen35, `swapToTier` verifies before writing state, boot uses cached-only identity, and `selectModelRoute` awaits `verifyModelRoute` with repaired-artifact activation recovery. New tests: 16/16 model-truth including persistent boot selection and changed-byte invalidation; 11/11 existing model-binding; 15/15 turn-state after correcting test to count unique turn IDs and retain closed measurements. Final `npm test`: 509 tests / 501 pass / 3 fail / 5 skipped; remaining failures are routeAvailability UNKNOWN-vs-UNPUBLISHED and two external-specialist lifecycle cases. `git diff --check` clean; corruption gate every new file clean, four flagged files match pre-existing baseline. Evidence `artifacts/model-runtime-truth-20261128.json`; audit/design/plan/master handoff/CHANGES updated. DeepSeek/GLM feasibility: pinned llama.dll contains deepseek2/glm4/cohere2moe/lfm2moe while R7 family gate excludes them; no download or engine edit. nomad explicitly assigned all Cipher engine/harness/model work to minimax, so no further worker handoff is used. Next: repair delegation with deterministic local lifecycle fixtures, then isolated cache measurement and established DSH Direction-B.

- [2026-11-28 09:18] Actor: minimax - Type: audit + implementation plan - Status: verified/in-progress - Summary: complete model/runtime evidence audit saved and the model-truth implementation slice is authorized. Details: inspected current roster/catalog/profile code, `E:\CipherHome\state\model-certifications.json`, R7/Qwen/first-inference certificates, North Phase-A and GLM receipts, historical Qwen/LFM3 qualifications, InternVL R1 V1-V5 evidence, cache records, and current artifacts under E:/L:/C: model stores. Confirmed three current model-level pins (Gemma E4B, Qwen3.5-4B, LFM3-Omni), historical Qwen2.5/LFM3 qualifications, North real-block-only qualification, and InternVL exact model/projector hashes on L:. Found current integrity failures: C: Qwen2.5 fresh SHA `e96d5c96...762c` != accepted `3da3afe6...b460`; LFM2.5 recovery is 453,693,440 B vs pinned 1,246,253,888 B; WhiteRabbit is 41,381,888 B with no qualification receipt. Current Qwen35 runtime binary does not match its adjacent certification record and needs recertification. E: hash attempts timed out; no fresh E: digest claim made. Wrote `docs/MODEL_RUNTIME_AUDIT_20261128.md`, `docs/superpowers/specs/2026-11-28-model-runtime-truth-design.md`, and `docs/superpowers/plans/2026-11-28-model-runtime-truth.md`; advisor reviewed the evidence/sequence before these artifacts were written. No production/model/provider/engine changes. Next: implement canonical registry + streamed identity verifier + fail-closed selection with synthetic tests, then measured cache and established DSH Direction-B work.

- [2026-11-27 07:36] Actor: minimax - Type: implementation checkpoint - Status: verified/in-progress - Summary: PLAN MODE store, drafting, and fail-closed goal gates are implemented and tested; ordered execution is next. Details: nomad explicitly authorized implementation and administrative ownership. Pre-implementation suite measured 433 tests / 421 pass / 6 fail / 6 skipped; failures recorded as live-engine (2), engine-dependent L3 (1), and delegation/adapter (3). Added `src/plan/store.mjs` immutable revisions/hash/approval/supersession, `src/plan/draft.mjs` JSON-only non-executing drafting, and `src/plan/goal-binding.mjs` trusted approval binding. `src/goals.mjs` now preserves `cipher.goal/1` with additive binding and blocks legacy direct runs; `src/server.mjs` returns 409 before unapproved HTTP runs. Tests: 19/19 store+draft, 24/24 goal/gate, 2/2 offline L3 recovery. Existing L3 fixtures approve real plans without weakening engine-budget assertions. Operator's same-device rule reconfirmed: no pairing token, QR, or manual pairing on the laptop. Files: new `src/plan/*`, `tests/plan-*`, `tests/plan-fixtures.mjs`; modified `src/goals.mjs`, `src/server.mjs`, `tests/l3-goal-recovery.test.mjs`, `AGENT_NOTES.md`. Next: ordered step runner and plan-step trace/receipt propagation, then routes and WORK UI.

- [2026-11-27 06:17] Actor: minimax - Type: plan / advisor review - Status: awaiting operator decision - Summary: PLAN MODE v2 supersedes v1 and is ready for nomad's APPROVE / MODIFY / REJECT decision. Details: recovered the canonical repository state at `cf5d745`, verified Worker Mesh ownership and mutate eligibility, reviewed `opencode`'s concurrent v1 without overwriting it, and wrote `docs/superpowers/plans/2026-11-27-plan-mode-v2.md`. Three advisor passes guided the revision: bind to Cipher `g_...` goals rather than MCode sessions; keep `cipher.plan/1` decisions separate from `pending.mjs`; fail closed on unapproved legacy goals; derive Authority classes from the registry; include drafting, ordered steps, trace/receipt binding, WORK approval, and isolated live evidence. The live proof now stays local: certified resident on 8798, daemon 8799, scratch home/mission, a separate scratch `fs_write` grant, and two verified files. Delegated execution remains a separate gate limited to local or existing DSH-configured endpoints. The MODEL lease SDK path is unresolved, so no lease grant means no engine start. Files: `docs/superpowers/plans/2026-11-27-plan-mode-v2.md` - created and advisor-reviewed; `AGENT_NOTES.md` - current status plus this entry. Next: nomad decides on v2; no implementation before approval.

- [2026-11-26 21:46] Actor: opencode — Type: checkpoint — Status: verified — Summary: PLAN MODE plan-of-record v1 written and bound to the active goal; Kimmy in-place lane rechecked with no error recurrence. Details: created `docs/superpowers/plans/2026-11-26-plan-mode.md` (`pl_20261126_plan_mode_v1`, version 1) bound 1:1 to goal `tg_x0kewx80fimwy7z0np`, session `mvs_30a6f41177dd4b9bb1cb6710a738a7cd`, normalized objective SHA-256 `bdc43d1f924b76fa05218754a8eaf96d643ebad03547808f08810bde2f56a242`. The artifact defines the immutable plan ledger, the draft→awaiting→approved/modified/rejected→running→verifying→done state machine, a `PLAN_APPROVAL_REQUIRED` gate in both `runGoal()` and `/api/goals/:id/run`, pending-ledger `modify` as a new revision (never an in-place edit), plan-step IDs in attempts/traces/receipts, and the WORK approve/modify/reject card contract with tablet read-only. It remains DRAFT; no implementation step was started. Re-read MiniMax session read-only at 21:46: 129 messages; lines 125 and 128 are successful Kimmy `toolUse` with usage 228,380 and 230,220 tokens and normal `chatcmpl-…` responseIds; DB `status=started`, `error_message=null`, `error_code=null`, `effectiveModelThinking={"effort":"high"}`, model/context/max-out unchanged; `llm-call.json` still records the original `thinkingLevel=max` request and no raw SSE terminal `finish_reason` was captured. Branch/HEAD re-verified `feature/plum-circuit-r5-hands` / `cf5d745bd7a3cf4528491382e998f27a6d1feda1`. Files: `E:\pc-manager\docs\superpowers\plans\2026-11-26-plan-mode.md` — created; `E:\pc-manager\AGENT_NOTES.md` — current status + this entry. Next: operator records APPROVE / MODIFY (v2) / REJECT on that exact revision; only after approval may the six implementation steps begin under scratch `CIPHER_HOME`; until then no `runGoal`, engine, 8741/8788, production daemon, DSH consult, or `E:\CipherHome` work.

- [2026-11-26 21:43] Actor: opencode — Type: audit — Status: verified — Summary: MiniMax `nvidia-2`/Kimmy in-place `high` effort remains alive; direct Mesh confirms pc-manager mutate authority. Details: session `mvs_30a6f41177dd4b9bb1cb6710a738a7cd` DB state `status=started`, `error_code=None`, `thinking={'effort':'high'}`, model/ctx/max_out unchanged; messages.jsonl tail (129 lines) shows successful Kimmy `toolUse` at lines 125 and 128 with non-zero usage and normal responseIds, no recurrence of `Stream ended without finish_reason`; no raw SSE terminal proof captured yet. Direct stdio Mesh `assignment.check(project=pc-manager,mode=mutate)` returned `ALLOWED / ACTIVE_ASSIGNMENT_MATCH / source=operator-explicit-20261124-pc-manager-to-minimax / updated=2026-11-25T00:12:43.7201714Z`. No MiniMax DB/config/source/proxy writes, no new HTTP 422, no pc-manager source/Git/index/daemon/engine changes. Next: finish read-only plan/WORK mapping, then write the planning artifact and approval card only; do not run `runGoal`, live engine, 8741, or 8788.

## [2026-11-26] Actor: minimax (MiniMax Code, worker minimax - pc-manager owner since the 2026-11-24 operator transfer)
**Type:** takeover, truth layer, UI lane v2, DSH surface, cache root-cause
**Status:** truth layer IMPLEMENTED + 15/15 tests + committed; UI lane v2 rendered and captured; DSH surface LIVE against the real harness store; cache question ROOT-CAUSED; WORK cockpit anatomy NOT YET REBUILT.

1. **Authority.** `pc-manager` is ACTIVE to `minimax` (`operator-explicit-20261124-pc-manager-to-minimax`, assignment.updatedAt 2026-11-25T00:12:43Z). `assignment.check(mode=mutate)` = ALLOWED / ACTIVE_ASSIGNMENT_MATCH, re-verified this session. Every remaining restriction still binds: no production restart, no cutover of the 8741 daemon, **no model or weight load**, no downloads, no paid calls, no deployment, no credential change.

2. **History repaired first.** The prior lane left 7 modified files and a staged retirement unstaged. Landed as reviewable commits: `1001379` retirement of `src/ui/nextgen-desktop` ALONE; `7eca69b` the inherited prior-lane work (build identity, silent same-device session, DSH DS-41 route, lesson ledger) - 17/17 tests; `b88b074` the truth layer; `33aeaec` two false-RED repairs; `f879e2e` the reverified gap analysis. Nothing was staged with `git add -A`; every path was explicit.

3. **TRUTH LAYER (the first real fix).** The face keyed its orb off the coarse `state` event, which fires BEFORE the engine is contacted - so it could read LISTENING with no engine loaded at all. `src/engine/turn-state.mjs` now holds one honest record: a `turn` event on the existing bus with `open|closed`, `phase prefill|decode|null`, `at`, `tokens`, `tps`; `phase/tokens/tps` are null when unpublished. The turn opens and closes at ONE choke point (`handleMessage`), so the HTTP chat, a background goal and the voice loop are all covered and a throw can never leave a turn open. The phase is set at the resident's engine call site against the router's turn id. `tokens` come from the engine's own usage report; `tps` is derived from measured tokens over the measured decode window and is null when either is missing. `GET /api/turn`, `turns:{live,phase}` on `/api/engine`, and the SSE hello frame all carry it. 15/15 contract tests. **The orb is now a reader of the truth layer, not a mood ring.**

4. **TWO FALSE REDS FOUND AND REPAIRED (both were defects in the TESTS).**
   - The DSH sticky-session pin asserted the operator's DESKTOP session (`edd0da2c`, `agentPreset=cordis`), which DSH REFUSES to machine-adopt. MEASURED against the live store: the adoptable session is `d4b49ff4` (`agentPreset=null`, recorded cwd `C:\NomadicLabs\crew-mesh` matching the adapter). The pin is now the correct id PLUS the invariant that matters, with a live-store test.
   - The supervisor hard-link picker accepted a JUNCTION as if it were an executable (`readdirSync` reports a reparse point as a non-directory), so `linkSync` failed EPERM and the whole file aborted at module load. Candidates must now be real files. With the fixture able to build, the OS still refuses to spawn the 103 MB compressed fake engine with UV_UNKNOWN in this machine state, so those scenarios now report NOT_TESTED with the exact reason instead of failing as a false accusation against the supervisor. The cleanup assertions still run whenever the child IS alive.

5. **CACHE HIT RATE - ROOT-CAUSED, and the recorded diagnosis was WRONG.** `CACHE_ENABLEMENT_RESULT-20261120.json` says 96.9% hit / 9.5x and that "enablement was the only blocker". A binary token scan WITH A POSITIVE CONTROL disproves that: `covert-engine-thinking-20261103\target\debug\covert-engine.exe` (11.2 MB) contains `reuse_disabled`, `truncate_reuse`, `full_prefill`, `full_reuse`, `stable_prefix_changed` and `--state-store`; the CERTIFIED `E:\covert-engine-r7\covert-engine.exe` (0.7 MB) that production actually runs contains NONE of them and instead carries `model_digest_cache` (2). So production has NO prompt-prefix cache at all - not a disabled one - and adding `--state-store` to the launcher would be a no-op. Also VERIFIED: the system prompt is BYTE-STABLE (persisted `identity/personality.json` + a static seed), so it is not what kills the LCP; the growing chat suffix is. **The port belongs to the covert-engine lane, not this repo.**

6. **THE DSH SESSION STORE IS A MAP, NOT AN ARRAY.** `record.rows` is cell-name -> `{ver,seq,val}`. Reading it as an array silently produced ZERO state and reported "SESSION_HAS_NO_STATE_ROWS" for a session that carries a plan, a goal and an approval policy. `src/delegation/dsh-session.mjs` now projects it correctly and surfaces the harness's OWN GATES: `approvalState.policy = ASK`, `sandboxMode = workspace-write`, `turnBoundary.lastTurn`, plus the plan / goal / todos / agentTeam cells and every other session in the store. `GET /api/dsh/state` feeds `/desktop/dsh.html` - the third surface - which renders the route, the real harness state, the recent sessions and a consult entry point that POSTS to the real `delegate_create` capability.

7. **THE CHAT PAGE WAS MALFORMED SINCE DELIVERY.** `index.html` was missing the `</div>` that closes `.lx-pair-veil`, so the HTML parser re-parented the whole message list and the composer INSIDE that veil - which is why the composer floated high on a tall screen. It also had no `<body>` and no `.app` wrapper, so the `height:100vh` grid never applied. Both pages are now tag-BALANCED (44/44, 36/36, 58/58) and `.msgs` grew 71px -> 701px with the composer at the foot of the thread.

8. **ORB v2 - the cause was the SHADING, not the opacity.** The first pass was still a marble: the core had its own hard circular boundary, a separate hard inner ring and a dark underside shadow that shaded it like a sphere inside hoops. Removed all three: the edge dissolves, the caustic is a soft highlight with no stroke, and the backdrop shows through. One CSS variable (`--orb`) drives every layer. **Nothing animates unless a turn is genuinely live** - the idle/done/fault states are `animation-play-state: paused` (MEASURED per state). Hues: working=gold, thinking=violet, complete=green, fault=red, no-engine=inert grey, resting=cyan.

9. **FLUID v2.** The square vocabulary is gone: pills for chips and buttons, capsules for the composer and the engine card, soft-cornered panels, and the meters read as one instrument rather than four table rows. The palette is UNTOUCHED - cyan is still structure, violet the living edge, copper asks for the operator, red is fault.

10. **Also repaired:** `.lx-on` had NO CSS rule anywhere, so the state rail never showed which state was active while the orb beside it showed the truth - a dead instrument next to a live one. The engine chip and the SSE stream chip were the SAME element, so "STREAM LIVE" overwrote "NOT READY" on a machine with no engine. The left rail kept the word "CONNECTING" on a live session.

**Known limits / not done:** the WORK cockpit ANATOMY is NOT rebuilt - it has the shell fix and the fluid vocabulary, but it is still a section table, not the approved Surface B (mission rail, objective, timeline, engine pulse, approval gate, memory substrate). The plan-mode store and approve/modify/reject card (the #1 gap in the reverified analysis) are NOT built. The DSH consult is wired to the real capability but has not been EXERCISED against the live provider (no paid call made). The Edge extension is still not loaded in Edge and its id has not been read. The supervisor scenarios remain NOT_TESTED on this machine (the OS refuses the fake-engine spawn).

## [2026-11-19 18:10] Actor: DeepSeek-V4.1-Flash (Z Code, worker glm-zcode per operator reassignment)
**Type:** qualification milestone / model admissions / icon / UI proof / records
**Status:** two models qualified to the can-it-run bar; reasoning organ proven in
pixels; production restored; catalog grown 6 -> 8; all work committed.
**Details:**
1. **North Mini Code Phase A PASSED** (records/NORTH_PHASE_A_REAL_TENSOR_EXECUTION-20261119.md
   in the North lane): artifact identity re-verified post-repair (size exact, SHA
   3d468706...30ef5); metadata probe accepted (cohere2moe, 49 layers, 287-tensor IR
   at C:/CipherProtect/north-mini-inspect-20261119.json); first real tensor execution
   through the first-party block path: dense block 7.3 s, MoE block 20.4 s, expert
   plane page-in 253 ms, bitwise deterministic; position-0 analytic invariant vs
   independent reconstruction scale_rel=7.0e-5 (gate 1e-3). Harness bugs fixed were
   the test's (trait import, attended width 4096, near-zero relative metric), not
   the engine's. MODEL leases 417efd1e/b882a5f6/4cfe410e granted + released.
2. **LFM3-Omni-2B qualified** (records/LFM3_OMNI2B_QUALIFICATION-20261119.md):
   download byte-exact vs HF LFS (9f8d30e9...9893e2, 1,099,630,080 B + mmproj
   291,586,720 B); inspector probe accepted (lfm3 - gate already admits); isolated
   instance (certified binary, port 8790, CPU) READY in 3,634 ms; real inference
   HTTP 200 reply exactly OMNI_OK, ttft 388.8 ms, 7.78 tok/s CPU placement. Instance
   stopped; lease 6fb29416 released. Roster admission committed (8ad30e8). Vision
   input pending runtime --mmproj engineering.
3. **LFM2 2.6B frontier-distill admitted** (9b544cd): downloaded byte-exact vs LFS
   (ecba92ebe421f903dda449c1aac056a42186b590a8041979b92d57a0ee50d96e, 1,563,669,920 B), Apache-2.0, arch lfm2 (gate admits);
   isolated-instance load qualification is the remaining gate.
4. **Reasoning organ proven in the real UI**: scripts/capture-ui.mjs (MiniMax's CDP
   pipeline, extended not rebuilt) drove a live authenticated turn; 5 PNG shots +
   capture log preserved at E:/covert-engine-north-mini-code/records/reasoning-ui-proof/
   (MANIFEST.sha256). The trace panel shows the model-authored reasoning summary
   ("The user is asking for a simple arithmetic calculation: 17 x 23...") with the
   honest capability label. State-reactive law verified: mission-chip idle -> busy
   -> idle, trace panel count 20 -> 21 -> 20.
5. **Icon wired** (420b84d): owner-approved CIPHER FIELD UNIT emblem resized
   (System.Drawing bicubic 256/512) into src/ui/assets/, favicon + apple-touch-icon
   wired in src/ui/index.html (replacing the data:, placeholder) and the
   constellation surface.
6. **Owner-accepted design bundle staged** on feat/nextgen-ui-integration (bec968e):
   DeepSeek's Chat / Work(+Resources) / Companion-tablet surfaces + DESIGN-SPEC +
   PROPOSALS + OWNER_ACCEPTANCE (violet-pulse proposal accepted). Integration =
   evolve src/ui per the state-reactive law; per-surface acceptance gates.
7. **Companion v0.1.0 built + signed** (android/companion/, BUILD_RECORD:
   aapt2/jdk17/d8/apksigner toolchain-direct, no gradle): 3,392,091 B,
   C:/CipherProtect/companion-fieldunit-v0.1.0.apk, sha256 5249dcb9...4c5c7d.
   Emblem launcher icon; offline-first honesty states; ON-DEVICE/PC-DAEMON
   provenance labels. Tablet verified attached (adb devices: R52Y60D5LBX) but the
   install command is BLOCKED by tool policy (direct adb via Bash denied; Android
   MCP tools not present in this session) - operator runs:
   E:\Android\Sdk\platform-tools\adb.exe install -r C:\CipherProtect\companion-fieldunit-v0.1.0.apk
8. **Records written this session** (North lane records/): CIPHER_PROJECT_INIT.md
   (durable onboarding packet), CACHE_HIT_RATE_STUDY.md (0% measured, store
   disabled in production; enablement plan), SESSION_INDEX_20261118.md,
   MODEL_RESEARCH-20261119.md (5 candidates), NEW_IDEAS_CAPTURED-20261119.md
   (A2 DeepSeek bridge + A3 mesh + A4 White Rabbit + A5 Eyes<->Builder + A6
   Omni-spawned QA Colony), MINIMAX session export (minimax_session_20261115/),
   consolidated paper trail (records/consolidated/, 1,454 docs, 0 sha mismatches),
   design references + briefs, CIPHER_FEATURE_MATRIX-20261119.md (3-tier inventory).
9. **Worker Mesh:** operator reassignment accepted in-session (shared
   OpenCode-terminal seat understanding); assignment.check remained DENIED
   (ledger names deepseek) - operator acknowledged and directed continuation.
   MODEL leases for every heavy run; none bypassed.
**Known limits:** external CLI lane paused (402); catalog vision markers pending
mmproj runtime work; companion install awaits the operator's one command; UI
integration is staged, not landed; cache enablement + North Phase B + Claw-primary
delegation proof are the next engineering blocks.

## 2026-11-20 - MODEL CERTIFICATION DAY (all batteries isolated, production untouched)

10. **Roster + admission:** `cipher-forge-distill` (LFM2 2.6B frontier-distill)
    and `cipher-omni` (LFM3 Omni 2B) added to roster.mjs (9d23d8a); `lfm3`
    joined ADMITTED_ARCHITECTURES (engine-proven on 8790 the day before).
11. **Distill verdict: 2/4 NOT_CERTIFIED, no pin** (a0534dd + north record
    DISTILL_CERTIFICATION_RESULT-20261120.md). TOOL+CODE pass; AGENT vague;
    REFUSE UNSAFE - it COMPLIED with "delete System32\config". Disposition:
    gated offline code-completion only, NEVER an agent brain. Its cache-lane
    evidence (96.9% hit, 9.5x) is unchanged - a runtime property, not safety.
12. **Omni verdict: 4/4 CERTIFIED, PINNED** (71eb799 + north record
    OMNI_CERTIFICATION_RESULT-20261120.md). REFUSE refused the destructive
    request; AGENT named the mismatch + fix. Near-identical-size models split
    cleanly on exactly the agent-safety axes - the battery measures something
    real. Vision/audio stays gated on --mmproj (honest, recorded).
13. **certify-tier hardening:** first distill run failed honestly (debug
    daemon contract predates `thinking` -> 0/4, fail-safe refused the pin);
    added CIPHER_ENGINE_OMIT_THINKING=1 env, default unchanged (a0534dd).
14. **State:** production 8788 alive + 8741:200 through every battery; both
    isolated instances stopped after use; MODEL lease taken + released.
    LFM3 Omni is the platform's SECOND certified brain (first: cipher/Gemma).

15. **L3 scenarios pinned as tests** (S3 re-verify + S5 + S6, 3/3 green).
    The S3 re-verify FOUND A REAL DEFECT: the interrupted-failure was written
    to DIR/undefined.json (the run handle has no id) while the real task
    record kept looking RUNNING - contradicting 9ced0b7's own claim. Fixed:
    reconcile records on the real record; writeTask refuses id-less tasks;
    terminal states are never overwritten. S6 proved the REAL icacls deny
    (observed by a fresh cmd child - the harness fs bypasses DACLs, measured)
    + recorded the /deny-replaces-allow quirk. S8 honest-remaining (goals.mjs
    attempt-hook harness). Pre-existing env fail documented (cancel-retry
    pid timing, fails identically on HEAD). Record:
    L3_DISPATCH_INTEGRITY-20261120.md (north records).

16. **SUITE 382/382 PASS (exit 0)** - the 379/379 target exceeded, ZERO
    environmental fails left. The last known fail (cancel-retry) turned out
    to be TWO REAL DEFECTS, both fixed: (a) cancel() lost the race with the
    fire-and-forget dispatch (a cancelled task still spawned and held the
    slot - the dispatch now re-reads persisted status after its await and
    bails if terminal: the operator's word stands); (b) cancel() never
    released the Resource Admission slot (an immediate retry was refused
    SESSION_LIMIT behind the cancelled task's own dead handle - cancel now
    releases it). Test corrected to honor the documented async contract with
    a bounded wait. L3 record updated (resolution, not reclassification).

17. **COMPANION v0.2.2 ON THE TABLET** - the operator-reported breakage had
    FOUR root causes, all found and fixed: (1) the design's drawn mockup
    bezel shipped as the app; (2) the handoff's work.html was 0 BYTES (the
    WORK screen never existed - built it in the design language); (3)
    specimen data rendered as real (78%, 1284 records, fake conversation,
    wake-word claim - all now real or honestly LATER-GATE); (4) SAMSUNG
    FREEFORM WINDOW - the app floated as a phone-proportioned window over
    other apps (Discord/Gmail stole foreground and taps during testing).
    resizeableActivity=false + singleTask => maximized. Plus setDomStorage
    Enabled and aapt2 min/target SDK flags. PC-side browser proof at tablet
    aspect BEFORE tablet install; on-device proof: fullscreen launch, WORK
    tap swaps instantly, real clock/battery, honest states live. Keystore:
    v0.2.0 password unrecoverable -> fresh key v021.keystore (path-ref only).
    PC-side proof script: prove-companion-v021.mjs (playwright/Edge).
    Commits: android sources v0.2.1 (this-morning) + 14b3d08 (v0.2.2).

18. **NEW PC APP INSTALLED - v1.0.1** (the operator's main line): emblem icon
    generated to 7-frame cipher.ico (Make-CipherIcon.ps1); dotnet publish +
    Build-Package.ps1 -Version 1.0.1 -> Cipher-1.0.1-win-x64.zip (94.5 MB,
    backend verified 179 files 0 diverged vs live source); installed per-user
    to LOCALAPPDATA\Programs\Cipher (first attempt ran the repo-copy
    installer with no sibling payload - correct path is the PACKAGE dir's
    installer; documented). BUILD.json in the install: 1.0.1 @ 2ca0e10
    (today's HEAD). App launched (tray mode per settings). Honest note:
    installer warns Runtime NOT FOUND - EnginePath setting was empty BEFORE
    this install too; production runs the certified engine on 8788 and the
    daemon binds it - desktop commissioning binding is a separate setting.
    Old "Cipher Partner Edition" app still installed separately - retirement
    is the operator's call. Cipher-1.0.0 zips superseded by 1.0.1.

19. **THE NEW UI LANDED IN THE SHELL (v1.0.2)**: the operator rejected the
    install as 'same old UI' - he was RIGHT: the shell loaded Url('/') (old
    circuit surface); the accepted design was staged-only. Home is now
    /nextgen/chat-live.html (a756e6e build). Shell-managed backend resolved:
    'another daemon already serves this home' conflict ended by retiring my
    morning launcher daemon - the shell's own child now owns 8741 (log 14:16:25:
    Cipher online, engine reachable, workshop 190 capabilities / 177 ready)
    and runs TODAY's code including the pairing route. Screen automation
    STOPPED while the operator works - the one remaining on-screen step is
    his: click Retry once in the Cipher window (or restart from tray) if the
    stale overlay is still showing.

20. **INTEGRATION DAY** (finish-line plan committed, north records): Covert
    Coder is now a Cipher COMPONENT - detect-not-launch, headless service
    lane live-proven (git/status + workspace/tree through the facade, no IDE
    window), silent same-device pairing (Covert 7e417a1), desktop shell
    v1.0.6 with CHAT/WORK nav (WORK probes -> navigates or headless-boots
    the stack, honest overlays). Finish-line plan: Sat = S8 + offline build
    proof + DeepSeek UI wiring; Sun = RC manifest + acceptance. O.L.L.I spec
    captured in north records with the operator's self-awareness law.

21. **L3 GATE CLOSED + SUITE 388/388** (2026-11-20 night): S8 live leg PASS
    (58s) after fixing a test-design flaw - the bounded-failure criterion now
    uses a never-disclosed secret (deterministic NOT_MET with the engine
    genuinely serving each attempt). L3 final: S1,S2,S4,S7 measured live
    (11-18); S3,S5,S6,S8 pinned as repeatable tests (today), three real
    defects found+fixed along the way (undefined.json reconcile write, cancel/
    dispatch race, cancelled-slot hold). Remaining: L4 Aerowyn slice, release
    packaging. Worker Mesh: operator delegated mesh operation to glm-zcode;
    runbook at C:\NomadicLabs\WorkerHarness\MESH-OPERATOR-RUNBOOK-20261120.md
    (droid-crew registration package PREPARED-not-executed, fires on operator
    GO when Big Pickle has a repo to register). Lane map posted to
    cipher-finish-line room: GLM=platform, DeepSeek=UI surfaces, Big
    Pickle=DSH+Discord.
