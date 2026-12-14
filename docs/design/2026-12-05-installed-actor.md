# The installed daemon's actor - designed 2026-12-05

Status: DESIGNED, not implemented. Nothing was changed in the ledger, in the code or in the running
daemon. This document exists so the operator can correct a line before anything is built.

## 1. What was measured

- `actorWorker()` (`src/workstation/v0/assignment.mjs:69`) returns `'cipher'` for a production
  daemon ALWAYS. The declared development actor `CIPHER_ACTOR_WORKER` is read only when
  `CIPHER_PRODUCTION` is not `'1'`, so on the installed product no configuration can change the
  actor.
- The live Mesh ledger holds `pc-manager` ACTIVE under `minimax`, and `cipher` owns
  `black-vector` only. A production daemon's approved write into `E:\pc-manager` is therefore
  refused `PROJECT_NOT_ASSIGNED`, and the Mesh forbids two ACTIVE owners (`ASSIGNMENT_CONFLICT`).
- `checkCapability` calls `actorWorker()` for every gated capability, including the terminal argv
  scan, so the actor is PROCESS-WIDE: the resident's own tool calls, the harness bus and the
  workstation gate all read the same identity.
- `GET /api/status` already answers `actor: { identity: actorWorker(), production: isProduction() }`,
  so the actor is observable today and would stay observable.
- `scripts/cipher-service.cmd` sets `CIPHER_PRODUCTION=1` and deliberately sets no actor.
- The current Mesh mission for `pc-manager` (operator directive 2026-12-03) does NOT authorise a
  production restart of the 8741 daemon.
- The ledger's `workers` object names TEN workers: `minimax`, `glm-zcode`, `cipher`, `luna`,
  `deepseek`, `chatgpt`, `saul-codex`, `pulse-alpha`, `gemini-antigravity`, `dsh`. (A first read of
  the block stopped at four; the record was corrected against the whole object.)

## 2. The options

| option | what it changes | what it costs |
|---|---|---|
| **A** - the production daemon may DECLARE its actor, and runs as `minimax` | one function, one launcher line, a restart of 8741 | the daemon's Assignment-gate reach widens from `black-vector` to the seven projects `minimax` owns; the harness's own computer stays pinned to one root |
| **B** - reassign `pc-manager` to `cipher` in the ledger | a ledger change | this worker loses the assignment its work runs under. Rejected. |
| **C** - leave it | nothing | the installed product's write path into the operator's project stays refused, so "my local models and my three cloud endpoints work the same project through that one harness" is unmet ON THE INSTALLED PRODUCT |
| **D** - an "acting worker" field on an assignment | a Mesh schema change and a gate change | the most precise answer - the daemon is not the owner, it acts under a recorded grant - but it changes the Mesh's semantics, which the operator owns |

## 3. The decision

**D18 - Option A, with a guard, and only on the operator's word.**

The guard exists because this is exactly the failure class that was already measured and fixed: on
2026-12-03 an undeclared daemon fell back to `'glm-zcode'` and inherited another worker's project
ownership, so the fallback became an identity no assignment names. A production actor is therefore
declarable ONLY when all three hold:

1. `CIPHER_ACTOR_WORKER` is set and non-blank;
2. the named worker exists in the live ledger's `workers` object;
3. the daemon is production.

Anything else stays `'cipher'`, and the declared actor is reported on `GET /api/status`, which
already answers `actor.identity`.

Why A and not D: D is more precise, and it is the operator's Mesh to change. A changes one function
and one launcher line, its cost is bounded for the harness by D14 (one configured root), and the
widening is visible on the status route rather than hidden in a gate.

## 4. What it costs, stated plainly

- At the Assignment gate the daemon would be able to act in every project `minimax` owns. The
  harness's own computer is still ONE root (`CIPHER_HARNESS_PROJECT`), every write still needs an
  operator approval, and the Authority gate is unchanged.
- The resident's own tool calls are evaluated under the same actor, so the resident widens too.
  That is the honest cost of a process-wide identity, and it is why this is the operator's call.
- It requires restarting the 8741 daemon, which the current mission does not authorise.

## 5. What is not true

- Nothing here is implemented: no ledger change, no code change, no restart, no test.
- I did not measure whether a daemon running as `minimax` would pass every OTHER gate on the
  installed product. The Assignment gate is one of several.
- The `workers` object was read for its names only; no worker record was validated field by field.
