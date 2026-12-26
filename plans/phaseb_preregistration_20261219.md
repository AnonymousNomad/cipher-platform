# PHASE B PRE-REGISTRATION — Cipher Platform Computer Use live proof

**Date:** 2026-12-19 · **Driver model:** qwen/qwen4-35b-a3b (cloud, nvidia slot) · **Status:** WRITTEN — STOPPING FOR OWNER APPROVAL (directive section 3)
**Directive:** external collaborator's Phase B operator directive, 2026-12-19 · **Executor:** MCode agent (mavis), operations seat · **Owner:** nomad — architect, visual acceptance judge, hand on STOP

## 0. Decision on record (ordering)

Phase B runs FIRST, per the collaborator's recommendation. A.5 (per-call deadline + computer_timeout result + 5-consecutive-failure stop-and-report) is HELD: implemented test-first (red) only if the stop rule fires or the owner calls it. The call bounds in section 6 are declared PASS/FAIL CRITERIA for this run, NOT product enforcement — no product code changes mid-run.

## 1. Objective

Cloud Qwen4 drives the closed loop observe -> act -> verify on the real desktop through the Cipher harness (product bus, Authority gate, receipts). The owner judges frames by eye. Phase A is accepted green (16/16 contracts + 45/45 related suites, measured 2026-12-19). Phase B only; Phase C (teardown + commit-slicing proposal) only after owner acceptance. The Qwen4 local lane stays queued.

## 2. Non-negotiables (inherited from the directive)

- Operator visibility FROZEN: neon-pink four-edge pulse + "Cipher is using your computer" banner; neon-purple cursor RGB(197,122,255); persistent in-use session. No changes to appearance, timing, or colour logic during Phase B.
- The image is truth: automated pixel scans are supplementary only and labelled as such; the owner's eye on frames is the acceptance judge.
- No commits, no pushes, no promotions. No deferred features (deadline enforcement, failure cap, normalized coordinates, zoom, batch-of-40, typed predicates) unless the owner calls A.5.
- Never touch E:\CipherHome state beyond the product's own runtime writes; never print the operator token; never touch the weights-programme folder; never modify C: or L:.
- One action per step; no batch tool; no silent retry; keep every receipt; save each frame unedited.

## 3. Driver identity and receipts

Model qwen/qwen4-35b-a3b via the nvidia cloud slot (discovery recorded). Receipts carry tier=cloud, executed_by=cloud, capability_class, policy_reason; the run log records model identity per call. Approvals: the agent decides as operator per the standing lane practice; every approval record, decision, and receipt is kept. The owner's hand is on STOP at all times.

## 4. The sequence (exact; owner may drop step 9)

| # | Action | Target | Grounding source | Expected screen state | Frame |
|---|--------|--------|------------------|----------------------|-------|
| 0 | Pre-flight | — | lease/health/VRAM/listing+hash recorded | desktop idle; daemon healthy; session INACTIVE | step00_preflight.png |
| 1 | computer_app_list | — | model tool call (read) | app list returned; Edge presence known | step01_app_list.png |
| 2 | computer_app_launch | C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe | receipt pid recorded | Edge window appears | step02_launch.png |
| 3 | computer_app_activate | pid from step 2 | receipt (4 s internal wait) | ok=true with hwnd; Edge focused | step03_activate.png |
| 4 | computer_app_state | pid from step 2 | THIS READ IS THE GROUNDING SOURCE for step 5 | window bounds + interactive controls incl. an address-bar control (Edge names it "Address and search bar"; model selects the control named address or search) | step04_app_state.png |
| 5 | computer_click | CENTRE of the address-bar rect (cx = x + width/2, cy = y + height/2 from the step 4 rect) | UIA rect, values logged | address bar focused | step05_click_address.png |
| 6 | computer_type | text "google" | keyboard into focused control | text visible in address bar | step06_type.png |
| 7 | computer_key | enter | keyboard | navigation begins | step07_enter.png |
| 8 | computer_verify_state | predicate: window title contains "Google" (timeoutMs 15000) | predicate read | found=true; Google homepage loaded | step08_verify_google.png |
| 9 (OPTIONAL — owner may drop) | computer_app_state (re-read) + computer_click | centre of the first search-result rect | UIA rect from the re-read | a result page loads | step09_result.png |
| 10 | computer_verify_state (predicate per step 9) + final frame | predicate read | — | final state verified; run ends; session released | step10_final.png |

Step 0 detail (run time, before any CU call): Worker Mesh MODEL lease acquired; daemon up; /api/health OK; VRAM baseline (nvidia-smi); engine state recorded — if cold, load may take up to 12 minutes (infrastructure wait: recorded, NOT a CU step, does NOT count against call bounds); cloud tool listing re-recorded live + digests; frame capture running (1 fps continuous + named snapshots at step boundaries); in-use session file recorded (must start inactive).

## 5. Per-step pass/fail (checked at EVERY step, EVERY frame — the persistence claim)

- Indicator visible: pulse + banner in the frame; session active:true; cursor state file fresh after pointer actions (steps 5, 9).
- Expected screen state achieved (steps 8/10: verify_state predicate true).
- Receipt present for every class-1 action (launch/activate/click/type/key), with executed args.
- No call overrun (section 6); no crash; no unexpected visible window.
- Grounding: every click traceable to an app_state/verify_state rect, or explicitly logged as a model ESTIMATE. A click with no source is REJECTED as a finding.

## 6. Declared call bounds (criteria for this run — not product enforcement)

- observe/act calls: <= 30 s each. app_launch: <= 60 s. Any overrun = FINDING + STOP (hard rule).
- Measurement: wall-clock per call from the mission/tool record. If the seam does not expose per-call timestamps, step-level wall time from the run log is the bound check and the instrumentation gap is recorded as a finding (not a CU defect).

## 7. Failure definition and STOP rule

Findings: missing indicator; click untraceable to rect/estimate; call overrun; verify_state false; crash; unexpected visible state; missing receipt.
STOP: TWO CONSECUTIVE step failures OR ANY overrun -> stop the run immediately, record the stop point + pending steps, NO retry until the owner decides on A.5. A single failure is recorded and the run may continue to the next DISTINCT step.
A.5 (if called): per-call deadline + computer_timeout result class + 5-consecutive-failure stop-and-report, implemented TEST-FIRST (red) before any retry.

## 8. Pre-flight checks — static baseline MEASURED 2026-12-19 (scripts/phaseb-preflight-check.mjs)

- computer_app_state advertised in the builtin plugin manifest: TRUE (manifest sha256 24ba1bf4c4093c06bbe01855bd58701472d7e307beb75b36d739ce5c1a4fcb29).
- computer_app_state in the cloud tool listing: TRUE — 14 tools total; class observe; execution local; binding capability/computer_app_state; properties pid, title.
- computer_app_activate properties: pid, hwnd, title. computer_key description carries the normalization note.
- Tool schema digest: sha256 18efa602230cabdf26801ec449925e14310655b7f7f50cd12c5ca7cad3c301ed.
- Workstation registry: computer_app_state present, class 0. Routing (task-context): present.
- Live at run time: the tool listing the cloud model actually sees (SERVICE_TOOLS + COMPUTER_TOOLS) is re-recorded + hashed before step 1; Worker Mesh MODEL lease acquired BEFORE daemon/engine; /api/health OK; VRAM baseline recorded.

## 9. Teardown plan (Phase C, after owner acceptance)

- Session released (endComputerUse); indicator cleared; overlay/cursor hosts exit on quiet.
- Daemon stopped (node src/main.mjs --stop); /api/health DOWN verified; covert-engine 0 processes; VRAM baseline recorded.
- MODEL lease released; no live session across turns.
- Journal checkpoint + DECISION_LOG entry (D160) + evidence index; commit-slicing proposal to the owner (no commits without his go).

## 10. Run mechanics

- Caller runs in the background with a >= 900 s timeout (client-side 280 s aborts killed earlier runs).
- Mission objective (fixed text, given to the model at run time): "Open Microsoft Edge. Activate its window. Read the window state. Click the centre of the address bar rectangle. Type google. Press enter. Verify the Google page loaded. One tool per step; never batch; ground every click in a rectangle you read from computer_app_state; if a step fails, report it — do not retry silently."
- Frames: evidence/cu-phaseb/20261219/<step>_<n>.png, unedited, sha256 per frame; continuous 1 fps capture supplementary.
- Owner present for live visual acceptance; operator hand on STOP.

## 11. Acceptance

The owner judges the frames by eye — indicator persistence across the whole sequence is the headline claim. Automated scans are supplementary and labelled. Owner acceptance is recorded separately from test results; Phase C only after it.
