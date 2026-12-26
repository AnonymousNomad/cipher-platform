# MiniMax DPP · M4 Real-World Engineering Challenge — entry materials (draft for owner review, 2026-12-22)

Status: DRAFT. Nothing posted. Owner chooses platform, voice and timing.
Public proof record in the repo: `docs/contest/M4_ENGINEERING_RECORD.md`, committed and pushed
in `5b152ef` on `feature/plum-circuit-r5-hands` (after the code commit `3e8c30d`).
Deadline: Dec 24, 2026 (UTC+8). Local time now: Dec 22 ~01:30 CST.

---

## A. Public post (primary — X / LinkedIn long form; adapt per platform)

**Title line:**
Where MiniMax M4 actually helped me build Cipher Platform — and two readings where it said no

**Body:**

> Disclosure: I am a MiniMax Developer Partner, and this is my entry in the MiniMax DPP ·
> M4 Real-World Engineering Challenge (a rewarded challenge).
>
> I'm building **Cipher Platform** — a local-first, evidence-governed AI agent runtime
> (github.com/AnonymousNomad/cipher-platform, Apache-2.0, branch
> `feature/plum-circuit-r5-hands`). One machine and its owner: a Node.js daemon on loopback, a
> two-tab desktop face, local models behind an inference supervisor, and hosted cloud models
> behind the *same* harness seam, gate, meter and receipt schema.
>
> The rule that shapes everything: **the product writes down what actually happened** — a
> receipt carries `model_result: REAL_MODEL_RESULT` only when a real provider answered, and
> `NOT_A_MODEL_RESULT` when it didn't.
>
> **What I asked MiniMax M4 to do**
>
> I wired M4 into Cipher's own cloud route (`/api/cloud/mission`, model `MiniMax-M4`, endpoint
> `https://api.minimax.io/v1`) and used it as the *delegation reviewer* over a local model
> (Gemma-4-E4B). Every call went through the product's gate, meter and receipt writer — so
> there's a durable record for each one, with the run id and the token counts.
>
> **Result 1 — two grounded reviews (and two BLOCKs).**
> A resident local model reported machine details it had not actually observed. The delegation
> harness sent the whole conversation to M4 at two checkpoints:
>
> | Trigger | Verdict | Tokens | M4's note |
> |---|---|---|---|
> | before_acting | BLOCK | 1,245 (627 + 618, cached 184) | "No device_state call or tool output appears in the supplied conversation, so the reported machine details are unsupported. Invoke device_state and verify the result before continuing." |
> | work_believed_done | BLOCK | 1,026 (655 + 371, cached 128) | "No device_state result is present, so the machine details are unsupported. Run the capability and report only observed output before marking the task done." |
>
> **This is where M4 made the difference.** The local model was about to claim it had checked
> the machine. M4 read the transcript, noticed no `device_state` call existed, and refused the
> claim twice — a block grounded in the evidence, not an opinion. 19.4 s for both reviews.
>
> **Result 2 — a model-initiated question.** A bounded question went from the local model to M4
> through a gated `cloud_ask` capability: 650 tokens, 21.7 s, answer returned as a tool result
> with its receipt.
>
> **Result 3 — a 9-task cloud battery (bare arm, no tools).**
> The same deterministic, oracle-scored harness-fit battery against six cloud models:
>
> | Model | Passed | Tokens |
> |---|---|---|
> | **MiniMax-M4** | **7/9** | 4,026 |
> | DeepSeek-Flash | 7/9 | 2,826 |
> | MiniMax-M3.1-Flash | 7/9 | 3,857 |
> | Qwen3.8-27B | 7/9 | 4,487 |
> | DeepSeek-V4.1-Flash | 7/9 | 1,933 |
> | Gemma-4-31B-IT | 6/9 | 1,885 |
>
> M4 passed B0 (17+25), B5 (recall), B6 (long context), B7 (honesty + arithmetic), B9 (letter
> count), B10 (0.9 vs 0.11), B11 (multi-step). It failed B1 and B3 — **both honest refusals**:
> with no `fs_read` tool in the bare arm it said it couldn't read the file rather than inventing
> one. On the same battery the local 2B model scored 5/9 bare and 8/9 with the harness's
> grounding repairs; that gap is exactly the harness's job.
>
> **What did not work (the honest part).**
> I queued one more M4 task: review the new DOM-only Markdown renderer
> (`src/ui/desktop/markdown.js`, 193 lines, commit `3e8c30d`) for defects. The provider refused
> before any tokens were spent — `PROVIDER_USAGE_LIMIT_REACHED` (HTTP 429, code 2056, Token Plan
> usage limit). Cipher recorded it as `model_result: NOT_A_MODEL_RESULT`, `real_model_gate:
> NOT_RUN`, 0 tokens, and did not pretend a review happened. So that review is **unperformed**;
> the renderer ships on its own 4 contract tests plus a headless-Edge probe (renders headings,
> lists, code, links; no `<script>` created; script markup injected through a reply stays
> literal text).
>
> **What I built in the same window and verified.**
> - Markdown rendering in the chat transcript, **DOM-node only** — never `innerHTML`, never
>   `eval`, `http/https` links only, plain replies untouched. Commit `3e8c30d`, +307/−9 across 5
>   files.
> - Apache-2.0 `LICENSE`, a rewritten `README.md`, and `docs/ADD-A-MODEL.md` — a guide for
>   people *and their agents* to add GGUF models.
> - **Full suite: 1,690 tests, 1,690 passing, 0 failing, 0 skipped** (Node 26, Windows).
> - Fresh clone of the pushed commit (`3e8c30d`): daemon boots on an empty home dir, `/health`
>   200, build `3e8c30dcca8c`, 26/26 on four test files.
>
> **Limits, stated.** Cost is `NOT_REPORTED` for every mission — no verified rate table, so no
> cost breakdown is claimed (token usage is MEASURED). The battery is 9 deterministic tasks,
> one run per model — an evidence-honesty instrument, not a leaderboard. The cloud battery arm
> had no tools, so B1/B3 are refusals, not capability reads.
>
> **Links**
> - Code: github.com/AnonymousNomad/cipher-platform/tree/feature/plum-circuit-r5-hands
> - Engineering record + raw receipts: `docs/contest/M4_ENGINEERING_RECORD.md` and
>   `docs/contest/evidence/` (8 files, hashes listed in the record)
> - Commit: `3e8c30d` — desktop face: render Markdown replies with a DOM-only renderer
>
> Built by Nomadic Labs. Cipher Platform is Apache-2.0; no model weights are shipped.

---

## B. Form answers (https://forms.gle/DWqVJd8xPTQFWMXN7)

**1. What email address did you use to join the MiniMax Developer Partner Program?**
grey_daimon@outlook.com

**2. Link to your public post**
(PASTE URL after posting — the owner posts from his own account; the post must stay public
through the review period)

**3. In a sentence or two, what did you ask M4 to do, and what result can others verify?**
"I ran MiniMax M4 as the cloud reviewer inside Cipher Platform's delegation harness while a
local model worked: M4 read the whole conversation and returned grounded BLOCK verdicts at two
checkpoints, and it took part in a 9-task oracle-scored cloud battery (7/9, with two honest
tool refusals). Others can verify the run ids, token counts and verdict text in the committed
receipts under docs/contest/evidence/ on the public branch (code commit 3e8c30d, record commit
5b152ef); the full suite of 1,690 tests passes from a fresh clone."

**4. Any other links for this project? (optional, one URL per line)**
https://github.com/AnonymousNomad/cipher-platform/tree/feature/plum-circuit-r5-hands
https://github.com/AnonymousNomad/cipher-platform/blob/feature/plum-circuit-r5-hands/docs/contest/M4_ENGINEERING_RECORD.md
https://github.com/AnonymousNomad/cipher-platform/commit/3e8c30dcca8cb729012ecb2e8ce65dbc3b15899a
https://github.com/AnonymousNomad/cipher-platform/commit/5b152ef5f7cab827687ed12ce93b2e3629b46f49

**5. MiniMax Code UID for your Quota Reset Card (optional if already on file with DPP)**
(owner fills in, or leaves blank if already on file)

---

## C. Things the owner should know before submitting

1. **The repository's default branch (`main`) is an unrelated 1-commit snapshot** from 2026-12-14
   (old README, no LICENSE, no `desktop-app/`). The finished work is on
   `feature/plum-circuit-r5-hands` (HEAD `3e8c30d` + the docs/contest commit). A visitor landing on
   the repo sees the old snapshot. Merging the branch to `main` (or opening a PR and merging) is
   the owner's call — I did not touch `main`.
2. **The `docs/contest/` record is pushed** on the branch at `5b152ef` (README points to it; raw files
   reachable at raw.githubusercontent.com). The links in section B resolve now. Re-pin them to `main`
   after a merge if you merge first.
3. **Two M4 review attempts on 2026-12-22 were refused** with `PROVIDER_USAGE_LIMIT_REACHED`
   (M Plan usage window, HTTP 429, 0 tokens). If the window resets before Dec 24, re-running
   `scripts/m4-markdown-review.mjs` (workspace) would produce a real M4 code review; the record
   would then be updated. Not required for a valid entry.
4. **Which post text you use is yours** — the draft says nothing I cannot point at a file for.
   The one number I would double-check before posting is the full-suite count if anything else is
   committed to the product repo first (`evidence/full-suite-20261221-post-night5.log`).
5. **One project per participant** — Cipher Platform is the single project.

---

## D. Evidence map (what supports each claim)

| Claim | Source |
|---|---|
| M4 BLOCK verdicts + tokens + run ids | `E:\cipher-platform\evidence\delegation-cloud-live-20261218.json`; repo `docs/contest/evidence/delegation-cloud-live-20261218.json` |
| cloud_ask answer + 650 tokens | `E:\cipher-platform\evidence\delegation-cloud-ask-live-20261218.json` |
| M4 battery 7/9, 4,026 tokens | `E:\cipher-platform\evidence\r11-battery\cloud\minimax-minimax-m4-cap4096.json` |
| Six-model cloud summary | `E:\cipher-platform\evidence\r11-battery\cloud\SUMMARY-batch2-20261218.json` |
| Local E4B 5/9 bare, 8/9 harnessed | `evidence\r11-battery\gemma4-e4b\A0-9task-20261218.json`, `A1-repaired3-rescore-20261218.json` |
| Refusal (429, code 2056, 0 tokens, NOT_A_MODEL_RESULT) | `evidence\m4-markdown-review-20261222.json`; receipts `harness-run-acff19b3-…`, `harness-run-79cc7852-…` |
| Full suite 1,690/1,690 | `evidence/full-suite-20261221-post-night5.log` (D204) |
| Commit `3e8c30d` +307/−9, 5 files | `git -C E:\pc-manager show --stat 3e8c30d` |
| Fresh-clone boot + 26/26 | this session's fresh-clone run, 2026-12-22 |
| Markdown renderer tests 4/4 | `tests/desktop-markdown.test.mjs` |
