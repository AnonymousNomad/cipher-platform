# Phase 4 — the loss-aware compaction, observed firing in a live turn

**Date:** 2026-12-11 · **Status: MEASURED LIVE. The compaction fires on a real turn, the turn still answers, and
the receipt says what happened.** Two limits are recorded below, and one of them is a real defect found by this
measurement.
**Evidence:** this file · `evidence/phase-04-compaction-live.json` · `scripts/phase04-compaction-live.mjs`

## What was driven

A real daemon, a real resident model, and one chat turn carrying enough context to cross the window's
checkpoint: a 9,000-character message, which the platform estimated at 6,082 prompt tokens against a derived
window of 6,144 with the checkpoint at 4,377 and the rot threshold at 4,915.

## What was measured

| | measured |
|---|---|
| the turn answered | yes — the model summarised the note it was given |
| the engine's own usage | prompt 3,696 tokens, completion 38 |
| the platform's estimate | **6,082** prompt tokens |
| **compaction_ran** | **true** |
| **rot_reached** | **true** |
| compaction_archived | 0 |
| trimmed_items / trimmed_kinds | 0 / [] |
| the ceiling receipt | thinking 0, output 38, used 38, ceiling 1,024, over_ceiling false |

**The mechanism is proven live.** Until this run, the compaction had only ever been trigger-tested (D54, D66):
no live turn had crossed the checkpoint, so nothing had ever watched it fire. It fires, and the turn still
answers — the compaction did not damage the turn or change its prefix.

## The defect this measurement exposed

**The trigger fired on a prompt that actually fit.** The engine's own count is 3,696 tokens — comfortably inside
the usable window of 4,608 — but the platform ESTIMATED 6,082, which is 1.65 times the truth and above the rot
threshold. So the platform compacted and declared the context rotten when neither was true of the real prompt.

This is the known estimator weakness (D65 recorded it as "the platform estimate over-states by about half"),
measured again at 1.65× on a real turn. It matters because the compaction trigger, the checkpoint and the rot
state all read that estimate: **the platform acts on a number that can be wrong by nearly half again.** The turn
survived it here, but the trigger cannot be trusted as a measurement, only as a policy.

**Owner: the agent. The smallest change that clears it:** give the platform a MEASURED prompt count, so the
checkpoint and the rot state stop reading a character division. **That path is NOT YET FOUND.**

**What was checked, and what it proves.** The engine embeds a GGUF tokenizer and reports
`usage.prompt_tokens` after a call - but that count arrives AFTER the call, and the checkpoint and the
compaction trigger run BEFORE it, so it cannot serve them. A probe of the engine's HTTP surface was
attempted and **proved nothing**: every route it tried, including the platform's own known routes, answered
404 `no such route`, which means the probe was aimed at the wrong base, not that a tokenizer route is absent.
The honest position is **"no measured token-count path found yet"** - not "the prompt can be counted".
The named next step: capture `supervisor.endpoint` from `/api/engine` and probe that base, and call the
engine through the platform's own client to prove the base answers before probing.

**A second, available path:** the platform already holds the engine's own count for the PREVIOUS turn
(`lastEngine.usage.prompt_tokens`) and uses it for the first turn of a conversation. Calibrating the estimate
against that measured count is a smaller change than a new route, and it is available today.

## The calibration, measured

The fix for the defect above is a CALIBRATION, not a new route: the engine counts every turn it answers, so
the next turn's estimate is corrected by a measured number instead of a division. `src/harness/prompt-estimate.mjs`
holds the arithmetic and the store; `src/resident.mjs` reads it before the fitting, uses it for the compaction
trigger, the reply allowance and the receipt, and writes the measured pair back after the turn.

One conversation, two turns, measured against the real daemon and the real resident model:

| | turn 1 | turn 2 |
|---|---|---|
| the raw character estimate | 6,082 | 3,938 |
| the calibration factor | **null** — no measured predecessor | **0.608** — from turn 1 |
| the estimate the platform used | 6,082 | **2,394** |
| the engine's own count | 3,697 | **2,528** |
| how far off the estimate was | 1.65x over | **5.3% under** |
| compaction_ran | true | **false** |
| rot_reached | true | **false** |
| the receipt's own words | "character estimate; no measured turn yet" | "calibrated against the engine measured prompt count of a previous turn" |

**The false crossing is gone.** Turn 2's true prompt fitted the window, and the platform now says so: no
compaction, no rot, and an estimate within 5.3% of the engine's own count instead of 65% away from it.

**What is still open:**

- **The first turn of a conversation still has no measured predecessor**, so its estimate is still a division
  and its receipt says so. The trigger can still fire falsely on the very first turn of a conversation.
- **The calibration is per model and per store.** The engine names the model by FILE NAME and the supervisor
  names it by PATH, so the comparison accepts the same file name in either form; two different paths are two
  different models and the calibration is discarded.
- **The factor is measured, not derived.** It is the ratio between one turn's estimate and that turn's actual
  count, so it carries the shape of that conversation's text into the next turn.

## The other limit

**Nothing was archived, and that is correct here.** The archive rule protects tool OUTPUTS past 256 KiB, and a
plain chat turn has none — so the compaction ran, found nothing eligible, and archived nothing
(`compaction_archived: 0`, `trimmed_items: 0`). Proving the ARCHIVING half needs a turn that really produces a
large tool output, which is the mission path, not the chat path. **That half is still unmeasured.**

## What is NOT proven

- **The archiving half.** The compaction fires; that it moves a large tool output behind a one-line receipt in a
  live turn is not yet measured.
- **That the prefix is unchanged in a live turn.** The adapter proves it in a test (D54); this run did not
  measure it.
- **The estimator is not a measurement.** Everything above it — the checkpoint, the rot threshold, the compaction
  trigger — reads an estimate that over-stated by 1.65× in this very run.
