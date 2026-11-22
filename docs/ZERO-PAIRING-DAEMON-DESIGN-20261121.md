# ZERO-PAIRING DAEMON DESIGN — DECISION DOC (2026-11-21)

**For:** operator decision. **Status:** awaiting one answer (see §4). **No code changes made.** Production restart required only if a daemon-touching option is chosen.

## 1. The law being implemented

Operator law 2026-11-21: on the owner machine, the human NEVER performs a pairing ritual (no token entry, no QR, no "pair once"). Silent same-device pairing, exactly once, session persisted. The daemon auth gate STAYS (arbitrary local processes/pages get 401; bearer-authenticated requests get 200 — proven live).

## 2. What tonight's dispatch cycle established

- BP's delivered fix (preserved at `deliveries/20261121/build-3-zero-pairing/`) implemented a pairing contract the Cipher daemon does not have (glm spec'd the Covert facade contract in error; caught by the live-daemon probe; surfaces reverted; no integration).
- The Cipher daemon's REAL contract (`http-server.mjs:40-60`): `GET /api/session` reports state; `POST /api/session/start` requires a **native-bearer principal** (the operator token) and issues a **persisted session cookie** (+ CSRF). Bearer works headless today (MCP server, extension lane, all proven).
- **Key discovery:** the desktop shell already binds the operator credential (BindOperatorCredential). If the shell seeds its WebView2 session via `/api/session/start`, the primary operator surface needs **zero daemon changes and zero ritual** — that path exists today.

## 3. Options

### (a) Shell-seeded session — RECOMMENDED
- The shell (primary surface on the owner machine) seeds silently; browser surfaces rendered inside the shell inherit the session.
- Plain-browser (Edge) access to 8741 shows an honest "shell session required — open Cipher" state instead of a pairing panel.
- Daemon changes: NONE. Restart: NONE. Gate: unchanged (401/200 law intact).
- Residual: silent access from a random browser tab is intentionally not offered — the gate stays worth its name.

### (b) Same-origin document bootstrap — NOT RECOMMENDED
- Daemon issues a session cookie when serving UI document loads from loopback. Most seamless, but ANY local process that fetches the HTML page also gains an operator session — materially weakens the 401 gate the operator ordered kept.

### (c) Defer
- Surfaces stay as-is (functional, mild pairing panel). Zero-pairing completes later. Cost: the law stays partially unimplemented on non-shell surfaces.

## 4. The one question for the operator

**"Do you ever need silent Cipher access from a plain browser (Edge), or is the desktop shell enough?"**
- Shell enough → option (a): glm makes surfaces render the honest shell-session state (small UI-wiring change, no daemon touch, no restart).
- Silent Edge required → option (b) deliberately, with daemon change + operator-authorized production restart, gate tradeoff accepted in writing.
- Not now → option (c), no work.

## 5. Whatever is chosen, also true

- v03 wiring (D6) should land AFTER this decision so surfaces ship with the final pairing behavior once.
- Sunday RC acceptance is NOT a deadline (operator: no deadlines; the trip is the point). Gates tonight are green regardless: manifest RC-READY at a31fda55, suite 388/388.
