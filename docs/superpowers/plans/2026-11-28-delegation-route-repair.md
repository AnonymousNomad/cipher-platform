# Delegation Route Repair Plan

> **For agentic workers:** execute inline with superpowers:executing-plans and preserve every existing route refusal.

**Goal:** Make route availability truthful and prove cancel/retry/process-death behavior without depending on an unpermitted external provider.

**Root causes:** `opencode-adapter.routeAvailability()` returns `UNKNOWN` for an unmapped model when the registry is unreadable, instead of distinguishing an adapter-unpublished route from a mapped route whose registry is unknown. The lifecycle tests request the external `deepseek` CLI route, which is unavailable/unpermitted, so they never reach process creation and cannot prove the intended invariants.

**Architecture:** Add optional route-set injection for deterministic route tests. Add an explicitly test-enabled local fixture adapter for the existing `cipher-code` specialist id. It spawns a real local Node child, emits the existing ack/text/usage/done contract, and has no network, model load, paid call, or production route effect. The fixture is enabled only by `CIPHER_DELEGATION_FIXTURE=1`; normal production routing still uses the real Claw tier.

## Global Constraints

- Preserve all external-route refusal tests and all existing dirty work.
- No production model/provider switch, external call, download, or model load.
- Do not report the fixture as live model qualification or permitted implementation acceptance.
- Keep one engine and one heavy task at a time. Fixture children are short-lived and owned by their tests.
- No commit unless nomad explicitly asks.

## Tasks

### 1. Route semantics

- Create `tests/delegation-route-availability.test.mjs` proving:
  - arbitrary unmapped route + unreadable registry -> `UNPUBLISHED`;
  - mapped DeepSeek route + unreadable registry -> `UNKNOWN`;
  - explicit route sets still produce `PUBLISHED`/`UNPUBLISHED` correctly;
  - fixture kind is `local-fixture` only when the flag is set.
- Change `routeAvailability(model, {routes})` to distinguish adapter-unmapped models from mapped-but-unreadable routes. Mapped+unknown still fails closed for dispatch.

### 2. Deterministic lifecycle fixture

- Set `CIPHER_DELEGATION_FIXTURE=1` before the mission test imports.
- Use `cipher-code` for the cancel/retry/process-death fixtures, leaving the external completed-mission integration control unchanged.
- Add `src/delegation/fixture-adapter.mjs` with a real owned child, bounded output and the existing event contract.
- Route `kindFor`, `modelFor`, `routeAvailability`, `routeState`, `spawnTask`, `cancel`, and `status` through the fixture only when the flag and `cipher-code` id match.
- Keep production `cipher-code` unavailable until its real model is qualified.

### 3. Verify

- Run route tests and the three lifecycle tests; all must pass with no provider access.
- Run the external completed-mission control and full suite, preserving exact totals and any remaining engine-dependent skips/failures.
- Save `artifacts/delegation-route-repair-20261128.json`, update `AGENT_NOTES.md`, then call advisor before cache/DSH work.
