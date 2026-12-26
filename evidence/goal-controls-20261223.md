GOAL CONTROLS (PAUSE / STOP) - 2026-12-23

1. WHAT CHANGED (file:line)
- src/goals.mjs:197 pauseGoal(id,{reason}) - only a running goal can be paused (else code GOAL_NOT_RUNNING); writes status 'paused', truthful stopped_reason, bumps stops, paused_at.
- src/goals.mjs:211/222 carryOperatorAction + saveProgress - the loop now carries a stop/pause that lands while an attempt is in flight forward instead of overwriting it with its stale copy (also fixes that race for STOP); used at each continuing attempt save.
- src/goals.mjs:766 - attempt-boundary check ends 'paused' with the operator reason (stopped still ends 'stopped'); :1097-1105 - a paused goal gets no finished_at and keeps its plan executable (markPlanBlocked skipped) so the existing /run route resumes it; budget and approval guard untouched.
- src/server.mjs:814 - POST /api/goals/<id>/pause, operator-gated via opBody, 200 {goal, pause_boundary:'next attempt'}, 404 GOAL_NOT_FOUND / 409 GOAL_NOT_RUNNING. Resume uses the existing /run route, unchanged.
- src/ui/desktop/command-centre.js:160,170,189,703-704 - the OBJECTIVE card keeps the goal it shows; PAUSE posts /api/goals/<id>/pause when running; the button becomes RESUME and posts /run when paused; STOP posts /api/goals/<id>/stop only while running; both disabled otherwise; the note states a pause takes effect at the next attempt boundary and an in-flight model call finishes first; refusals are painted.
- src/ui/desktop/index.html:76 - both buttons ship disabled until a goal is read.

2. VALIDATION (node v26.4.0, run from E:\pc-manager with --import ./tests/isolation.mjs)
- Fail-before (new tests written first): node --test --test-reporter=tap --import ./tests/isolation.mjs tests/goal-pause-resume.test.mjs tests/goal-controls-route.test.mjs tests/desktop-goal-controls.test.mjs -> 11 tests, 0 pass, 11 fail (evidence/goal-controls-fail-before-20261223.log).
- After implementation, same command -> 11 tests, 11 pass, 0 fail, 0 skipped (evidence/goal-controls-pass-20261223.log). Covers: pause during in-flight chat -> paused, one call only, resume -> done; stop -> stopped and not pausable; route gate 401/403/403 and 409 on open goal; operator pause over HTTP on a running goal -> paused; face button states and posted routes for running/paused/stopped/done/exhausted/blocked/blocked_plan/open/none.
- Regression (goals + plan): node --test --import ./tests/isolation.mjs tests/goals.test.mjs tests/goals-verifier.test.mjs tests/l3-goal-recovery.test.mjs tests/plan-execution.test.mjs tests/plan-approval-gate.test.mjs tests/plan-route-boundary.test.mjs tests/plan-route-permission.test.mjs tests/plan-windows-tool-intent.test.mjs tests/plan-draft.test.mjs tests/plan-store.test.mjs tests/plan-live-preflight.test.mjs tests/plan-work-contract.test.mjs -> 73 tests, 73 pass, 0 fail, 0 skipped (evidence/goal-controls-regression-goals-20261223.log).
- Regression (desktop face contracts, 18 files incl. run-engine-state-law, desktop-*, panel-source-honesty, surface-route-honesty, turn-cancel-desktop, covert-work-ui, secret-handling-contract) -> 66 tests, 66 pass, 0 fail, 0 skipped (evidence/goal-controls-regression-desktop-20261223.log).
- Full suite deliberately not run. No git operations. Daemon untouched.

3. NOT VERIFIED LIVE
No paused goal on the running daemon (parent's live check). Tested instead with an injected-chat runGoal, an in-process HTTP server (createServer on port 0) and the shipped command-centre.js under a stub DOM.

4. FINDINGS NOT FIXED
- Existing POST /api/goals/<id>/stop (server.mjs:804) does not call opBody, unlike /run and /pause; left unchanged.
- A second module copy via http-access.mjs?query turns a CSRF refusal into 500 INTERNAL_ERROR; the route test imports the plain copy.

ASSUMPTIONS
- RESUME reuses the existing /run route rather than a new /resume route.
- Resuming re-enters runGoal, so the per-invocation step/time/tool counters restart; persisted budget values are unchanged.
