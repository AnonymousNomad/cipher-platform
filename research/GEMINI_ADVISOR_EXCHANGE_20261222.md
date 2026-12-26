# Gemini advisor exchange — 2026-12-22 morning (CST)

Browser session: the owner's Gemini tab, existing "Series Recommendations" conversation, continued in the same session as he asked. The briefing (full state dump: product, stack, verified build, git/release state, contest and deadline, this morning's Gemma-26B RAM-window probe, open gaps) was sent by MCode and Gemini replied once (single reply, ~10.8 KB).

## Gemini reply (verbatim, as read from the page)

Good snapshot—the engineering discipline here (fail-closed admission, zero-token refusal accounting, DOM-only Markdown rendering, fresh-clone smoke check) is stronger than most contest entries. The risk right now isn't missing features; it's shipping a stale default branch, overclaiming the roster/battery, or burning tonight on an HDD-bound 26B probe that adds nothing to the submission. Remember the clock: UTC+8 is 14 hours ahead of CST, so if the cutoff is Dec 24 23:59 UTC+8 you have until Dec 24 09:59 CST—and if it means Dec 24 00:00 UTC+8, you only have until tomorrow morning (Dec 23 10:00 CST). Entering tonight covers both.

1. Plan Sanity-Check: Blocking vs. Cut

Truly blocking before tonight's post:
- main is stale (9ce42a1, Dec 14, no LICENSE, no desktop-app, old README). Fix this before any public URL goes live; a judge landing on the repo root sees an unlicensed week-old snapshot.
- Daemon is down (scripts/cipher-service.cmd). Restart it, confirm /health 200 with resident gemma4-e4b, and capture/verify your steady-state baseline.
- One clean hygiene sweep before merge: Confirm zero secrets, personal paths, honeypot/admin routes, or accidental private artifacts in tracked files and pushed git history (including checking planning at 92f52bc if it's pushed to the public remote).
- Fix path/unit mismatches in public docs & draft (E:\pc-manager vs. E:\cipher-platform; 13.29 GB vs. 12.67 GiB—details in §3).
- Re-check the submission URLs logged out (incognito) so the Google Form points to a permanently public permalink, not a gated draft or stale branch.

Cut immediately (zero impact on tonight's submission):
- gemma4-26b-a4b partial-offload probe
- glm-4.7-flash-reap-23b r8 cutover
- Left-sidebar plugins / GitHub icon
- Installer/packaging, image attachments (mmproj), CIRA (R10), plugin importers, computer-use testing, UI wishlist

Smallest honest path to submit tonight (in order):
1. Restart the Cipher daemon and verify /health + E4B baseline.
2. Run a 2-minute hygiene check on feature/plum-circuit-r5-hands (git diff --stat 3e8c30d..5b152ef, secret/path grep, confirm research/CONTEST_POST_DRAFT_20261222.md isn't leaking private metadata).
3. Open PR feature/plum-circuit-r5-hands → main, merge without squashing (preserving cited SHAs 3e8c30d / 5b152ef), push an annotated tag (e.g., v0.1.0-m4-contest), and publish a short GitHub Release stating what is and isn't in the repo.
4. (Optional, 30 s cap, one shot only) Run m4-markdown-review.mjs once—no retries. Per MiniMax's API docs, error 2056 is commonly a 5-hour rolling quota window (though it also fires with 0/0 used on plan/model mismatches), so it may have cleared since yesterday. If it returns 429 again, leave NOT_RUN intact—don't stall submission waiting for it.
5. Publish the canonical public write-up, verify it loads unauthenticated, post the short cross-link in Discord, and submit the Google Form.

2. Immediate Decisions

(a) Branch / PR / Tag: PR + non-squash merge to main + annotated tag + GitHub Release. Don't leave an unmerged PR open (repo root stays on 9ce42a1), and don't squash-merge—if docs/contest/M4_ENGINEERING_RECORD.md cites 3e8c30d or 5b152ef, squashing orphans those SHA references. Pin the contest post to the release tag so later edits don't drift from the judged snapshot.

(b) Contest sequencing: Post live first, then Google Form. Put the full engineering write-up on a permanent public URL you control (nomadic-labs.dev or a dedicated page/repo release note) and drop a concise summary + link in Discord if the challenge monitors Discord. Double-check the form wording: if it accepts a website post, submit that permalink; if it asks specifically for Discord/social, submit the public post URL and link the website write-up from it. Confirm the live URL opens in an incognito window before clicking submit.

(c) Gemma-4-26B-A4B probe: Stop and defer. Look at the actual headroom math—the HDD SHA-256 bottleneck isn't even the worst part: VRAM margin at N=11 is ~197 MiB. 5,254,915,680 + 230,686,720 = 5,485,602,400 B (5,231 MiB) against 5,428 MiB free VRAM. That leaves almost nothing for Vulkan compute scratch, batch 256 / ubatch 128 buffers, or Windows DWM spikes. N=12 (5,639 MiB) and N=13 (6,040 MiB) cannot fit the current 5,428 MiB free VRAM window. EmptyWorkingSet is fool's gold for inference. Evicting idle pages inflates available_memory() long enough to sneak past the admission gate, then forces hard page faults right back into the HDD—which helps explain queue depth 167 and 2–5 MB/s throughput alongside CacheTask. Even if it clears SHA-256, runtime thrashing will be brutal. Post-submission fix: Don't fight a contended HDD; free space on the 128 GB SSD for a single temporary probe (if feasible), drop ubatch to 64 or skip EmptyWorkingSet, and verify whether N=11 actually survives graph allocation and first-token decode. Also note the laptop's practical ceiling honestly if it fails.

(d) Left-sidebar plug-ins / GitHub icon: Defer until after submission. When you do build v1, skip plugin importers completely and ship a tiny, read-only Integrations drawer driven by a static JSON manifest (name, icon, external link, status badge: wired / design-only / planned, declared capability list, zero dynamic import()). Build a single read-only GitHub probe in v2 once the trust/credential boundary is proven. Don't ship dead buttons or fake "Plugin Store" chrome.

3. What a Strong Reviewer Will Call Overclaimed, Incomplete, or Unverifiable

- The six-model battery has zero discriminative power at the top: Five of six models scored 7/9 (and Gemma-4-31B-IT scored 6/9), with the two misses being honest refusals for a missing fs_read tool. On an n=9 set where 5 models max out the 7 solvable tasks (7/7), do not frame this as a model benchmark or comparison leaderboard. Present it strictly as a tool-boundary honesty smoke test—and add date, temperature, thinking-mode config, and whether all 5 failed the exact same 2 tasks.
- Two BLOCK delegation reviews need outcomes: Both M4 reviews (before_acting and work_believed_done) returned BLOCK (1,245 / 1,026 tokens; 19.4 s—clarify whether 19.4 s is per call or combined). A reviewer will immediately ask: Did M4 catch a real bug, or produce a false positive, and what happened next? Add one factual sentence per receipt stating the defect/judgment call and final human disposition.
- Engine source opacity vs. "Apache-2.0 local-first harness": E:\covert-engine-r7-src is outside E:\pc-manager. If reviewers can't clone and build the engine from GitHub, state bluntly in the README and contest post that Covert Engine (r7) is currently maintained/built separately and is not yet published in this repository, and specify exactly what does run from a bare clone (tests, cloud adapter, desktop UI) without E:\covert-engine-r7 or local GGUFs.
- Disk roster ≠ supported runtime on this laptop: Listing qwen4-35b-a3b (26.76 GB), inkling-2-mini, glm-4.7-flash-reap-23b, and gemma4-26b-a4b beside gemma4-e4b invites "how does a 26.76 GB model run in 16 GB RAM?" Split the roster into a crisp table with three states: Certified & serving on r7 (gemma4-e4b, etc.), Blocked by engine version / arch gate (qwen4exp, inkling2_loop, glm-4.7-flash-reap-23b), and On disk / hardware-constrained (gemma4-26b-a4b probe uncompleted).
- Path & byte-unit mismatches in the handoff: Repo is listed as E:\pc-manager, yet §4 points to E:\cipher-platform\scripts\m4-markdown-review.mjs. Verify which clone is canonical and clean up any stale local path strings before publishing. gemma4-26b-a4b is listed as 13.29 GB in §2 (12.38 GiB binary), yet §5A reports reading ~10.4 GB of 12.67 GiB (13.60 GB decimal)—a ~310 MB gap. Verify the exact byte length via stat before citing it in evidence/.
- Admission gate checks RAM, not VRAM: The admission formula guards sys.available_memory() cleanly, which is great—just don't claim "full resource admission" if Vulkan VRAM + compute-graph scratch isn't gated the same way. Call that out as a known limitation; reviewers reward systems honesty.
- Fresh-clone SHA gap: The fresh clone tested 3e8c30dcca8c, one commit before 5b152ef. Verify git diff --stat 3e8c30d..5b152ef is strictly docs/evidence, or re-run the targeted 59-test smoke check on the final tagged main commit before citing it.
- Don't apologize for the M4 NOT_RUN review—highlight the error handling: Cipher classified MiniMax 429 (2056) as retryable: false, recorded NOT_A_MODEL_RESULT / 0 tokens, and refused to fake a review or burn backoff loops (a known pain point in other agent harnesses when 2056 returns without Retry-After). That's actually one of your strongest engineering receipts.

4. What MCode Missed

- Third-party licence / NOTICE check (your own binding rule): Having Apache-2.0 in LICENSE only covers your repo's original source. Confirm you have a short NOTICE / THIRD_PARTY_NOTICES.md separating: Your code (Apache-2.0) / Underlying/referenced runtime dependencies (llama.cpp is MIT; verify .NET 10 / WebView2 and any vendored JS/CSS/font/icon licenses) / Model weights (never redistributed in the repo, governed by their own separate licenses—e.g., Apache/MIT vs. custom community licenses like Gemma Terms of Use).
- GitHub repo polish before broadcasting: Default branch set to main, repo description + concise topics, verify docs/screenshots/ renders cleanly with relative paths (no broken Windows separators), and ensure planning (92f52bc) doesn't expose raw scratch notes or email addresses you don't want scraped (also verify the Google Form email stays form-only, never pasted in the public README or post).
- Exact contest rules check: Confirm on the challenge page/Discord whether there is a required tag, format, judging rubric, or UTC+8 hour cutoff—and confirm whether the optional MiniMax Code UID field is needed for prize eligibility or Token Plan tracking.
- Covert Coder quarantine: Keep Covert Coder completely separate in the release README and contest post (at most one line under future scope, or omit entirely) so judges never mistake the harness for a game-dev suite.
- Verify E:\pc-manager vs. E:\cipher-platform aren't diverged copies: If m4-markdown-review.mjs was written in a second working tree, reconcile or document it so receipts point back to one canonical source.

Direct order to hand MCode right now: Restart the daemon, run the diff/secret/path hygiene check + NOTICE check on feature/plum-circuit-r5-hands, fix the GB/GiB, E:\cipher-platform, BLOCK-outcome, and 7/9 framing lines in M4_ENGINEERING_RECORD.md and CONTEST_POST_DRAFT_20261222.md, open and non-squash-merge the PR to main, tag the release, and stop touching code—leave Gemma-26B and sidebar plugins strictly for tomorrow.
