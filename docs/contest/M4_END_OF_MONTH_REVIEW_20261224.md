# End-of-month review — MiniMax M4 on Cipher Platform (December 2026)

Written for the MiniMax developer team. It answers the pinned question in the DPP feedback
channel — *what did you hand to M4 instead of your usual model, and what did you still keep on
the other model, and why* — with the numbers and the failures, not just the wins.

Everything below was measured. The raw gate logs, receipts and captured frames live in a private
planning repository and are available on request; the repository you are reading is the product.

---

## 1. The work

**Cipher Platform** is a local-first, evidence-governed agent runtime: a Node.js daemon on
loopback, a desktop face and a terminal client, a model roster served through a certified local
engine, an authority ledger, and hosted models behind the same seam. Zero runtime dependencies;
2,084 tests.

It runs on a ten-year-old laptop (i7-8750H, 16 GB, GTX 1060 6 GB). That constraint shaped most of
the hard decisions.

**December's arc.** The project had been going in circles. On 2026-12-23 the owner handed it back
to M4 with a finish-line plan built from nine area audits. The same night it finished:

- **19 commits**, each through a pre-push gate that runs the whole suite and refuses the push.
- **2,084 of 2,084** tests on the final run.
- A **clean-install gate**: 9 of 9 checks from a tracked-files checkout; `/health` reports
  `BUILD.json`.
- **Two hosted slots proven live**: `DeepSeek-Flash` on the MiniMax endpoint in 3.1 s (2,075
  tokens) and `qwen/qwen4-35b-a3b` on NVIDIA in 128.2 s (1,929 tokens).
- **ModelScope**: search compatible models with a verdict, install with publisher-hash
  verification, register uncertified, never serve uncertified.
- A **real-console proof** that found a defect 2,084 tests could not see.

## 2. What was handed to M4, and what was not

**Handed to M4:** the whole build — the daemon, the harness, the tests and the record. It wrote
each test first and reported how many of its new tests failed before the change (the compaction
work: 23 of 23) and after (23 of 23). When a test legitimately had to change, it re-authored the
assertion to test the same property and said so in the commit; it did not weaken the check.

**Kept on another model:** the owner's daily resident turns run on a small local model (Gemma 4
E4B - fast, uncensored), and the heavy models this laptop cannot run go to a hosted slot. M4 was
the builder and the verifier, not the chat.

## 3. Where M4 was genuinely good

1. **It kept a long horizon coherent** - one session, 19 commits, a full-suite gate on each push,
   and no lost context about why a decision had been made.
2. **It reported the fail-before count**, which is what made the record trustworthy.
3. **It refused to weaken a check**, and said so when a test legitimately changed.
4. **It corrected its own claims** - three documentation claims were stronger than their evidence;
   it weakened the sentences rather than inventing evidence. One of them was the owner's.
5. **It delegated well** - up to four parallel workers, each with a written file-ownership
   boundary, each verified before commit.
6. **It read the picture.** When a UI question could not be answered by a test, it captured the real
   thing and read it by eye - which is how the defect in section 5 was found.

## 4. Where M4 failed, or cost us

1. **A regression reached the gate that its own verification had missed** (1,928 of 1,929).
   *Cause:* it built the regression set by filename pattern instead of grepping the tests for the
   script it had changed.
2. **Unit tests could not see a TTY path** - see section 5.
3. **Three tests time out under suite load.** The computer-use display/window/verify tests and a
   dossier-role test each took 48-53 s and failed the first push; all twelve pass in isolation and a
   direct probe answers in under a second. *Cause:* tests that spawn a shell or an external binary
   have no load-tolerant timeout. This is a suite-design weakness, not a flake.
4. **It drove the desktop and made one mistake.** To prove the palette in a real console it opened
   a window, sent real keystrokes and captured it; the first driver kept sending keys after the
   window had gone. *Checked:* nothing was typed into anything else. *Fix:* a hard "no target, no
   keystroke" guard - and it reported the mistake instead of quietly fixing it.
5. **The runtime interrupted it.** A command was cancelled mid-run twice and the goal flipped to
   paused several times; each one ended the turn, and the cause was not visible from inside.
6. **Months went into models this machine cannot run.** The complete Qwen4 sets are 19.3-26.8 GiB
   against a ~15 GiB ceiling, and one tensor alone is 10.73 GiB. The honest answer turned out to be
   the hosted slot, which now works and is measured.
7. **Context is expensive.** The session ended near 540k tokens of a 1M window.

## 5. The defect a real console found

The terminal palette was driven in a real Windows Terminal console (ConPTY) and captured frame by
frame: open, filter, arrow, Tab fill, Esc close with no row left behind, and a resize without
tearing are proven. The same proof found that **Tab in the palette ended the client**: Node's
legacy readline calls `completer(line, callback)` and ignores the return value, so a one-argument
completer never ran its callback, stdin never resumed, and the event loop drained - a clean exit
with code 0, no line submitted, no close event.

No unit test could reach it, because the keypress path returns early unless stdin is a TTY. The fix
is two lines and a fake-TTY test that fails before it.

## 6. The lessons that transfer

1. **Derive the verification set from what you changed** - grep the tests for every filename you
   touched and run those files.
2. **A green suite is not a proof of a TTY path.** Any code gated on `isTTY` needs a fake-TTY test
   or a real-console proof; the failure is silent (exit 0, no error).
3. **Tests that spawn a shell or an external binary need load-tolerant timeouts**, or a serial
   phase. Otherwise a busy machine turns them into false failures, and false failures train people
   to distrust the gate.
4. **Make the expensive check the default path.** The pre-push gate caught two real problems in one
   night because it cannot be bypassed.
5. **Require the fail-before count, not just the pass-after.**
6. **Parallel agents need written boundaries**, and the parent verifies before committing.
7. **Desktop automation must verify its target before every input.**
8. **A record that is allowed to be wrong gets corrected.** Prefer weakening a sentence to inventing
   evidence.
9. **Measure the host ceiling first**, then choose the path: RAM, a bridge, or the cloud.

## 7. How it was finished

Nine area audits, then a finish-line plan with acceptance evidence per item. Stages, each ending in
a decision-log entry. A pre-push gate that runs the whole suite. Disjoint parallel slices,
test-first, verified before commit. Real proofs instead of summaries. And a record pass that
corrects anything stronger than its evidence.

## 8. What is still not verified

- LIVE end to end: no wake-word probe has run.
- The face drift measurement: deferred by the owner.
- Approval binding across a *real* daemon restart: proven with fresh processes over the same store.
- ModelScope against the live API: nothing was downloaded; the install path is tested against a fake
  transport.
- A multi-line paste, wide characters and Ctrl+P in a real console.

**What M4 did not do:** no gradient training, no borrowed weights, no fabricated evidence.

---

*The earlier record of where the hosted MiniMax M4 model was used inside the product is
[`M4_ENGINEERING_RECORD.md`](M4_ENGINEERING_RECORD.md).*
