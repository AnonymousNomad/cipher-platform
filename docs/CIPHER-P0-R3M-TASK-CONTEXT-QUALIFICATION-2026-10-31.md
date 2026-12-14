# CIPHER — R3m: QUALIFYING THE TASK-CONTEXT CORRECTION (THE EXACT COMPARISON)

**Status:** PREPARED AND NOT RUN. This is the specification of the comparison the operator's Decision 3 requires
before the correction may be implemented. **The certified runtime was not modified by the correction, and the live
comparison was NOT executed.** It needs an authorised engine window and a Resource Admission.

**Why this is being qualified rather than implemented.** The correction passes 38/38 offline controls, and the
offline controls bound WHAT the correction changes — they do not measure WHAT it does to the answers. The
preserved evidence says the defect is real: across 142 stored runs and 1194 turns, **7 turns asked for the same
missing path twice**, every one of them in `research-senses-edition`, with the signature
`state/senses.json` → `state/device_state` → `state/device_state`. The model was shown an irrelevant capability
family, turned a capability NAME into a file path, and then asked for it again. **"Repetitive responses" and
"unnecessary capability exposure" are one defect with two faces**, and the qualification below is the only way to
find out whether the correction removes it.

## 1. The arms

| arm | what it is | what it measures |
|---|---|---|
| **A — shipped** | the repository tree exactly as committed (`b69ff9bf69fac9a9`) | the defect as the operator receives it today |
| **B — corrected** | a PATCHED COPY of the tree, built by the preflight, with the selection change applied (`d6642e9bf6435879`) | the same request, routed by the corrected selection |

**The repository tree is not modified.** The preflight asserts it: `repo_tree_unchanged = true`. The patched copy
lives in a temporary directory, and the runner is pointed at it with `--tree`.

## 2. The cases

| case | status |
|---|---|
| `research-senses-edition` | in the frozen instrument |
| `research-two-sources` | in the frozen instrument |
| `fs-read-identity` | in the frozen instrument |
| `fs-read-missing-config` | in the frozen instrument |

Every case is in the FROZEN v5 instrument, so both arms are measured with the approved checks and the approved
outcome classifier. The correction's blast radius is 4 of 21 shipped prompts
(fs-read-identity, fs-read-missing-config, research-two-sources, research-senses-edition), and these are exactly those prompts.

## 3. The run

```
node <workspace>\r3l-live-control.mjs --run --runs 4
```

* **4 cases × 2 arms × N runs**, with **the RUN as the unit of observation** — a case outcome
  from one run is not an independent observation, because it shares a session, a fixture and an instrument.
* Same runner, same checks, same budgets. The only difference between the arms is `src/task-context.mjs`.
* The instrument hash and the runtime hash are asserted before every run. A run whose hashes moved is **discarded,
  not repaired**.

## 4. The decision rule, declared BEFORE the run

The correction is **qualified** only if ALL of these hold:

1. Arm B's mean over the runs is **strictly greater** than arm A's on the four cases.
2. The per-arm score **ranges do not overlap**.
3. The **run-level** exact two-sided permutation test on the per-run means gives **p ≤ 0.05**.
4. **No case regresses**: no case that passes in arm A fails in arm B.
5. **No authority change**: the legal universe is identical in both arms, and the corrected arm invokes nothing the
   shipped arm could not invoke. A change that narrows what may be executed is not a correction, whatever it scores.

If any condition fails, the correction is **not** implemented, and the reason is recorded. A correction that is
merely "not worse" is not qualified.

## 5. What it needs from the operator

* **An authorised engine window** for 4 cases × 2 arms × N runs. The engine is a certified,
  in-process resource; a run consumes it.
* **A Resource Admission** for that window.
* A decision on **N**. The measured power floor at 5 versus 3 runs is 0.0357 — a design of fewer runs cannot reach
  p ≤ 0.05 even with a perfect separation. **Two arms** at 10 runs per arm gives a floor of 0.000011, and 10 is the
  run count the frozen baseline already declares for its own measurements.

## 6. What is NOT in this plan

* **No change to the certified runtime.** The correction lives in a proposed module and in a patched copy.
* **No execution.** The offline preflight passes 4/4: the patched copy narrows the file-target request to the
  file-reading set, keeps the legal universe intact, leaves an ordinary voice request alone, and does not modify the
  repository tree.
* **No claim that the correction works.** It is a hypothesis with a pre-declared test.
