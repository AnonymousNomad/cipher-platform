# D03 — Planning scope

**Date:** 2026-12-07 · **Made by:** the owner · **Status:** ACCEPTED

> "We are still planning. Do not start building until we've got every phase planned out, documented,
> skills created for, and everything. One phase at a time after we've got it all planned out."

## What this changes

The approved plan authorised **Phase 0 and Phase 1 only**, and said Phase 2 onward needs the owner's
go-ahead. This decision widens the planning stage: **every phase is planned, documented and
skill-covered before any building starts at all.** Building then proceeds one phase at a time, on
his word.

## The rules that bind this stage

- Files may be written. **No building, no installs, no commits, no restarts and no deletions** without
  the owner's word.
- Nothing is presented as finished that is not. Labels: IMPLEMENTED / TESTED / VERIFIED / NOT VERIFIED
  / BLOCKED.
- A green gate is never visual acceptance.
- Two products never merge. Cipher Platform first; Covert Coder is a separate product, deferred.

## What the planning stage produced

| artefact | count | where |
|---|---|---|
| research notes, one per question, each with sources and provenance labels | 15 | `research/` |
| phase documents, one per phase 0–10 | 11 | `phases/` |
| skills, one per gap G1–G14 plus six platform skills | 20 | `skills/` |
| decisions | 7 | `decisions/` |
| measured local evidence | 1 | `evidence/` |
| approved UI references, copied in so they are not lost | 2 | `references/` |

Total: 55 files, 639,855 bytes. `git init` run, **no commit**.

## What is authorised now, and what is not

**Authorised:** writing planning artefacts. That is what this stage is.

**Not authorised:** building any phase, installing WSL2, committing, restarting anything, or
deleting anything.

Two actions were taken on the owner's explicit word during this stage and are recorded in
`DECISION_LOG.md`: the orphaned engine process was stopped and verified, and the dirty engine tree
was checked against the safety net (it was already captured and identical, so nothing was
duplicated).

## The exit gate for the planning stage

The owner has read the corpus and agrees it is complete enough to start Phase 2. That is his
decision, not the agent's.

## Evidence

`README.md`, `phases/README.md`, `skills/README.md`, `research/README.md`,
`decisions/DECISION_LOG.md`.
