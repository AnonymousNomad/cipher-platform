# Phase 3 — the operator's hand: granting a probe permission

**Date:** 2026-12-08 · **Status: IMPLEMENTED and VERIFIED** ·
**Code:** `src/server.mjs` (three routes), `tests/dossier-permission-route.test.mjs`

The onboarding gate refuses to probe without a permission, and until this step nothing could grant one.
The store could record a decision; no surface could make one.

## The routes

| route | method | what it does |
|---|---|---|
| `/api/dossier/permissions` | GET | lists the remembered decisions |
| `/api/dossier/permission` | POST | grants one, keyed on `(artifact_profile_id, env_key, battery_digest)` |
| `/api/dossier/permission/revoke` | POST | removes one by key |

All three are **operator-authenticated**. Nothing grants on a model's behalf. The decision lives in
`<CIPHER_HOME>/state/dossier-permissions.json`, written atomically.

A grant is refused unless `artifact_profile_id` and `env_key` are 64-hex, and a `battery_digest` is
64-hex when present — a permission for an artifact nobody can name is not a permission.

## Verified — 5 of 5

| proof | result |
|---|---|
| an unauthenticated caller | can neither read nor grant — **401** on both |
| before any grant | the gate answers `ASK_PERMISSION` and does not probe |
| a malformed key | **400** `PERMISSION_KEY_INVALID` |
| after a grant | the gate answers `PROBE_ALLOWED`, and the decision survives a fresh read of the store |
| after a revoke | the list is empty and the gate asks again |

Nothing else moved: turn-state 20, serving-model-evidence 7, operator routes 10, read path 5,
onboarding 16, harness contract 174.

## A hang I caused, and fixed

The first version of this test kept the server listening across tests, so the runner never exited and
the run had to be killed at its timeout. An open listener holds the event loop open; the suite now
closes the server in an `after` hook and finishes in **1.3 s**. No process was left behind.

## What this does NOT do

**No probe exists.** The permission is recorded and the ladder decides; nothing runs a battery, so a
grant currently authorises nothing that can execute. The probe itself belongs to the engine side, where
the producer and its CPU pins live.
