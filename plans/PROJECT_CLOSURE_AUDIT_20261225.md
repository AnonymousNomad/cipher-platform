# Project closure audit — what we have, what is half-done, what was forgotten

_2026-12-25. Operator: go through everything already built; find what is half-assed; close before expanding. One thing at a time. Method: verified against the tree at f30d954, records read: PARKING_LOT.md, AGENT_NOTES.md, research/REASSESSMENT_20261224.md (§2 §4 §5), evidence/FACE_AUDIT_20261224.md, plans/PLAN_24H_20261224.md, plans/TEARDOWN_LESSONS_LEDGER_20261225.md, plans/RELEASE_READINESS_PROGRAM_20261225.md, plans/HARNESS_CARRY_THE_LOAD_20261225.md, plans/DESIGN_REFERENCE_AND_CIPHER_UI_PLAN_20261225.md._

## 1. Verified baseline (today)

- HEAD f30d954 pushed to origin; **full gate 2,309 / 2,309 pass, 0 fail, 0 skipped** (259 s, CI=1); pre-push gate ran the same suite OK. 333 test files; 198 capabilities (102 read / 88 action / 8 destructive).
- Live checks today: browser-dev open/evidence/eval on the face OK (console [], 5 network events); YOURS PTY prompt+command OK; theme-reverted screenshot OK; zero console errors.
- Skipped tests (24 skip clauses in 9 files): all conditional — live-stack offline skips, Windows-only, or pty/helper-missing skips; **no test is permanently disabled**.
- TODO/FIXME markers in src: 11 — truthful "not implemented" notes (voice continuous listening, sandbox env override, North research) + vendored xterm; no hidden TODO defect list.
- Portable ZIP accepted 2026-12-24 from clean unzip (docs/VERIFICATION.md); not re-run today.

## 2. Register A — closed recently (do not reopen)

Image generation (first image exists, bridge 7d421c0 + card lease aa2ed05); skills mounted across 4 roots with review gate (b70361a, 8ba34c3) — 202 skills listed, operator review pending for use; MCP config seeded (nomadic-research, studio-mcp); /api/authority/grant + revoke operator-only (00eb049); compaction archive writer cap (00eb049); worker mesh / approval-resume / arg-repair / tool-format / hooks / SOP auto-load / MCP client+panel / subagent settings (teardown 2026-12-24, verified); slice 1 theme reverted (f30d954); slices 2–3 terminal panel + terminals + jobs (0e9070d, 1a69cf8); why_is_this_running capability; face-audit finding #1 (dropped connection) fixed (dcfec62).

## 3. Register B — HALF-DONE or not wired (exists, but not doing its job yet)

1. **Lessons never loaded**: src/delegation/memory-lessons.mjs records lessons; not read into any prompt. (H1)
2. **Skills can be read, not authored**: skill_search/skill_read + mount + review gate work; no skill_draft/skill improve capability. (H2)
3. **Scoreboard without routing**: src/harness/scoreboard.mjs + /api/harness/scoreboard exist; per-role model routing ("which model for what") and role qualification absent; role_qualification_count 0. (H6)
4. **Sub-agent pool partial**: write ownership, context isolation, concurrency cap in; local API pool + aliases not built.
5. **EKG not where the operator wants it**: #cc-ecg-svg sits inside the ENGINE PULSE card (right-rail STATUS tab); top-right header has no heartbeat; heartbeat→orb (BUILD) not built.
6. **UI structure**: settings.html is one page of 9 cards (MODELS, GET A MODEL ×2, ADVISOR, SUBAGENTS, MCP SERVERS, SOPs, LIFECYCLE HOOKS, CLOUD ENDPOINTS) — no left-nav hub, no settings search, no Plugins/Skills/Agents pages, no Usage & model provider page, no right-panel FILES/BROWSER tabs, no WORK tab growth (subagents/jobs/deliverables), no session list, no TTFT/tok-s/cache status line.
7. **Scratchpad continuity** for long autonomous small-model runs: not wired (slice 5); MCode's four deterministic post-compaction backstops not built.
8. **Cloud delegation D2 HANDOFF / D3 PARALLEL + cost rate table**: not built (BLUEPRINT_BACKLOG).
9. **R11 harness-model fit gate**: OPEN (battery + profiles written).
10. **Sandbox inherited-host-env leak / sandboxed build**: carried open.
11. **D224 advisor verdict**: recorded on the turn; ledger says resident feeds ADVISOR REVIEW back (resident.mjs:1817-1826) but DECISION_LOG D224 says not fed back — **contradiction to verify**.
12. **Every-button audit**: static pass done (30 controls, 0 dead: 4 false alarms + 6 fetch targets explained); per-control evidence table + live click-through + security review + debug pass still to do.
13. **Capture folder collision**: vision/voice/ADB write PNG/WAV/JSON into CipherHome\\scratchpad (the scratchpad notes folder; 14 files on 2026-12-25) — fix = captures directory.
14. **Face-audit findings open (2026-12-24)**: #2 INSTALLED shows an absent roster tier (deliberate record, question whether the face hides it); #3 advisor has no default model named; #4 LIVE CAPTURE line stale after LIVE off; #5 cancelled turn paints ERROR chip; #6 fifty goals on record (stale fixtures) fill MISSION; #7 OPERATOR button gives no feedback when nothing waits; #8 cloud RUN hint vs refusal OBJECTIVE_REQUIRED mismatch; #10 review mode shows raw enum when_asked; #11 voice input cannot transcribe (no STT runtime). Also never exercised: PAUSE/STOP on a running goal, model SWAP, DELEGATE path, ModelScope search; a leftover test goal g_a4a9db93 ("face audit pause/stop") is still OPEN in the home.
15. **68 known failures** from the 2026-12-14 full audit: no closure record found since; **status unknown — must re-verify** (gate is green; these were audit findings, not gate failures).
16. **Record drift**: cipher-platform README says 2,218 tests @ 06301fa; docs/VERIFICATION.md says 2,094 @ 2026-12-24; gate is now 2,309 @ f30d954. e:\\pc-manager\\README.md still carries old status text. Registry lists present:false tiers (pinned by model-lineup-closure test — deliberate).

## 4. Register C — DESIGN ONLY / not started (no code)

Multi-window secondary surfaces; in-app Hugging Face catalog window + certify route (module exists, route+window missing); game-development crew manifest (depends on sub-agent pool); tablet companion (Edge client; scoped-authority done); cloud builder on Qwen4 + NVIDIA endpoint kept current (endpoint record + verify route); 3D asset generation (Lux3D Vulkan runtime on disk E:\\CipherTools\\lux3d; TripoSR probe never run); CIRA (R10 design study 2026-12-18, own harness); second-opinion plugin (owner backlog); Instagram plugin (owner backlog, blocked on egress/credential vault); WSP research lane (owner decision); MEGAsync registration (owner account); dead NuGet junction (owner); RAM 32 GB kit + storage cleanup (owner); Cipher's Worker Mesh identity (owner).

Teardown backlog (not yet sliced, TEARDOWN_LESSONS_LEDGER): headless exec --json (TUI -p --json exists — verify parity); session library (new/list/resume/fork/archive/rename/export/search); review mode; turn diff/checkpoint/rewind; JSON-RPC app-server + SDK + ACP; MCP parity (streamable HTTP/OAuth/resources/per-tool approval); custom agents/roles + per-agent model; approval policy rules + named profiles; project-scoped config + AGENTS.md layering + trust gate; plugin manifest expansion (mcpServers/hooks/skills); unified settings file + page; hub metadata before download (num_parameters/gated filters); @file mentions, attachments, F2 recents; multi-agent dashboard; provider/model depth + usage/cost; TUI status line; runtime gaps (persistent prompt/KV cache, grammar-constrained tool calls, keep-alive/TTL, request scheduler, workspace checkpoints, embeddings+rerank, KV cache types + flash-attn exposure, speculative decoding).

## 5. Closure order v1 (one thing at a time) — decisions made, operator can correct lines

**C0 — small closures (all cheap, each with tests)**
1. Captures directory (vision/voice/ADB → CipherHome\\captures, not scratchpad).
2. Face-audit quick fixes: #4 stale CAPTURE label, #5 cancelled→not ERROR, #7 OPERATOR feedback, #8 hint/refusal text, #10 raw enum, #6 MISSION clutter (filter/limit stale fixtures), #2 hide-absent decision, #3 advisor default model.
3. Docs sync: VERIFICATION.md + README test counts/hash (2,309 @ f30d954).
4. Verify the 68-findings status and D224 contradiction; record the result.

**C1 — Lane 1 hardening (in progress)**: per-control evidence table + live click-through; security review (auth/CSRF/origin/egress/secret scrub/sandbox/storage/paths/plugins/MCP); debug pass; release docs; tag + portable acceptance.

**C2 — UI structure in the restored palette (operator approved)**: settings hub (left nav + search); Usage & model page; Plugins page (Official/Personal, built-ins + REA + Context7 optional); right panel FILES + BROWSER tabs; WORK tab (appears with subagents/jobs/deliverables); merged RESOURCES card (RAM/VRAM/CPU/memory-storage/context/fit badge/engine/tok-s/first token); top-right EKG heartbeat → orb; session list; status line. Then slice 6 mode bars.

**C3 — Harness carries the load (ordered)**: H1 learning loop wired; H2 skill authoring; H3 context engine (slice 5 scratchpad + backstops + context meter); H4 session recall; H5 scheduled tasks (cron — missing today, and needed for daily dependence); H6 per-role model routing; H7 tools/SOPs.

**C4 — Gap closure**: REA wiring (MCP + skill; native fallback); browser DevTools parity + CDP live tab; subagent pool; voice STT (#11); cloud D2/D3; R11 fit gate; sandbox env leak; advisor default.

**C4.5 — 3D ASSET GENERATOR (RELEASE BLOCKER, operator 2026-12-25)**: download a 3D generator model + verify weights + run the first probe (Lux3D Vulkan runtime on disk; TripoSR probe never run); no game-dev work starts until this exists. **C5 — EXPANSION (frozen until C0–C2 done)**: LFM2.5-24B-A2B evaluation; CIRA build; tablet companion; multi-window; in-app HF certify window; second-opinion; Instagram; game-dev crew.

## 6. Pushback (the operator asked to be challenged)

1. **"Finish everything before expanding" is right, but the list needs a hard edge.** Register C is ~30 design-only/backlog items plus 12 owner decisions (RAM, storage cleanup, Worker Mesh identity, WSP, MEGAsync, NuGet). Some cannot close without him; I will not block the daily-use closures on them. My proposal: freeze ALL new capability expansion (3D, big Liquid, CIRA, tablet, multi-window, new plugins) until C0–C2 are closed; owner decisions stay listed and untouched.
2. **"Biggest uncensored Liquid" vs dependable on this laptop.** The largest LFM2.5 is LFM2.5-24B-A2B (24B total, 2B active, 131K ctx, always reasons). On 6 GB VRAM / 16 GB RAM it needs an aggressive quant + MoE offload; the precedent is bad: Gemma-4-12B QAT uncensored measured 3.09 tok/s @ ngl 24 and was rejected. The measured dependable Liquid is LFM2.5-8B-A1B (36–72 tok/s, 2/4 product battery). Advice: search for uncensored community variants of both, but only evaluate 24B-A2B AFTER the closure list; never promote without the battery + speed measurement.
3. **3D asset generator — operator overruled my pushback (2026-12-25): it IS a release blocker.** "I'm not building a video game until I've got one of those downloaded." Promoted out of the frozen list: a working 3D generator (Lux3D Vulkan runtime on disk E:\\CipherTools\\lux3d + first TripoSR probe + a downloaded, verified generator model) is release-gating beside C1/C2.
4. **Daily dependence gap I am flagging**: scheduled tasks (cron) do not exist in Cipher at all — for "depend on it every day" that is as important as the learning loop; both are in C3, and I would pull them before any expansion.
5. **No new design-only items** until Register B/C shrinks; new ideas go to PARKING_LOT as one line.


## 7. Decisions after the 2026-12-25 follow-ups

- **3D asset generator = release blocker** (operator): promoted from C5 to **C4.5**; needs a downloaded generator model + Lux3D/TripoSR probe.
- **Liquid lineup**: LFM2.5-8B-A1B is the accepted dependable Liquid seat (36–72 tok/s, 2/4 battery measured earlier); LFM2.5-24B-A2B postponed per my recommendation (24B total / 2B active, 131K ctx — needs tiny quant + MoE offload on 6 GB VRAM / 16 GB RAM; Gemma-4-12B QAT precedent 3.09 tok/s rejected). Various quants/fine-tunes acceptable; operator trusts our line-up recommendations.
- **Word colour (smoke-grey ink)**: --ink #c8d0d8 → **#98a2ac** (CSS --ink, tui/theme.mjs PALETTE.ink, terminal-panel.js TERMINAL_THEME.ink); .md-strong #e8eef4→#b6c0ca; think summary #efe9ff→#cbc4e3; think-title #f4efff→#d5cfea. Pure black/charcoal on plate #13171b is unreadable (~1.7:1); chosen ink measures ~6.9:1. Screenshot evidence/face-20261225/theme-softink.png (viewed).
- **Captures directory (C0 item 1) DONE in tree**: vision (screen), audio (ears-*), adb (adb-*), kws-probe now write to CipherHome\\captures; home.mjs HOME_DIRS gains 'captures'; containment-policy test repointed; 92/92 tests pass (containment-policy, voice-kws-runtime, audio-utterance, terminal-panel, terminal-client, ws4-palette-tab, ws4-identity-label, desktop-swap-cloud-display). Not yet committed.
- **Typography idea (operator)**: use different font/style per kind of text instead of only colour — see DESIGN_REFERENCE doc §10.
- Advisor consulted on demand (operator enabled callable advisor): confirmed the half-applied edit (fixed), the 3D blocker correction, ink verification, and font-family check.


## 8. Chat speaker colours + box rails (operator, 2026-12-25; in tree, uncommitted)

- **Scheme implemented per the operator's last statement** (he first said the opposite, then corrected himself; his final words: "the model's name is blue then its words need to be green, then my name is green and my words need to be pink"):
  - operator block (.tl.op): name **green** (--ok #3fb950), words **pink** (#ff4fb8);
  - model block (.tl.model): name **blue** (--cyan #39c5e6), words **green** (--ok #3fb950);
  - non-conversation words (chrome, sidebar lists, status) stay smoke-grey ink #98a2ac;
  - `--pink:#ff4fb8` token added to the restored :root (it was absent);
  - Parrot-style box rails: each .tl block gets a continuous left rail (1px, operator = pink, model = cyan) from the who line to the end of the block so longer messages keep their lines.
- Verified: capture-theme.mjs theme-speakers → opWhoColor rgb(63,185,80), opSayColor rgb(255,79,184), modelWhoColor rgb(57,197,230), modelSayColor rgb(63,185,80), ink rgb(152,162,172), thinkBorder rgb(106,79,208), thinkText rgb(125,240,184); zero console errors; screenshot evidence/face-20261225/theme-speakers.png viewed. Tests: 53/53 across the 6 stylesheet-reading suites + ws4 (and 92/92 earlier for ink/captures).
- Advisor: called on demand twice (operator enabled the callable advisor); its reply on the colour question was a compliance review (implement his last statement, show the result) — no palette alternative proposed.
- **Delegation mode requirement (operator, 2026-12-25)**: "my delegation mode inside cipher platform needs to work just like the advisor mode inside minimax code" → on-demand advisor/delegation: the model can consult the advisor whenever it needs to (like the advisor tool in MiniMax Code), not only at fixed review points. Recorded for C4 (advisor/delegation).


## 9. Re-order (operator, 2026-12-25 17:05) + Projects page

- Operator: "close some gaps — all the gaps that have to do with the design, the layout and the UI and the UX ... get all this done". **Design/UI/UX gaps (C2) move ahead of C1 hardening**; C1 stays queued right behind.
- **New C2 requirement: Settings → Projects** (terminal/Linux tree of every project in Cipher; spec in DESIGN_REFERENCE doc §11; data source /api/projects verified live: commissioned, 30 projects).
- **Box-line language** rolled out across cards/settings/conversation in the restored palette (DESIGN_REFERENCE §12).
- Advisor on-demand calls made (2) for the Parrot box-line + design-gap steps; replies were compliance checklists (implement his last statement, verify, don't invent data) — no alternative proposed.
- In tree, uncommitted: ink #98a2ac, captures dir, speaker colours + rails. Full gate still owed.


## [2026-12-25 19:12] Operator decision — WORK tab WITHDRAWN

No WORK tab. Top-level nav stays 01 LOCAL | 02 CLOUD (+ SETTINGS); mode is the composer toggle TALK | PLAN | BUILD only (opencode-style), never a tab. Right rail keeps STATUS | TERMINAL. Remove the WORK tab from Register B item 6 / C2 remaining.
