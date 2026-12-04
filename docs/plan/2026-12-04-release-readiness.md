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

## Phase 3 - stress and endurance

- [ ] Concurrent requests against the daemon; refusal behaviour under load.
- [ ] Long-running turns; cancellation mid-turn; restart recovery.
- [ ] Memory pressure on this machine (16 GB, ~4-5 GB free): what degrades, and
      whether it degrades honestly.
- [ ] Repeated delegation turns; seat start/stop cycles; port and pid hygiene.

## Phase 4 - security hardening

- [ ] Route-by-route review: authentication, CSRF, origin, path traversal,
      privilege boundaries, refusal paths.
- [ ] Secret handling: nothing sensitive in logs, receipts, projections, UI.
- [ ] Dependency and supply-chain audit of what the product actually ships.
- [ ] A battery that tries to break each boundary, with the refusals recorded.

## Phase 5 - competitor research

- [ ] Survey comparable local-first AI development platforms and AI IDEs from
      primary sources, with attribution.
- [ ] Gap register: what each does that we do not, and what we do that they do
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
