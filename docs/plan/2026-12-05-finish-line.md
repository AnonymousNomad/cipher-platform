# The finish line: phases for what is left

Date: 2026-12-05
Status: PLANNED. Phase C's server side and its surface are now executed and measured; the rest is not.
Owner: Mavis, for nomad. Correct any line.

The rule for this document: the sequence lives here, not in the goal.

## How the remaining work is organised

Phases are ordered by what unblocks the most. Each phase names its own contract,
because every phase here is measured RED first and only then fixed.

The per-phase threat matrix lives in docs/plan/2026-12-05-threat-matrix.md: what can go
wrong in each phase, what stands in the way today, and what is still open.

## Phase C - the cloud tier becomes real

Why first: the operator asked for it, the surface already exists, and it is the
shortest distance from built to usable.

C1. Provider registry gains MiniMax and NVIDIA. Both AMD plans already have keys.
C2. Live model discovery from /v1/models. No hardcoded hosted or free list.
C3. Cost metering on every call. Per-provider ceiling. Operator-only enable. Every
    provider OFF by default. A key is never printed, logged, returned or committed.
C4. real_model_gate runs: a real cloud model answers the cloud tab, with evidence.
C5. Local and cloud work the same project through the one seam, both directions,
    with receipts and lineage.

Acceptance: a real model answers in the CLOUD tab, the cost reading is measured and
not NOT_REPORTED, a model cannot enable a provider or raise a ceiling, and the
delegation receipt names both sides.

STATUS 2026-12-05: C1, C2 and C3 are IMPLEMENTED and TESTED on the server side -
provider slots, live discovery, ceilings, OFF by default, operator-only enable, and a
cost meter that cannot report an unmeasured zero. 49 new tests green; full suite
1169/1164/0 fail/5 skipped.

STATUS 2026-12-05, THE SURFACE: the CLOUD providers panel is IMPLEMENTED, TESTED and
VERIFIED LIVE. 9 surface laws green, 191 of 191 across the cloud, harness and surface
neighbours, and the live verifier passes 30 of 30 checks on the isolated scratch
daemon: the panel reads the projection, a ceiling is written, a slot is enabled, and
discovery is REFUSED with PROVIDER_CREDENTIAL_ABSENT because the scratch run has no
credential. No packet left the machine.

STILL OPEN IN PHASE C:
- the production daemon still serves the OLD projection, so the operator sees the
  panel's "no provider block" line until that daemon is restarted on this tree.
- C4, the real gate: one live discovery and one real metered call. This spends
  credits and is announced before it runs.
- C5, local and cloud on one project through the seam with receipts both ways.
  STATUS 2026-12-05, PART 1: `src/harness/local-provider.mjs` drives the certified Covert Engine
  through the seam. 14 laws green, 216 of 216 neighbours.
  STATUS 2026-12-05, PART 2: the local tier has its own entry point and a delegation runs the
  COUNTERPART'S provider. `POST /api/local/mission` starts a local mission on the certified engine;
  the delegation receipt now READS the subtask instead of repeating a default, and the child's
  record names the identity that ran rather than the route's model. 18 laws green, 234 of 234
  neighbours, full suite 1221 tests / 1216 pass / 0 fail / 5 skipped. Both directions are measured with STUBBED counterparts: no real cloud route is
  published, so a cloud-tier delegation still runs the deterministic fixture and says so.
  The local provider has still never driven the real engine, and the production daemon still
  serves the old tree. See docs/design/2026-12-05-local-model-provider.md and
  docs/design/2026-12-05-local-mission-route.md.
- the rate table: until the operator supplies verified rates, a real call records its
  measured tokens and reports the cost as NOT_REPORTED rather than inventing a price.

THE MESH RECORD STILL SAYS the cloud tier is not authorised for this project (mission
of 2026-12-03: endpoint, model ids and ceiling undecided). The operator's goal of
2026-12-05 names the three endpoints and requires OFF by default, so the work was
built to the OFF state: no key read, no call made, no credit spent.

## Phase D - the operator's DSH plugins

D1. Locate the operator's DSH install and its plugin directory. DONE 2026-12-05: install
    E:\DEEPSEEK HARNESS\DeepSeek Harness.exe, home C:\Users\Grey_\.dsh.
D2. Catalogue what is there. DONE 2026-12-05: the collaboration suite (four tools) and the
    game-development preset (a configuration-only Agent Preset, NOT a tool set). My first
    two verdicts about both were wrong; the measured answer and the corrections are in
    docs/design/2026-12-05-phase-d-dsh-capabilities.md.
D3. Carry them across as governed capabilities. PART 1 DONE: review_mandate and
    challenge_mandate are read-class, local, egress none, bound in the seam. 11 laws green,
    202 of 202 across the cloud, harness and surface neighbours.
D4. PART 2 OPEN: the game preset is a design input, not a capability. Its four parts are a
    persona, a tool policy, a subagent default that must be re-pointed to M4, and two
    absolute worktree lanes that need his word.
D5. The memory pair (search and save) is DEFERRED by my sequencing call, not his: a second
    memory store before Cipher's own memory design is settled would create two memories
    that disagree.

## Phase 4 - containment

DONE 2026-12-05. src/containment.mjs owns the root sets; the CHECK is the existing
resolveInside, so there is one mechanism and one refusal vocabulary. Eight named
scopes; roots never come from a request and a caller-supplied root list is ignored
by contract. Vision inspect, documents read/create, adb local paths, godot project
root and presets and output, plugin workspaces and the static serve all route
through it. 31 laws in tests/containment-policy.test.mjs, watched RED then GREEN;
neighbours 95 of 95. Design and behaviour changes: docs/design/2026-12-05-phase-4-containment.md.
Still open: the two listPresets call sites are changed but not contract-driven.

## Phase 4 - pairing, egress, refusals

- PAIRING DONE 2026-12-05. The QR no longer carries the operator's standing
  credential. src/pairing.mjs owns a single-use, five-minute, digest-only grant of
  the same 64-hex shape, so the tablet's request is unchanged; it is redeemed once,
  on POST /api/session/start alone, and opens no other route. The offer is now a
  CSRF-protected POST that reads no file, and a GET is refused 405. 19 laws in
  tests/pairing-grant-contract.test.mjs, watched RED then GREEN; contract plus six
  pairing/HTTP neighbours 101 of 101. Design:
  docs/design/2026-12-05-phase-4-pairing-grant.md.
  Full suite 1286 tests / 1281 pass / 0 fail / 5 skipped (baseline 1267/1262, so
  exactly +19 and no regression).
  NOT PROVEN: no real tablet scanned a real code, and no QR was rendered in a test
  because the route needs a live adb forward.
- BROWSER HALF DONE 2026-12-05, AND THE PREMISE WAS WRONG. Measured first:
  browser fetch egress is ALREADY closed by connect-src 'self'; the one
  target="_blank" link is loopback-gated by construction; and no UI file builds
  an outbound URL at all. The real hole was form-action, which has NO fallback
  to default-src, so a page could POST to any origin. One directive added.
  7 laws in tests/browser-egress-contract.test.mjs, watched RED then GREEN;
  contract plus seven neighbours 108 of 108. Design:
  docs/design/2026-12-05-phase-4-browser-egress.md.
  HARNESS HALF WIRED 2026-12-05. The obstacles were removed first (8 laws in
  tests/harness-egress-loopback-contract.test.mjs; full suite 1301 tests /
  1296 pass / 0 fail / 5 skipped): the guard refused loopback, which would have
  broken the certified local engine, and it was not re-entrant - two
  overlapping guards left globalThis.fetch patched forever AND left the first
  mission unprotected. It now permits and RECORDS loopback on request and
  fails closed across nested guards. Design:
  docs/design/2026-12-05-phase-4-harness-egress-guard.md.
  THE WIRING: a LOCAL mission runs inside the guard and the report travels as
  run.egress; a REMOTE mission is not guarded. 13 laws in
  tests/harness-egress-wiring-contract.test.mjs, watched RED 4 pass / 8 fail
  then GREEN 13 of 13; harness neighbours 82 of 82.
  THE FULL SUITE CAUGHT A REAL DEFECT IN THE FIRST WIRING: run.egress existed
  on local runs only, and tests/cloud-delegation-parity.test.mjs:69 requires a
  cloud turn and a local turn to emit the SAME evidence keys. Fixed in the
  product, not in the law: every run carries the same seven-key egress record,
  and a remote run carries scope NOT_OBSERVED with NULL counts - a zero would
  have been a measured claim about a run nobody watched. Two laws were added
  and watched fail before the fix. Design:
  docs/design/2026-12-05-phase-4-harness-egress-wiring.md.
  CANONICAL FULL SUITE AFTER THE FIX: 1314 tests / 1309 pass / 0 fail / 5
  skipped, exit 0. Baseline before the slice 1301 / 1296 / 0 / 5, so exactly
  +13 and no regression.
  THE MEASURED LIMIT: the guard observes the PROCESS, so while a local mission
  runs nothing else in that process can leave the machine. The cloud adapter
  spawns its mission fire-and-forget, so a cloud mission CAN overlap a local
  one. Nothing breaks while the cloud tier is off, but the overlap policy must
  be chosen BEFORE the cloud tier is enabled.
  DECIDED 2026-12-05: MUTUAL EXCLUSION ACROSS TIERS. A mission of one tier may not start while
  a mission of the other tier is inside its kernel run. Measured, and it does not break
  bidirectional delegation: the seam runs its delegation loop AFTER `await kernel.runMission`
  returns, so a delegated counterpart starts when the parent's guard has already ended, and the
  parity contract runs cloud and local sequentially rather than concurrently. Same-tier overlap
  stays allowed and stays proven (13 laws). Process scope as-is is REJECTED because a local
  run's egress record could then contain a cloud mission's attempts - evidence misattribution,
  the same dishonesty as the NOT_OBSERVED zero the product already refuses to write. Async-tree
  scope is REJECTED for now: a counterpart spawned inside a parent's tree inherits the parent's
  store, so the misattribution reappears one level down.
  IMPLEMENTED 2026-12-05. `src/harness/service.mjs` holds a module-level `IN_FLIGHT_TIERS` map
  shared by the three service instances; the check sits after the own-computer refusal and before
  mission registration, the entry is held only across `await kernel.runMission(...)` and released in
  a `finally`, and the refusal is `{ ok: false, error: 'MISSION_TIER_OVERLAP_REFUSED', detail:
  { tier_in_flight, mission_id, requested_tier } }`. 6 laws in
  `tests/harness-tier-exclusion-contract.test.mjs`, RED 3 pass / 3 fail then GREEN 6 of 6;
  neighbours 145 of 145 across 14 files.
  Record: `docs/design/2026-12-05-tier-overlap-policy.md`.
- REFUSALS PART 1 DONE 2026-12-05. The plan's "eight 500 routes" was not evidenced
  anywhere; the route table was scanned instead (149 branches) and the real defect
  measured: /api/pending/decide answered 500 for a client mistake while its module
  threw a typed code. The droid action vocabulary is now declared once and an
  unknown action is refused; the droid supervisor refusal is no longer a 200; the
  godot presets call site answers a typed 403. 11 laws in
  tests/http-refusal-contract.test.mjs, watched RED then GREEN. Design:
  docs/design/2026-12-05-phase-4-refusals.md.
  REMAINDER DONE 2026-12-05: the workstation godot_presets wrapper is now driven by
  tests/workstation-godot-presets-contract.test.mjs - 4 laws, green on the FIRST run, so
  it is a REGRESSION GUARD and not a fix: no defect was found and no product code changed.
  It proves an unauthorised project answers a typed PATH_ESCAPE with no result key, that
  an authorised project still answers its presets, and that a MISSING project argument is
  refused rather than answered as a project that declares none.

## Phase 2 - the unnamed review rows

- [x] judge the review rows that are still unnamed in the changed text. MEASURED, and
  the two numbers above were wrong: 58 + 2 + 62 = 122 against 121 reviews. Measured over
  the same 121 rows, 59 name the dead route in the changed text and 117 name it in the
  row reason. The 62 is 121 - 59: the rows whose 300-character window does not name the
  route, which is not the same claim as "do not name it". 92 of the 121 rows are an
  instrument scope artefact, and 55 of those 92 do name the dead route in the page body.
- [x] decide the instrument scope question. DECIDED: keep the probe scope. 13 of 39 views
  make no request of their own and 9 of those are probed against the boot's routes, which
  is the only measurement of the shared strip's honesty.
- [x] correct the instrument D1-D4 IN PLACE. A module extraction was planned and dropped:
  two green contracts evaluate the shipped script by extracting its functions from source,
  so moving one would have broken both. 4 laws RED then GREEN 28/28, neighbours 152/152,
  full suite 1318 tests / 1313 pass / 0 fail / 5 skipped.
- [x] re-run the ten-surface walkthrough on the CURRENT tree with the corrected instrument.
  DONE 2026-12-05: VERDICT PASS_WITH_REVIEWS, 0 defects, 120 reviews, 238 probes, 39 views
  (38 reachable, 1 unreachable), exit 0, 16 min 42 s. Egress MEASURED for the first time: one
  loopback origin and NO external origin. The desktop-chat gap is CLOSED on this tree - all five
  of its routes are OK and the offline state names the route and the real origin.
  The first attempt was CANCELLED by the runtime at 17 minutes with 0 defects; its partial record
  is docs/audit/2026-12-05-fault-injection-cancelled-run.md and is NOT a measurement.
  Record: docs/audit/2026-12-05-fault-injection-full-run.md.
- [x] judge the 120 reviews of the full run and fix what they exposed. The 15 rows that still
  claimed nothing named the route shared one measured fact: the only difference between the clean
  and the broken render was the free-RAM figure. Reading the handlers they pointed at found FIVE
  places where the shipped code swallows a failed read. All five are FIXED, each behind a law that
  measured RED first: tests/silent-failure-honesty-contract.test.mjs, 13 laws, RED 7 fail / 6 pass
  then GREEN 13 of 13; the six neighbouring UI contracts stayed green (133 tests). Full suite after
  the fixes: 1331 tests / 1326 pass / 0 fail / 5 skipped, exit 0.
  F1 loadHistory() swallowed a dead /api/chat/history and showed an empty conversation as the
  record. F2 the boot block swallowed three routes in one catch, so a dead /api/senses stopped the
  vision mode and the voice profile from being read at all, and the mute button kept a label that
  says the voice is live. F3 initCommission() returned silently, so a dead survey route showed no
  survey and no reason. F4 the thinking toggle wrote its failure only into a tooltip. F5 the pairing
  page blamed /api/pairing/offer for a dead /api/session - a route it never reached.
  One existing law was CORRECTED rather than weakened: the pairing contract's stub failed every
  fetch, so it could no longer tell which route died; it now fails the offer route only, and the
  session case is a new law.
  MEASURED 2026-12-05 13:02 to 13:19 local, after the operator lifted the deferral himself at 12:54:
  VERDICT PASS_WITH_REVIEWS, 0 defects, 112 reviews (was 120), 238 probes, 126 OK, 39 views
  (38 reachable, 1 unreachable), exit 0, 17 min 10 s. Egress MEASURED again: one loopback origin
  and NO external origin.
  F1-F5 ARE NOW INSTRUMENT-MEASURED, not only contract-proven: seven rows the previous run recorded
  as REVIEW are OK, each because the broken render names the dead route and the clean render did
  not.
  THE EIGHTH CLEARED ROW WAS NOT A FIX. `desktop-work resources /api/workshop/processes` was REVIEW
  only because the instrument's boot rule overwrote an OK the run had already measured; the
  previous run's own control counted it (`probes_established_overridden` 1, now 0).
  THE RE-RUN EXPOSED INSTRUMENT DEFECT D5, AND IT IS FIXED. The boot rule and the activation rule
  both replaced the verdict `classify()` had measured, so a DEFECT could become a REVIEW with no
  trace, and the boot message cited the clean load's RAW open list - naming an exempt `/api/events`
  stream - even when the clean boot had settled. 10 laws in
  `tests/fault-injection-instrument-contract.test.mjs`, RED 28 pass / 10 fail then GREEN 38 of 38;
  the four walkthrough-adjacent honesty contracts stayed green (70 tests, 70 pass).
  THE FULL SUITE AFTER THE D5 LAWS: 1375 tests / 1370 pass / 0 fail / 5 skipped, exit 0, 261.7 s at
  --test-concurrency=2. That is exactly +10 over the 1365 of the reading before them, and no
  regression.
  MEASURED, NOT ASSUMED: no defect was suppressed in either run. Over all 238 rows of both reports,
  0 rows carry a page error, an empty render or a same-text DEFECT hint without being DEFECT.
  Record: `docs/audit/2026-12-05-fault-injection-rerun.md`.

## Phase 5 - the write path and the remaining gaps

- [x] close G2, the IDE write path. DONE 2026-12-05: the seam's file_write is BOUND to the
      proven scoped write path. NEW src/harness/write-binding.mjs, EDIT src/harness/service.mjs
      (which no longer contains SERVICE_FILE_WRITE_NOT_BOUND), NEW
      tests/harness-write-binding-contract.test.mjs - 12 laws, RED 12 tests / 0 pass / 12 fail,
      then GREEN 12 of 12. Ten seam-adjacent contracts green after the change: 114 tests, 114
      pass, 0 fail. The binding cannot widen who writes: write-file stays ASK, the approval is
      demanded again, the target is resolved through the one containment policy before the write
      path is touched, one file only, a named argv test is required, and the checkpoint holds
      the prior bytes.
      NOT YET MEASURED: no write was performed on this machine, the binding has never driven the
      real workstation bus, no mission has ever reached it, and L12 is a wiring assertion rather
      than a driven proof through runMission.
      THE FULL SUITE WAS RE-RUN after this change and after the three that followed it: 1361 tests /
      1356 pass / 0 fail / 5 skipped, then 1365 / 1360 / 0 / 5 at --test-concurrency=2, exit 0,
      274.6 s.
      MEASURED 2026-12-05, AND IT IS A REAL LIMIT: THE BINDING IS UNREACHABLE. All five
      runMission call sites - local-routes.mjs:87, cloud/routes.mjs:178, cloud/routes.mjs:204,
      delegation/cloud-adapter.mjs:133 and the delegate subtask at service.mjs:408 - pass no
      `approval`, and src/pending.mjs has no connection to the seam at all. So the kernel asks
      for a write-file approval, nothing can answer, and the call is refused before the
      binding; and an operator who registers `write-file: ALLOW` gets a kernel ALLOW followed
      by the seam's FILE_WRITE_APPROVAL_REQUIRED - a control the product offers that silently
      does nothing. DECISION: the per-call approval stays required, because a standing policy
      entry alone must not authorise a write to this machine. The missing piece is therefore a
      FEATURE - an operator approval surface for a harness tool call - and not a fix.
      Record: docs/audit/2026-12-05-write-binding-reachability.md.
      Record: docs/design/2026-12-05-harness-write-binding.md. Owner acceptance: NOT_GRANTED.
- [x] then judge G11 to G15 against the built product. DONE 2026-12-05, and the first thing
      the judgement found is a DEFECT IN THE RECORDS: two registers reuse the same ids for
      different gaps. docs/research/2026-12-01-.../ide-landscape-and-gap-register.md has
      G11 installability, G12 cloud surface, G13 token ledger, G14 egress proof and no G15;
      docs/research/2026-12-05-competitor-refresh.md has G11 permission rules, G12 undo,
      G13 parallel threads, G14 summary thread, G15 diff review. The design brief maps phases
      with the OLD numbering while this document asks for a range that only exists in the NEW
      one. The judgement is of the NEW register and the old one is NOT renumbered, because its
      ids are referenced by the brief and by its JSON. Every future reference must name the
      register. Record: docs/audit/2026-12-05-gap-judgement-g11-g15.md.
      VERDICTS: G11 OPEN and now MEASURED (0 matches for a per-command rule language in
      src/authority.mjs); G12 CHANGED to PARTIALLY CLOSED - restore() exists and is proven, so
      what is missing is a SURFACE and not a mechanism; G13 OPEN, not measured this turn;
      G14 OPEN, not measured this turn (25 'summar' matches under src/ are not evidence);
      G15 CHANGED - diff presentation styles exist in two surfaces, a review surface was not
      established, and the register's 'the IDE cannot write at all yet' note is now STALE.
      ALSO OPEN: which approval mechanism reaches the new write binding - the kernel's
      mission-level approval or the server's pending record. No product route was shown to
      reach it with an approval.
- [x] the operator approval surface: DESIGNED, the three unknowns VERIFIED from code, and the one
      hole in it CLOSED. `docs/design/2026-12-05-operator-approval-surface.md`, sections 1-8.
      D4 is REVISED: the seam opens a pending record and names it, and the operator's existing
      surface executes it. The product has no resume anywhere, and building the first one would be
      a new mechanism with no precedent. D6 answered: `REGISTRY` in `src/workstation/index.mjs:50`
      is a static name-to-function table and an unknown name answers `UNKNOWN_CAPABILITY`, so a
      harness tool id cannot execute through `/api/pending/execute` and cannot do anything wrong
      either. D1 MUST NOT SHIP ALONE: the mission-level approval is today the only operator path
      that works and is by definition unbound, so enforcing D1 on its own would break the very path
      the no-self-approval contract guards.
      THE PANEL DEFECT IS FIXED. `src/ui/constellation/cipher-pending.js` called
      `/api/pending/execute` on a record still `open` and never called `/api/pending/decide` for a
      record with a capability, while the route requires `status === 'approved'` and answers 409.
      Those two lines were the only callers of either route in `src/ui`, and the desktop approval
      card is read-only, so THE OPERATOR HAD NO WORKING APPROVAL PATH AT ALL. `decide()` now decides
      first and executes second. 6 laws, RED 3 pass / 3 fail then GREEN 6 of 6; neighbours 92 of 92.
- [x] the self-approval door is CLOSED. `src/harness/kernel.mjs` read the approval from the
      PROVIDER's decision at two places, and a grep of the whole tree found no producer of
      `decision.approval`; both reads now take the operator-side approval only. 6 laws, RED
      3 pass / 3 fail where the failures were the proof - L1 expected `false` and got `true` (the
      self-approved write ran) and L2 expected `null` and got `'model'` - then GREEN 6 of 6;
      neighbours 170 of 170.
- [x] `policy_overridden` is on every call record and every refusal, always present, true only when
      the matrix ALLOWED and the capability still refused. 4 laws, RED 0 pass / 4 fail then GREEN
      4 of 4; neighbours 174 of 174. A missing key would read as "not applicable", which is exactly
      the reading the law exists to prevent.
- [x] THE SEAM OPENS A RECORD ON ASK, THE ROUTE EXECUTES IT, AND THE PANEL CHOOSES THE RIGHT ENDPOINT.
      The seam's bridge opens one record per ASK (deduped per run + tool + argument hash), the execute
      route `POST /api/harness/pending/execute` runs the seam that OWNS the mission (`executed_by`), and
      the panel sends a seam record to that route and a workstation record to `/api/pending/execute`.
      16 + 12 + 10 + 9 laws green. Two defects the red laws exposed and this build fixed: an approved
      record naming a mission the seam never ran EXECUTED THE WRITE (now `MISSION_CONTEXT_UNAVAILABLE`),
      and a second copy of the arguments reached the browser at `.pending.result.call.args` (now withheld).
- [x] THE PRODUCTION OWN COMPUTER IS WIRED, SCOPED AND GATED (was: no production service binds one,
      so an approved `file_write` answers `FILE_WRITE_NO_BUS`). One operator-configured project
      (`CIPHER_HARNESS_PROJECT`), the real workstation bus, the local seam only; the cloud seam is
      unchanged. 16 laws RED 1 pass / 15 fail then GREEN 16 / 16; full suite 1437 tests / 1432 pass /
      0 fail / 5 skipped, exit 0. Records: design section 11 and
      `docs/audit/2026-12-05-own-computer-wiring.md`.
      NOT CLOSED, and it is the operator's decision rather than a defect: the installed daemon runs as
      actor `cipher` while the Mesh holds `pc-manager` ACTIVE under `minimax`, so a production approved
      write into `E:\pc-manager` is refused `PROJECT_NOT_ASSIGNED` until the actor/assignment question
      is settled.
- [x] THE MODEL COULD NOT SEE THE MACHINE THE WIRING GAVE IT - CLOSED 2026-12-05 for the local seam.
      MEASURED: the kernel projects the contract on every step, and the local provider reduced it to
      `{ id, kind, granted, error }`, while `context_observe` returns the same shape and no seam tool
      reads the machine. The local provider now hands the model a BOUNDED digest (6,000-character
      block, 1,200-character diff, 25 entry names, 10 process rows) and the projection bounds the
      diff it reads at 8,000 characters. The cloud provider keeps the shape-only rule, now guarded.
      7 laws RED 15 pass / 6 fail then GREEN 21 / 21 across the two contracts; full suite 1444 tests /
      1439 pass / 0 fail / 5 skipped, exit 0. Records: local-model-provider design section 9 and
      `docs/audit/2026-12-05-local-machine-context.md`.
      NOT PROVEN: no real engine has received this - every law injects a stub chat and a stub gate.
- [ ] THE INSTALLED DAEMON'S ACTOR IS DESIGNED, NOT BUILT - `docs/design/2026-12-05-installed-actor.md`.
      MEASURED: `actorWorker()` returns `'cipher'` in production and ignores `CIPHER_ACTOR_WORKER`,
      while `pc-manager` is ACTIVE under `minimax`; the actor is process-wide (`checkCapability` reads
      it for every gated call) and already visible on `GET /api/status`. D18 recommends Option A - the
      production daemon may DECLARE its actor, validated against the ledger's `workers` object - on
      the operator's word. Nothing was changed: no ledger edit, no code, no restart of the 8741 daemon,
      which the current Mesh mission does not authorise.

## Covert - every tab live

Run every tab, find where it breaks, fix, retest. No commits: the Covert mission
forbids them. Ten defects are open and several need a product decision, including
which branch ships and whether the legacy UI is removed.

## Phase 6 - install and accept

Install both products and run acceptance on the INSTALLED product. Design and
investigation are not installed-product proof.

## Phase 7 - the record

- release notes written from evidence, not from memory
- the incoming report: what state the project was in when Mavis arrived, what was
  wrong, what was fixed and how, and what remains unproven
- the showcase record for the MiniMax partner team
- the website, and the operator's own Discord channel

## Standing risks that are not phases

- E: and L: share one failing physical disk with no second copy. Every write to a
  suspect volume is read back.
- RAM headroom is the hard limit: about 4.4 to 7.3 GB free of 16 GB.
- Two broken weights are reported and not repaired.
- In-process vision on the certified runtime is BLOCKED.
- 108 background task results are unread. The two that matter were read and recorded.

## What this document does not claim

The Phase C work above IS executed and measured. Still true: no key was read, no
provider was called, no credit was spent, no commit was made, and the cloud tab has
still never had a real model behind it.
