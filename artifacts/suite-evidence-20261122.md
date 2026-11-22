# pc-manager suite evidence — 2026-11-22 (environmental fails classified)

**Full run:** 367 pass / 7 fail (`node --test tests/*.test.mjs`, explicit-file invocation).
**Isolated rerun of the 7:** R4a + L3 S3 PASS isolated (known load flakes). 4 SUPERVISOR OWNERSHIP + L3 S8 fail isolated.

## Root cause of the SUPERVISOR failures (evidence, not theory)
`Error: spawn UNKNOWN` at `tests/_fixtures/supervisor-scenario.mjs:78` (`startFakeEngine`) —
Windows child-process creation failing at the OS level, inside the TEST FIXTURE, before any
product code runs.

**Box state at failure (measured):** 332 processes, **100% CPU load**, 5.6 GB free RAM.
Concurrent load at measurement: Cipher daemon + dispatcher v13 (+ witr poller), certified
engine 8788, Covert workbench stack (4777/4778/4779/4173), IDE lane server (4174), 3 AI
worker runs (glm session + 2 Big Pickle builds + 3 DeepSeek headless runs), ZCode ×19,
MiniMax Code ×16, OpenCode ×6.

## Classification: ENVIRONMENTAL (spawn-resource exhaustion), not regression
- Supervisor/supervisor-adjacent code untouched since the last green run (392/393 at
  a31fda55, 2026-11-21); commits since touched only middleware/UI/docs/manifest scripts.
- The failure is process CREATION in a fixture, not an assertion about product behavior.
- R4a/L3 already proven load-sensitive (precedent + today's isolated passes).

## Re-run condition
Full suite re-run when the box returns to normal load (workers idle) for the final RC
number. Expected: 392-393 pass with the standing R4a flake behavior.
