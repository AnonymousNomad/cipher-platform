# Cipher — UI acceptance + failure-injection evidence (2026-11-16)

**Owner:** minimax (Worker Mesh). **Lane:** `E:\pc-manager`, branch `main`.
**Artifact under test:** the live Cipher HTTP daemon on `127.0.0.1:8742`, started from the
current working tree with an isolated copy of the operator home
(`%LOCALAPPDATA%\Temp\opencode\cipher-rc-home`, a copy of `E:\CipherHome`), so the
production daemon on `:8741` and the production Covert Engine on `:8788` were never
touched or restarted.

**Verification method — no mocks.** A real headless Edge instance was driven through the
DevTools protocol (`scripts/capture-ui.mjs`): the operator session was minted with the
native bearer through the same `POST /api/session/start` bootstrap the desktop application
uses, injected as a session cookie, and then real turns were sent through the real UI.

## Screenshots (`records/acceptance-20261116/`)

| File | What it proves |
|---|---|
| `00-first-run-onboarding.png` | The first-run survey card renders with real findings: "I found 30 projects and 28 Git repositories. I have not modified or claimed any of them." |
| `01-idle-authenticated.png` | Authenticated operator view. Real state, not decoration: `LINKED` (online), `NO MISSION`, identity Cipher, 358 memories, Workstation panel showing **"Brain: Covert Engine · in-process runtime ready"**, host NEURO-MIRROR, 12 cores, live RAM, ADB ready, 1 tablet connected. Abilities panel lists real capabilities with their Authority classes (c0/c1). Authority panel shows real grants. |
| `02-thinking-live.png` | Mid-turn: the mission chip is `busy` — the UI state reacts to the actual turn, not to keywords in the chat text. |
| `03-completed-trace.png` | The turn completed and the tool result is reflected accurately in the reply, including its receipt: `tool=desktop_apps verification=executed authority=read timing_ms=1228`. |
| `04-metacognition-trace-expanded.png` | The Thinking/Metacognition panel, expanded: "Thinking · completed · 1s · 12 activity items", the observed tool event (`desktop_apps: returned successfully.`), the honest verification boundary ("a successful tool return is evidence of that operation only"), and the model/observation separation — **"No user-facing reasoning summary was exposed by the model on this turn. The activity below is the observed execution trace."** No fabricated activity is displayed. |
| `05-full-page.png` | Full-page framing of the same state. |

## Failure-injection battery (`scripts/stress-battery.mjs`, results in `stress-battery-20261116.json`)

**19/19 passed** against the live daemon.

| Group | Cases | Result |
|---|---|---|
| Authentication | unauthenticated read, forged bearer, malformed bearer | 401 / 401 / 401 |
| Session + CSRF | native bootstrap issues an operator session; cookie write without CSRF; cookie write with wrong CSRF | issued; 403 CSRF_REQUIRED; 403 |
| Body validation | malformed JSON, oversized body, empty message, unknown route | 400 INVALID_JSON; 413; 400; 404 |
| Concurrency | 12 simultaneous turns; two different tools in parallel; 3 concurrent **model** turns | 8 served + 4 honestly refused with `TURN_CAPACITY`; both replies intact; 3/3 model turns answered |
| Sequencing | 12 rapid sequential turns | 12/12, avg 431 ms, max 545 ms |
| Continuity | history bounded and ordered; every turn carries intent + truthful state | 100 turns bounded; 50 well-formed |
| Honesty | capability registry healthy and credential-free; engine reachability; model profile | pass; `reachable=true`; pass |

### Defect this battery found, and the fix

`src/http-server.mjs` guarded operator chat with a single global boolean
(`operatorChatActive`). The effect was that **Cipher could only ever answer one question
at a time**: every concurrent operator turn was refused with a generic `429 SERVICE_BUSY`,
regardless of whether it needed the model at all. The deterministic tool routes never touch
the model, and the execution trace is already per-request (AsyncLocalStorage), so the guard
was stricter than the product needed.

Fix: a bounded operator-turn capacity (8) with an honest refusal — `429 TURN_CAPACITY`
plus a `Retry-After` header — instead of a generic busy error. Concurrency now works, and
the refusal names its real reason. `src/http-server.mjs` is an untracked file in this
repository as of this record; it is committed with the tooling below.

### Known limits of this evidence

- The 12-concurrent case deliberately exceeds the capacity: 8 are served and 4 are refused
  with `TURN_CAPACITY`. That is the designed bound, asserted as a contract, not a failure.
- The UI does not yet word the `TURN_CAPACITY` refusal specially; the composer surfaces
  the raw code. Follow-up, tracked.
- `E:\CipherHome` was **copied**, never written by this session; the live daemon on `:8741`
  and the certified engine on `:8788` were never restarted.
