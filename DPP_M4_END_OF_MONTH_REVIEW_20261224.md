# End-of-month technical review — MiniMax M4 on Cipher Platform

**To:** the MiniMax developer team (Developer Partner Program)
**From:** nomad — independent developer, Nomadic Labs
**Date:** 2026-12-24
**Subject:** M4 in real daily work, December 2026: what it did, where it was good, where it failed,
and the lessons that transfer to other projects.

Everything below is measured or has a file behind it. Where I am guessing I say so.

---

## 1. The work, in one page

**Cipher Platform** is a local-first, evidence-governed agent runtime: a Node.js daemon on loopback,
a desktop face and a terminal client, a model roster served through a certified local engine, an
authority ledger, and hosted models behind the same seam. Zero runtime dependencies; 2,084 tests.

It runs on an ASUS ROG GL703GM (i7-8750H, 16 GB, GTX 1060 6 GB) — a ten-year-old laptop. That
constraint shaped most of the hard decisions.

**December's arc.** The project had been going in circles. On 2026-12-23 I handed it back to M4 with a
finish-line plan built from nine area audits. The same night it finished:

- **19 commits**, each through a pre-push gate that runs the whole suite and refuses the push.
- **2,084 of 2,084** tests on the final run (243 s).
- A **clean-install gate**: 9 of 9 checks from a tracked-files checkout; `/health` reports `BUILD.json`.
- **Two hosted slots proven live**: `DeepSeek-Flash` on the MiniMax endpoint in 3.1 s (2,075 tokens)
  and `qwen/qwen4-35b-a3b` on NVIDIA in 128.2 s (1,929 tokens).
- **ModelScope**: search compatible models with a verdict, install with publisher-hash verification,
  register uncertified, never serve uncertified.
- A **real-console proof** that found a defect 2,084 tests could not see.

---

## 2. Where M4 was genuinely good

1. **It kept a long horizon coherent.** One session, ~2 hours of wall clock, 19 commits, a full-suite
   gate on each push, and no lost context about why a decision had been made.
2. **It wrote the test first and reported the fail-before count.** Every slice says how many of its
   new tests failed before the change (the compaction work: 23 of 23) and after (23 of 23). That one
   habit is what made the record trustworthy.
3. **It refused to weaken a check.** When a test legitimately had to change (a launcher line moved
   because a path became env-overridable), it re-authored the assertion to test the same property and
   said so in the commit - it did not delete or soften it.
4. **It corrected its own claims.** Three documentation claims were stronger than their evidence; it
   weakened the sentences rather than inventing evidence. One of them was mine.
5. **It delegated well.** Up to four parallel workers, each with a written file-ownership boundary,
   each verified by M4 before commit. No conflicts, no lost work.
6. **It read the picture.** When a UI question could not be answered by a test, it captured the real
   thing and read it by eye - and that is exactly how the Tab defect was found.

## 3. Where M4 failed, or cost us

Each entry is the failure, the root cause and the fix.

1. **A regression reached the gate that M4's own verification had missed.** (1,928 of 1,929.)
   *Cause:* it built the regression set by filename pattern instead of grepping the tests for the
   script it had changed. *Fix:* derive the verification set from what changed, not from what the
   change is called. The gate caught it; the habit had to change.
2. **Unit tests could not see a TTY path.** Tab in the terminal's palette silently ended the client
   (Node's legacy readline calls `completer(line, callback)` and ignores the return value, so a
   one-argument completer never resumed stdin and the event loop drained - a clean exit, code 0).
   *Cause:* the keypress path returns early unless stdin is a TTY, and the suite tested only the pure
   helpers. *Fix:* a fake-TTY test that drives the real interactive path, plus a real-console proof.
3. **Three tests time out under suite load.** The computer-use display/window/verify tests and a
   dossier-role test each took 48-53 s and failed the first push; all twelve pass in isolation and a
   direct probe answers in under a second. *Cause:* tests that spawn PowerShell or an external binary
   have no load-tolerant timeout. *Fix (still open):* such tests need a serial phase or a timeout
   that scales with load. This is a suite-design weakness, not a flake.
4. **It drove the desktop and made one mistake.** To prove the palette in a real console it opened a
   window, sent real keystrokes and captured it; the first driver kept sending keys after the window
   had gone. *Checked:* the composer was empty and no stray message had been sent. *Fix:* a hard
   "no target, no keystroke" guard, and it told me what it had done instead of quietly fixing it.
5. **The runtime interrupted it.** A command was cancelled mid-run twice and the goal flipped to
   paused several times; each one ended the turn. M4 could not see the cause from inside.
6. **Months went into models this machine cannot run.** The complete Qwen4 sets are 19.3-26.8 GiB
   against a ~15 GiB ceiling, and one tensor alone is 10.73 GiB. The honest answer turned out to be
   the cloud slot - which now works and is measured. *Lesson:* measure the ceiling before designing
   around a model.
7. **Context is expensive.** The session ended near 540k tokens of a 1M window. I asked it to
   conserve; it did not always succeed (one early log dump was 64 KB).

## 4. The lessons that transfer (this is the part worth keeping)

1. **Derive the verification set from what you changed.** Before committing, grep the tests for every
   filename you touched and run those files. A pattern that "looks like" the change is not a
   verification set.
2. **A green suite is not a proof of a TTY path.** Any code gated on `isTTY` needs a fake-TTY test or
   a real-console proof. Pure-helper tests do not cover the integration, and the failure is silent
   (exit 0, no error).
3. **Tests that spawn a shell or an external binary need load-tolerant timeouts**, or a serial phase.
   Otherwise a busy machine turns them into false failures - and false failures train people to
   distrust the gate.
4. **Make the expensive check the default path.** The pre-push gate caught two real problems in one
   night because it cannot be bypassed. Do not add a skip flag.
5. **Require the fail-before count, not just the pass-after.** "10 of 10 pass" is worth much less than
   "8 of 10 failed before this change".
6. **Parallel agents need written boundaries.** Name the files each worker owns and the ones it must
   not touch. Verify before committing; never commit a worker's word.
7. **Desktop automation must verify its target before every input.** A driver that keeps typing after
   its window is gone will type into something else.
8. **A record that is allowed to be wrong gets corrected.** Review the docs against the evidence at
   the end of a stage and prefer weakening a sentence to inventing evidence.
9. **Measure the host ceiling first.** Then choose the path: RAM, a bridge, or the cloud. We lost
   months to the second step of that sentence.

## 5. How it was finished

Nine area audits, then a finish-line plan with acceptance evidence per item. Stages, each ending in a
decision-log entry. A pre-push gate that runs the whole suite. Disjoint parallel slices, test-first,
verified by the parent before commit. Real proofs instead of summaries: a clean install, live cloud
missions, a real console, live chat modes. And a record pass that corrects anything stronger than its
evidence.

## 6. What is still not verified

- LIVE end to end: no wake-word probe has run.
- The face drift measurement: deferred by me.
- Approval binding across a *real* daemon restart: proven with fresh processes over the same store.
- ModelScope against the live API: nothing was downloaded; the install path is tested against a fake
  transport.
- A multi-line paste, wide characters and Ctrl+P in a real console.

**What M4 did not do:** no gradient training, no borrowed weights, no fabricated evidence. Every claim
above carries a log or a file.

---

## Attachments and where to look

| What | Where |
|---|---|
| Product repository (public) | `github.com/AnonymousNomad/cipher-platform` — branch `feature/plum-circuit-r5-hands`, HEAD `e7309ce` |
| Last gate run | `E:\cipher-platform\evidence\push-gate-20261223g.log` (2,084/2,084) |
| Clean install | `E:\cipher-platform\evidence\phase10-gate-20261223.md` |
| Live cloud proofs | `E:\cipher-platform\evidence\cloud-live-20261223.md` |
| Real-console proof + the Tab defect | `E:\cipher-platform\evidence\palette-console-20261223.md` |
| Live chat-mode proof | `E:\cipher-platform\evidence\verify-20261223-chat-modes.json` |
| Decisions D218-D223 | `E:\cipher-platform\decisions\DECISION_LOG.md` |
| The M4 contest record (December) | `docs/contest/M4_ENGINEERING_RECORD.md` in the repository |
