# Phase 3 — close-out

**Date:** 2026-12-08 · **Exit gate: MET** · **One named work item carried, with its owner**

## The three conditions

| condition | state | evidence |
|---|---|---|
| an unknown model is never served silently | **MET** | the engine refuses to START a model the roster does not name (`phase-03-unknown-model-gate.md`); the serving point and every turn carry the evidence verdict (`phase-03-serving-evidence.md`); the role surface empties on a refusal (`phase-03-surface-wiring.md`) |
| a tampered dossier is refused | **MET** | proven against the real substrate, with no fallback past the refusal (`phase-03-read-path.md`) |
| the adapter's behaviour demonstrably changes when the dossier changes | **MET** | a hypothesis becomes a measured role between two stores (`phase-03-role-change.md`) |

Supporting work, all verified: the identity model (`phase-03-identity.md`), the onboarding gate and probe
ladder (`phase-03-onboarding-gate.md`), and the operator's permission route
(`phase-03-permission-route.md`).

**Tests across the phase:** dossier substrate 49, read path 5, qualification 2, onboarding 16, cloud roles
3, serving evidence 7, permission route 5, unknown-model gate 4, harness contract 174 — all passing.

## The carried work item, and why it is carried

**The CPU pins are not removed.** They live in `E:\covert-engine`:
`covert-harness.rs:67` and `:310` (the probe producer) and `covert-daemon/src/state.rs:204` (the
always-on server). `state.rs` is **another lane's uncommitted work** in that tree, and the engine
assignment requires the operator's word for any commit. Editing a file another lane is mid-change on,
into a tree I cannot commit, would entangle two lanes' work and leave it unlanded either way.

- **Owner:** the operator, for the commit; the agent may make the edit.
- **Smallest change that clears it:** delete the hard-coded `DeviceKind::Cpu` in the producer, then in
  the daemon, and re-probe on the GPU.
- **Why it matters:** until it is done, no probe can measure GPU behaviour, so no role score says
  anything about the placement a model will actually run in.

**Also carried, same owner and reason:** the producer does not yet emit `runtime_kind` / `backend` /
`placement` in its report — the dossier now reads those fields, so the moment the report states them
the environment key describes the run.

## What this close-out does not claim

- **Nothing on this machine is measured.** No dossier store exists here, so every turn's verdict is
  `NOT_MEASURED` — visible, and correct.
- **No probe exists.** A permission can be granted and the ladder decides, but nothing runs a battery.
- **The gate labels rather than blocks** an unmeasured model. Blocking is an operator policy question.
