# Release-readiness audit - post-restart (2026-12-20, evening)

Purpose: the owner restarted the laptop, reported three defects, and directed: reassess everything,
verify what works and what does not, then work ONE thing at a time - verify, finish, ship. This is that
audit. Everything below was measured live on the running machine this evening.

## Live state at audit time (verified)
- Daemon UP: /health 200 on 127.0.0.1:8741 (node pid 14104). Engine UP: :8788 (covert-engine pid 7708).
- Repo E:\pc-manager: HEAD f4a420f, 114 dirty paths (Phase C slicing still pending owner go).
- E: 32.16 GB free (room-making program: 3.63 -> 32+ GB; worktrees 26 removed / 13 kept-dirty with
  evidence / 0 failed; node_modules 15 of 25 stale worktrees purged; training corpus deleted per D178).
- E:\models = exactly the four keepers: gemma4-e4b (resident), lfm3-omni-2b (sensory, certified),
  qwen4-35b-a3b (official, hash-verified D161), swift-qwen4-35b-a3b (game-dev brain).

## Model lane (the "strongest models" section the owner wants DONE)
- **Swift Qwen4-35B-A3B GSQ-RCO IQ2_S: ARTIFACT VERIFIED** - 13,386,391,776 bytes exact + SHA-256
  9c7e754f32a9b53441cf6daf02163a66f30d04cbab5c5c9ffee4b224e3308ef1 MATCHES the publisher LFS oid
  (repo SHA256SUMS agrees). The original hash task was lost twice to runtime/laptop restarts; the hash
  was recomputed in the foreground and recorded. Evidence: evidence/swift-iq2s-sha256-20261220.txt,
  evidence/swift-iq2s-download.log. Tracker gate step 1 PASSED.
- Next lane step: R11 load test on the ISOLATED b12969 instance (no owner decision needed; the
  production cutover stays his A/B call).
- Voice stack: sherpa-onnx KWS wake word complete on disk (E:\CipherModels\sherpa, keywords-cipher.txt);
  whisper ASR + Piper TTS NOT on disk - acquisition is a lineup item (small).
- Uncensored research/generalism slot: recommendation comes from
  research/QWEN4_UNCENSORED_VARIANT_SURVEY_20261220.md - to be brought to the owner after the composer
  and cloud fixes ship.

## Defect 1 - "Cipher is already running" when nothing runs  [FIXED + PROVEN this turn]
- Root cause (desktop-app/Program.cs): the single-instance check treated mutex EXISTENCE as "running".
  createdNew is false whenever the named mutex exists - including when its owner is gone (abandoned
  after an unclean exit or leaked during WebView2 teardown). A fresh launch then refused while no
  Cipher window existed. MainForm had no takedown guarantee either.
- Fix shipped: OWNERSHIP rule (an existing-but-unowned mutex is taken over; only a LIVE owner refuses)
  + FormClosed -> Application.Exit() + Environment.Exit(0) guarantee (MainForm.cs). The daemon and the
  engine stay running by the platform's resident design - closing the window only ends the shell.
- Proof (live, this machine): PRE-FIX BASELINE - on the OLD binary a clean open -> close -> reopen
  cycle already ran clean 3x (launch alive, close -> exited, relaunch alive, close -> exited, final
  launch alive), which is what ISOLATED the cause to the stale-mutex state rather than the everyday
  path. FIX PROOF - binary rebuilt (16:44:04); a foreign NON-OWNING handle was held on the named mutex
  and the new binary STILL bootstrapped (12 msedgewebview2 children) - the old binary refused exactly
  there; post-fix close -> exit verified; one instance left running for the owner (pid 19232); daemon
  + engine untouched. (CORRECTION same evening, R9: the three-cycle test is PRE-rebuild evidence and
  is attributed as the baseline, not as the fix's proof; the stale-mutex simulation is the fix's proof.)
- Build note (ENVIRONMENT GOTCHA): the C: NuGet cache is effectively unusable from this agent context
  (writes succeed then vanish - virtualized/sandboxed view; CodexSandboxUsers ACL observed). Build the
  desktop app with NUGET_PACKAGES=E:\nuget-packages (per-invocation; no machine change). Recorded in
  AGENT_NOTES.

## Defect 2 - model selection UX (owner design direction, TO BUILD next)
- Owner direction (verbatim intent): kill the right-rail MODEL LINEUP card and the "vibe coder"
  vocabulary; a model select button IN the composer, labeled LOCAL MODELS then CLOUD MODELS, like any
  normal coding app; cloud entries = the models available on his NVIDIA endpoint.
- Verified in code: composer exists (index.html:95 chat-form/chat-input); the right-rail card is
  cc-lineup painted by lineup.js from /api/models; swap exists server-side (/api/models/swap,
  operator-gated); the "Cipher Forge" label is models/roster.mjs:151 (label only - ids stay stable,
  serving identity untouched).
- Plan (next single item): composer select control -> LOCAL group from /api/models tiers (ready-only
  selectable, same contract lineup.js used) -> CLOUD group from the cloud discovery catalogue -> swaps
  via /api/models/swap -> remove cc-lineup card -> roster label rename. One face change, verified
  against the face contracts, shipped as one unit.

## Defect 3 - the Cloud tab does nothing  [REPRODUCED with evidence; fix queued]
- Live probe: GET /api/cloud/state (operator token) TIMED OUT at 5s while /health returned 200 in the
  same minute - the route hangs; the tab cannot render because its one reading never answers.
- The backend pieces exist: providers.mjs declares the exact three slots the owner owns (MiniMax,
  NVIDIA NIM integrate.api.nvidia.com, AMD Token Lab) with CIPHER_CLOUD_* key env names, discovery
  /models + chat /chat/completions paths, enable + spend-ceiling gates.
- Key storage is currently BY LAW env-var-only (providers.mjs header: "Cipher never stores a key of its
  own"). The owner asked for keys saved inside the app. That is a LAW CHANGE: the design to bring him
  is a DPAPI-encrypted vault under CipherHome (machine-bound, never logged, presence-only in the UI).
  His word picks it; the security contracts get updated with it.
- Fix sequence: (1) diagnose + fix the hang; (2) tab renders real state; (3) NVIDIA flow end to end:
  enable -> ceiling -> discover -> model list (feeds the composer cloud group) -> one test call with
  metering evidence.

## Ordered roadmap (one thing at a time; verify -> finish -> ship each)
1. [DONE this turn] Lifecycle fix shipped + proven; Swift artifact verified; room-making landed.
2. Composer model select (local + cloud groups; remove right-rail lineup; retire Forge label).
3. Cloud tab: fix the /api/cloud/state hang, then the NVIDIA end-to-end flow + key-vault decision.
4. Swift R11 load test on isolated b12969 (quality + throughput evidence).
5. Voice stack: whisper + Piper acquisition; wake word already on disk.
6. Uncensored research/generalism slot recommendation (survey-grounded) - owner picks.
7. Owner-held: deepseek-coder-v2-lite + north-mini-code redownloads (role-named), engine cutover A/B,
   RAM purchase, Phase C commit slicing, family-(a) remainder (3 decide + 4 leave + batch-end delta).
