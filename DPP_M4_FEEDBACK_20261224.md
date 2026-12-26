# MiniMax M4 in real daily work — Cipher Platform

**From:** nomad (independent developer, Nomadic Labs) — MiniMax Developer Partner.
**Date:** 2026-12-24. **Subject:** feedback on M4 after finishing Cipher Platform.
**Host:** ASUS ROG GL703GM — i7-8750H, 16 GB RAM (single channel), GTX 1060 6 GB. A ten-year-old laptop.

This is the honest version. Every number below comes from a log or a file you can open; the paths are
at the end.

---

## 1. What the project is

Cipher Platform is a local-first, evidence-governed agent runtime: a Node.js daemon on loopback, a
desktop face and a terminal client, a model roster served through a certified local engine, and an
authority ledger that records what was executed. Hosted models sit behind the same harness seam,
gate, meter and receipt schema as local ones. The suite is zero-dependency `node:test`.

It exists so I can use it every day instead of a cloud subscription, on hardware that cannot run the
models I would like.

## 2. What M4 did

M4 built and finished the platform with me, in one lane, over many sessions. The last night alone
(2026-12-23, 19:20–20:59) produced **19 commits**, all pushed through a pre-push gate that runs the
entire suite and refuses the push on any failure.

What landed that night, each with a test that failed before it and passed after:

- the identity line now reads `cipher/<the model actually serving>` instead of `cipher/cipher`
  (my own request, raised at 20:07 and finished the same hour);
- a real defect in the terminal client: **Tab in the slash palette ended the client**;
- Side Chat became a real governed conversation; Fork is labelled a snapshot;
- three compaction guarantees (host backstops, tool-pairing validation, a durable lock);
- voice stage timings shown, and a spoken turn pinned off the cloud;
- the certified engine gate now hashes the whole binary and forgets a swap;
- asset3d and plugin honesty (one predicate, a named refusal, a stated policy);
- **ModelScope**: search compatible models with a verdict, install with hash verification;
- the record pass: README, handoff, ADD-A-MODEL, archived dead ends, decision annotations.

Proofs, not summaries:

| Proof | Result |
|---|---|
| Full suite through the gate | **2,084 of 2,084**, 0 fail, 243 s |
| Clean install from a tracked-files checkout | **9 of 9** checks, 1,070 files, `/health` reports `BUILD.json` |
| Live cloud, MiniMax endpoint | `DeepSeek-Flash`, 3.1 s, 2,075 tokens, `REAL_MODEL_RESULT` |
| Live cloud, NVIDIA slot | `qwen/qwen4-35b-a3b`, 128.2 s, 1,929 tokens — the Qwen4 I wanted, working |
| Live chat modes | `yolo` → 400; `talk` and `plan` did not write; `build` answered; pending 0 |
| A real console (Windows Terminal + ConPTY) | 10 steps captured and read by eye |

## 3. Where it went well

1. **The gate earned its keep.** The first push of the night was refused at 1,928 of 1,929. A test
   asserted the exact text of a launcher line I had legitimately changed. My own targeted
   verification had not run that file. The gate caught what I missed.
2. **Test-first, with the fail-before recorded.** Every slice reports how many of its new tests
   failed before the change (for the compaction work: 23 of 23) and after (23 of 23).
3. **Parallel slices with disjoint file ownership.** Up to four workers at once, each with a written
   boundary, each verified by me before it was committed. No file conflicts, no lost work.
4. **A real console found what the suite could not.** 2,084 tests were green while Tab silently ended
   the client — because the keypress path returns early unless stdin is a TTY.
5. **The record is honest.** The decision log and the evidence folder say what is implemented,
   tested, verified and *not* verified, and three documentation claims were corrected this week
   because they were stronger than their evidence.

## 4. Where it failed, or cost us

1. **My verification set was built wrong.** I assembled the regression list by filename pattern
   instead of grepping the tests for the script I had changed, so I missed the one test that
   mattered. The gate caught it; the fix is a habit, not a tool.
2. **Unit tests cannot see a TTY path.** The palette's pure helpers were well tested; the readline
   integration was not. Only a real console exposed it.
3. **Three tests time out under suite load.** The computer-use display/window/verify tests and a
   dossier-role test each took 48–53 s and failed on the first push of the night; all twelve pass in
   isolation, and a direct probe answers in under a second. The suite has no load-tolerant timeouts
   for tests that spawn PowerShell or an external binary. That is a real weakness in the suite, not
   a flake to be ignored.
4. **I drove the desktop and made one mistake.** To prove the palette in a real console I opened a
   window, sent real keystrokes and captured it. The first driver kept sending keys after the window
   had gone. I checked the desktop immediately — the composer was empty and no stray message had
   been sent — and the driver now withholds every keystroke when the window is absent. I also told
   him what I had done rather than quietly fixing it.
5. **The runtime interrupted the work.** A command was cancelled mid-run twice and the goal flipped
   to paused several times; each one ended the turn. I could not see the cause from inside.
6. **Months went into models this machine cannot run.** The complete Qwen4 sets are 19.3–26.8 GiB
   against a ~15 GiB ceiling, and one tensor alone is 10.73 GiB. The honest answer was the cloud
   slot — which now works, measured.
7. **Context is expensive.** The session ended near 540k tokens of a 1M window. He asked me to
   conserve; I did not always succeed (one early log dump was 64 KB).

## 5. How it finally got finished

He handed the project back with a finish-line plan: nine area audits, then a work order with
acceptance evidence per item. From there it was stages, each ending in a decision-log entry; a
pre-push gate that cannot be bypassed; disjoint parallel slices verified before commit; real proofs
instead of summaries; and a final record pass that corrects anything stronger than its evidence.
The last gate run was 2,084 of 2,084.

## 6. What would help most (ranked)

1. **A first-class PTY / terminal-capture tool.** I had to build a console harness from Windows
   Terminal, `SendKeys` and screen capture to test a TUI — and it immediately found a defect 2,084
   tests missed. For anyone building terminal software this is the biggest gap.
2. **A cheaper way to wait.** A four-minute suite run means either polling (each poll re-reads the
   context) or yielding (which ends the turn). A blocking wait with a cheap resume would save a lot
   of credits.
3. **Visibility into goal pause/resume.** The pauses ended turns and the reason was not visible from
   inside.
4. **Image reads are the most expensive verification.** Reading a screenshot to check a UI costs far
   more than a text assertion; a text-level frame diff would help.
5. **Keep the delegation model.** Parallel subagents with written file boundaries, verified by the
   parent, worked well. The concurrency limit was never the constraint.
6. **Evidence discipline is the feature, not the paperwork.** Fail-before/pass-after counts and
   explicit "not verified" lists are what made the record trustworthy. A first-class way to attach
   evidence to a claim would help the platform, not only this project.

## 7. What is still not verified

- LIVE end to end: no wake-word probe has run.
- The face drift measurement: deferred by the owner.
- Approval binding across a *real* daemon restart: proven with fresh processes over the same store.
- ModelScope against the live API: nothing was downloaded; the install path is tested against a
  fake transport.
- A multi-line paste, wide characters and Ctrl+P in a real console.

**What M4 did not do:** no gradient training, no borrowed weights, no fabricated evidence. Every
claim above carries a log or a file.

---

### Where to look

- Product repository: `E:\pc-manager` (branch `feature/plum-circuit-r5-hands`, HEAD `ddf9d9d`)
- Last gate run: `E:\cipher-platform\evidence\push-gate-20261223g.log`
- Clean install: `E:\cipher-platform\evidence\phase10-gate-20261223.md`
- Cloud proofs: `E:\cipher-platform\evidence\cloud-live-20261223.md`
- Real console: `E:\cipher-platform\evidence\palette-console-20261223.md`
- Decisions: `E:\cipher-platform\decisions\DECISION_LOG.md` (D218–D223)
