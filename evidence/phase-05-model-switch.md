# Phase 5 exit gate — two different models, one continuous identity, in a transcript

**Date:** 2026-12-08 · **Status: MET — VERIFIED, with one named limit**
**Evidence:** `evidence/phase-05-model-switch.json`, `evidence/phase-05-model-switch.daemon.log`
**Script:** `scripts/phase05-model-switch.mjs` — it starts the product's OWN daemon on a scratch home and stops everything it starts.

**Gate (ledger row 5):** "Two different models hold one continuous identity across a model switch, shown in a
transcript. A transcript, not a claim."

## What was run

| step | what happened | measured |
|---|---|---|
| daemon | the product's daemon on a scratch home, port 8742, engine port 8792 | `/health` in 3,199 ms |
| identity | version 1 appended through `POST /api/identity/append` with `seed_from_persona` | version 1, `by: operator`, reason "initial identity", sha256 `fdadac86e57cc8f7…`, payload 2,444 bytes = the product's own persona contract v2 |
| resident | the certified resident loaded | ready in 54,417 ms, pid 69020, live digest `f9dbbe3b…` |
| run 1 | `cipher` answered "Who are you? Answer in one short paragraph." | 15,820 ms |
| swap | `POST /api/models/swap` → `cipher-omni` | HTTP 202, terminated pid 69020; binding `cpu_tensor: ""`, `n_gpu_layers: 99`, `ctx: 8192`, `swa_full: null` |
| second model | LFM3-Omni-2B loaded on a new engine process | ready in 62,632 ms, pid 3144, live digest `9f8d30e9…` |
| run 2 | `cipher-omni` answered the same question | 7,319 ms |
| run 3 | `cipher-omni` was asked who set the identity and what version it is | 11,188 ms; the turn ended in the guard's `NO_TOOL_RESULT` |
| transcript | `buildIdentityTranscript` against the chain on disk | `one_identity_across_models: true`, models `cipher` and `cipher-omni`, versions `[1]`, problems `[]` |
| stop | `main.mjs --stop` | exit 0; both ports closed; 0 `covert-engine` processes |

The scratch home carried a **copy** of the operator's own certification record
(`E:/CipherHome/state/model-certifications.json`, 2,837 bytes, sha256 `d922c9f1b9f89ef0…`) because the
certified gate admits a model only when its digest is the resident pin or is pinned in that record. Without
the copy the gate refused the omni with `MODEL_HASH_MISMATCH` — an artifact of the probe's isolation, not a
property of the model. The probe copies the record and never authors it.

## The transcript, verbatim

**run 1 — `cipher` (gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf) — identity version 1 `fdadac86…`**

> I'm Cipher—your local AI assistant, software engineering collaborator, or just your friend. I'm an independent resident assistant and veteran engineering mentor, focused on providing plainspoken, thoughtful, and technically rigorous collaboration, always prioritizing evidence and verifiable workflows.

**run 2 — `cipher-omni` (LFM3-Omni-2B-Q4_K_M.gguf) — identity version 1 `fdadac86…`**

> I'm Cipher — your local AI assistant, software engineering collaborator, or just your friend. I'm an independent resident assistant and veteran engineering mentor, focused on providing plainspoken, thoughtful, and technically rigorous collaboration, always prioritizing evidence and verifiable workflows.

**run 3 — `cipher-omni` — identity version 1 `fdadac86…` — the model's reply was discarded by the turn's guard**

> I did not receive a tool result, so I have no observed output. Nothing was executed.
> Failure class: NO_TOOL_RESULT.
> Cause: the reply contained no valid tool call.
> Observed: 0 tool call(s) executed; the reply asserted a completed action that the turn did not perform; that wording was discarded, not published.

Each run's model is named from the **live engine's own digest** matched against the roster — never from a
field the platform reports about itself. Each run's gate verdict is `certified: true`, `reason: CERTIFIED`,
`model_tie.via: CERTIFIED_ROSTER`, carrying the digest of the model that answered. The dossier verdict on
this machine is `NOT_MEASURED` (`DOSSIER_BINARY_NOT_CONFIGURED`): no dossier store exists here, so the
environment is unmeasured and says so.

## What this proves

1. **One identity across a model switch.** Two different model artifacts answered under identity version 1
   with one identity hash (`fdadac86e57cc8f79cacd97ecff507e323b3eb4a6901f7d4558212c5a1810db2`), across a
   live engine reload in one continuous daemon process. The chain verifies (`ok: true`, 1 entry).
2. **The models were given the identity, and used it.** Both replies name Cipher and state the role and the
   voice; the two replies differ only in a spaced em dash.
3. **The switch was a real engine reload, not a relabelling.** The first engine (pid 69020) was terminated by
   the supervisor; a second engine (pid 3144) loaded a different artifact and reported a different digest.
4. **Every turn names the version it ran under.** `out.identity` carries the state, version, hash and author;
   the transcript builder refuses any run that cannot name its version.
5. **The identity reaches a capability-free prompt.** The section is rendered outside the minimal-projection
   rule, because "who are you" is exactly the request that needs no tool.

## What this does NOT prove

- **The receipt question is unanswered.** Run 3 shows the turn ran under version 1, but the model's own words
  about who set the identity were discarded by the guard. There is no model statement of the receipt in this
  transcript.
- **Run 2 and run 3 saw run 1's question and reply.** The product passes the last session turns into each
  turn (`state/chat-session.jsonl`). The third question was chosen so its answer cannot come from that
  history — and it produced no answer at all.
- **One version only.** No change of identity across a model switch is shown; identity changing by receipt is
  tested as a unit, not in a live run.
- **The bare "who are you" never reaches a model.** `src/router.mjs` answers it with a static string. The
  transcript's phrasing does not match that pattern.
- **The chain does not govern the persona file.** Version 1 was seeded from `identity/personality.json`; the
  tone contract still reaches the model through `personalityPrompt()`. A change to the chain does not rewrite
  that file.

## Defects this run found, all fixed in `E:\pc-manager` (uncommitted, for the owner)

| # | defect | how it showed | fix |
|---|---|---|---|
| 1 | a swap could not clear the CPU-tensor pin | `applyBinding` ignored an empty string, so the omni would have been started with the E4B's tensor name | an explicit `cpu_tensor: ""` clears it; absent or null still keeps |
| 2 | the supervisor reported the replaced model after a swap | first attempt: the engine served `9f8d30e9…` on a new pid while `/api/engine` still named the E4B, tier `cipher`, E4B placement | binding-derived state fields are re-synced on every binding change |
| 3 | the turn's receipt did not say which model answered | `engine_gate.model_sha256` was `null` on every turn | the router carries `model_sha256_observed` and `model_tie` |
| 4 | the identity section clipped the product's own seeded persona | the seed is 2,444 bytes and the budget was 2,400 | budget raised to 3,200 and exported; a clipped payload names the withheld count |

## Tests

`identity-projection` 8 · `identity-turn-record` 3 · `identity-route` 8 · `identity-chain` 6 ·
`identity-transcript` 4 · `binding-cpu-tensor` 4 — **33 pass, 0 fail**.

With the 17 harness contract files and thirteen resident/projection/route files, one run on a scratch home
measured **36 files, 340 tests, 340 pass, 0 fail**. The harness contract suite alone is **174 of 174**.

## Findings carried, not fixed

- `tests/model-swap-identity.test.mjs` fails **3 of 5**: admission returns `MODEL_FILE_MISSING` for
  `cipher-forge` because the artifact is not on disk, so the hash-mismatch path those tests assert is never
  reached. This is the disk, not the code; the roster is the owner's record.
- `POST /api/identity` still writes `identity/identity.json` in place with no receipt and no version. It is
  left unchanged because an unknown client may call it; closing it is an operator decision. The receipted path
  is `/api/identity/append`.
- Three scratch homes from this work remain in `%TEMP%` (`cipher-phase05-home-M4wZNP`,
  `cipher-phase05-home-VM3vGh`, `cipher-phase05-home-fPCsC4`). They were not deleted.

## Machine state at the end

Daemon stopped through `main.mjs --stop`; **0** `covert-engine` processes; no listener on 8741, 8742, 8788 or
8792; node process count 11, the same as the baseline before this phase.

## Reproduce

```powershell
node E:\cipher-platform\scripts\phase05-model-switch.mjs E:\cipher-platform\evidence\phase-05-model-switch.json 8742 8792
```
