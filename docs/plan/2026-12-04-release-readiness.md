# RELEASE READINESS - Cipher Platform and Covert Coder

Owner directive, 2026-12-04: no approvals needed; no corners cut; finish, install,
test, verify, stress test, break, fix, retest, verify again, harden security,
research competitors and outdo them, for BOTH Cipher Platform and Covert Coder.
Report when it is done and installed.

This document is the sequence. Nothing here is a claim of completion: every item
carries the evidence that will close it.

## Standing rules that this directive does not remove

- No paid or subscription service, and no spending of the operator's credits. The
  cloud tier stays OFF: it needs a provider and a spend ceiling, which is a money
  decision, not an engineering one.
- The Cipher Program Weights project and the North lane stay untouched: they are
  different projects, not part of this product.
- The certified engine artifacts stay read-only. A rebuild, if one is needed,
  goes into a NEW directory; the certified bytes are evidence.
- Nothing is ever presented as finished on the strength of passing tests alone.
  A green gate is not visual acceptance.
- No secret, token, digest or key value is ever printed, logged or committed.

## Phase 0 - close the increment already built

- [x] Full canonical suite green (node --test "tests/**/*.test.mjs") - measured
      845 tests, 840 pass, 0 fail, 5 skipped, 211,882 ms, exit 0, immediately
      before the commits below.
- [x] Record the suite result in docs/audit/2026-12-04-seat-control-surface.md.
- [x] Commit the seat-choice control increment and its records.

Phase 0 closed 2026-12-04. The increment is 6141351 and the accumulated verified
2026-12-04 work is c9f7b21, both on feature/plum-circuit-r5-hands, both after a
mesh assignment_check(mode=mutate) returned ALLOWED. The evidence tree artifacts/
(1,006 files, 175.1 MB) and .patched-b15/ (24 files, a copy of the Worker Mesh
server source) are deliberately untracked; each audit record carries its report
path and SHA-256 instead.

## Phase 1 - the complete inventory

Every interactive element in every shipped surface, enumerated from the running
product rather than from source reading:

- [ ] Cipher desktop app (/desktop/index.html): every button, tab, switch, input.
- [ ] Cipher control deck (/index.html): all nine sections, every control.
- [ ] Cipher API: every route in src/server.mjs, with its auth and refusal path.
- [ ] Covert Coder: every window, rail, panel and control.
- [ ] The harness seam: what binds tools, machine context and the write path.

Output: docs/audit/2026-12-04-surface-inventory.md, one row per element, with
what it does, what it reads, and what it does when the read fails.

## Phase 2 - walkthrough, break, fix, retest

For every element in the inventory, driven by a real browser against a real
isolated instance:

- [ ] Click it. Record the state change, the network calls, the console.
- [ ] Break its data source and confirm it says so instead of inventing a reading.
- [ ] Where it lies, fails silently, or throws: fix the cause, add a test that
      fails before the fix, re-run.
- [ ] Re-run the whole walkthrough after every batch of fixes.

Output: one audit record per surface, plus the fixes and their tests.

STATUS 2026-12-05, THE FULL RUN ON THE CURRENT TREE: the ten-surface walkthrough completed for the
first time on this tree - VERDICT PASS_WITH_REVIEWS, 0 defects, 120 reviews, 238 probes, 39 views
(38 reachable, 1 unreachable), exit 0, 16 min 42 s. Egress is MEASURED for the first time: one
loopback origin (the instrument's own pairing offer) and NO external origin. The 120 reviews are
classified in docs/audit/2026-12-05-fault-injection-full-run.md: 102 are the instrument's own scope
limits, 2 cannot discriminate, 1 is the pairing page, and 15 were judged one by one against the
source. Those 15 produced FIVE source-read findings, all now FIXED behind a contract that measured
RED first: tests/silent-failure-honesty-contract.test.mjs, 13 laws, RED 7 fail / 6 pass then GREEN
13 of 13. Full suite after the fixes: 1331 tests / 1326 pass / 0 fail / 5 skipped, exit 0.

## Phase 3 - stress and endurance

- [x] Concurrent requests against the daemon; refusal behaviour under load.
- [ ] Long-running turns; cancellation mid-turn; restart recovery.
      MEASURED: cancellation mid-turn, and recovery in a second daemon process.
      NOT MEASURED: a long-running turn, which needs a resident engine.
- [ ] Memory pressure on this machine (16 GB, ~4-5 GB free): what degrades, and
      whether it degrades honestly.
      MEASURED: free memory before and after a full run. No pressure was manufactured,
      so nothing is claimed about how the product degrades under pressure.
- [ ] Repeated delegation turns; seat start/stop cycles; port and pid hygiene.
      MEASURED: the three delegation refusals, one approved turn, and port/pid hygiene.
      NOT MEASURED: seat start/stop, because no product route starts or stops a seat.

## Phase 4 - security hardening

- [ ] Route-by-route review: authentication, CSRF, origin, path traversal,
      privilege boundaries, refusal paths.
- [ ] Secret handling: nothing sensitive in logs, receipts, projections, UI.
- [x] Dependency and supply-chain audit of what the product actually ships.
- [ ] A battery that tries to break each boundary, with the refusals recorded.

## Phase 5 - competitor research

- [x] Survey comparable local-first AI development platforms and AI IDEs from
      primary sources, with attribution.
- [x] Gap register: what each does that we do not, and what we do that they do
      not, each with evidence.
- [ ] Decide which gaps are worth closing, and close the ones that matter.

## Phase 6 - installation and acceptance

- [ ] Install Cipher Platform and Covert Coder on this machine.
- [ ] Full acceptance run on the installed product, not on a dev server.
- [ ] Record what the installed product proves and what it does not.

## Phase 7 - release

- [ ] Release notes written from evidence, not from intent.
- [ ] The showcase record for the MiniMax developer programme.
- [ ] Report to the operator: done, installed, verified - or the honest gap list.

## Progress recorded 2026-12-05

Every line below is measured, with the commit or record that holds it.

- **Phase 2, desktop WORK honesty.** A new contract was written against the shipped code and
  measured RED (4 of 9 failing) before any product edit; the fix made it 9/9 and left seven
  neighbouring contracts green. Full suite 998 tests, 993 pass, 0 fail, 5 skipped. Commit 1e5db75.
- **Phase 2, the instrument.** The fault-injection instrument is v9. Its live run on desktop-work
  measured 54 probes with 26 bound to the dead route, 0 region-reader errors, 0 defects and
  0 external origins; every one of its 26 reviews is an honest non-discriminating probe. One
  earlier attempt ABORTED when the browser closed mid-probe; that cause is not established and
  nothing is claimed about it. Record: commit 5b110b8.
- **Phase 4, supply chain.** Cipher ships no third-party npm code and no vendored library. The
  boot path depended on a module OUTSIDE the repository, which would have stopped the product
  starting on any machine without that checkout; it is fixed with a failing-first contract
  (RED 5 tests, 1 pass, 4 fail; GREEN 5/5) and the suite then measured 1003 tests, 998 pass,
  0 fail, 5 skipped. Commits 47f9164 and 1e347b9.
- **Phase 5, research.** The landscape was re-read at each product own site and repository
  metadata, and three entries of the 2026-12-02 register were corrected: Continue is live, Void
  is archived, Tabby is dormant. Five gaps were added with their acceptance. Commit 7d9675e.
- **Phase 3, endurance.** A new instrument drove a real isolated daemon. 20 concurrent reads,
  24 mixed requests and 8 chat requests all answered 200; a turn in flight was aborted by the
  client on purpose and the daemon stayed healthy; the three delegation refusals answered
  403, 400 and 404 and an approved turn answered 200; a record written before the restart was
  still served by a SECOND daemon process on the same home; no listener and no child survived.
  18 pass, 0 fail, 0 review, 2 declared NOT MEASURED. Full suite 1037 tests, 1032 pass,
  0 fail, 5 skipped. Record: docs/audit/2026-12-05-endurance.md.
- **Phase 2, the ten-surface honesty batch.** Ten UI files were patched so a view that cannot
  read a route names that route instead of showing a stale or invented reading. Three contracts
  were written against the shipped code and measured RED first: surface-route-honesty 23 of 48
  failing with 0 failing controls, then GREEN 48/48; circuit-route-honesty 6/6; stream-loss
  honesty 7/7. Full suite on that tree: 1085 tests, 1080 pass, 0 fail, 5 skipped.
- **Phase 2, the post-fix walkthrough.** The instrument was re-run on that exact tree against an
  isolated daemon on 8799: VERDICT PASS_WITH_REVIEWS, 0 defects, 121 reviews, 237 probes, 0 external
  origins, production 8741/8788 never contacted. The split of those 121 reviews is MEASURED, not
  58/2/62: 59 name the dead route in the recorded changed text, 117 name it in the row reason, 2
  name it in the scoped text, and 2 name it in neither the changed text nor the reason. The 62 in
  the earlier sentence was 121 - 59, the rows whose 300-character delta window does not name the
  route, which is not the same claim. The desktop-chat offline state was found by reading the
  rendered screenshot, not by any contract, and is not fixed.
  Record: docs/audit/2026-12-05-phase2-review-judgement.md.
- **Phase 2, batch 3 - the desktop-chat offline state.** The rendered screenshot of the
  post-fix walkthrough showed a dead daemon claiming a turn had closed, naming no route,
  hardcoding 127.0.0.1:8741 and leaving the CONNECTING and checking placeholders on screen. The
  root cause was a setState that takes one parameter, so the route name passed to it was
  discarded. A new contract asserts VISIBLE text and seeds its placeholders from the shipped
  HTML: RED 12 tests, 2 pass (both controls), 10 fail; GREEN 12/12. Full suite 1097 tests,
  1092 pass, 0 fail, 5 skipped. Record: docs/audit/2026-12-05-desktop-offline-honesty.md.
- **Phase 4, secret handling.** Eleven source files were patched so a credential
  cannot leave a request or a secret file and land in a log line, a receipt, a
  persisted chat turn or memory record, a URL, an on-screen field, or a
  directory another account can read. The contract measured 13 cases RED, then
  three form-level cases were REWRITTEN to judge behaviour instead of the
  absence of a word in a file - the same mistake that let a discarded setState
  argument pass a contract - which made it 15 cases RED, then 15/15 GREEN. The
  rewrite found more than the two sweeps did: the sweeps named one raw echo in
  the engine client and the contract found three, plus a status log line and
  the approval panel. Full suite 1112 tests, 1107 pass, 0 fail, 5 skipped.
  Record: docs/audit/2026-12-05-secret-handling.md.
- **Phase 4, the pending projection.** The arguments a blocked tool call will run with
  are now withheld from every response of the three pending routes, and the ledger's
  own text fields and stored results are scrubbed at the sink. The arguments stay
  byte-exact in the ledger, because an approved action must run exactly what was
  proposed - which is why they are withheld rather than scrubbed. The first draft of
  the secrets record claimed no surface read them; measurement found the approval-chain
  proof did, and that script now reads the ledger. Contract RED 8 cases, 3 pass (all
  three controls), 5 fail; GREEN 8/8. Record: docs/audit/2026-12-05-pending-projection.md.
- **Still open.** The 121 reviews of the stale run are superseded by the full run of 2026-12-05
  (120 reviews, 0 defects), and the five silent-failure paths it exposed are fixed; the walkthrough
  has NOT been re-run since those fixes, so they are contract-proven and not yet instrument-measured.
  The two Phase 3 cases declared NOT MEASURED; the Phase 1 Covert inventory is STATIC, not driven,
  so that bullet stays unticked; Phase 6 installation and acceptance; Phase 7 release.
