# Phase 8 — a full local mission under capture: zero external destinations in the daemon's process tree

**Date:** 2026-12-08 · **Status: MEASURED for this mission and this window, with a positive control detected.
The coverage boundary below is part of the result.**
**Evidence:** this file, `evidence/phase-08-mission-egress-run.json`, `evidence/phase-08-mission-egress.json`
**Scripts:** `scripts/phase08-mission-egress.mjs`, `scripts/phase08-egress-analyse.ps1`

## What ran

A real mission through the product's own route, on a scratch home and scratch ports:

- `POST /api/local/mission` — objective, two acceptance criteria, model `cipher`.
- Result: **ok**, `harness-run-d8300769…`, provider `local:covert-engine`, `model_result: REAL_MODEL_RESULT`,
  one tool call (`context_observe`, policy ALLOW), and the model's reply:
  *"The machine is currently running within the Cipher harness environment…"* — 10.4 s, 1,996 tokens.
- The harness's **own** guard reported 8 attempts, every one to `127.0.0.1:8792`, `blocked_count: 0`,
  and the honesty block recorded `network_egress: NONE`, `credits_spent: 0`.

## The capture and its attribution

`netsh trace start scenario=InternetClient`, 6,815,744 bytes, opened **after** the resident was ready and
closed after the mission. Read with `Get-WinEvent`: **7,739 events**, **2,245** of them in the watched set.

The daemon's process tree, named from the process table: `node.exe` 41568 (the daemon), `covert-engine.exe`
43688 (the resident engine), `conhost.exe` 41156.

| process | events | destinations |
|---|---|---|
| node.exe 41568 (daemon) | 850 | `127.0.0.1`, `127.0.0.1:55973`, `:55974`, `:55976`, `:54155` — **all loopback** |
| covert-engine.exe 43688 (engine) | 1,189 | none — it received connections and initiated none |
| conhost.exe 41156 | 0 | none |

## The positive control, in the same capture

A control process (`curl.exe`, PID 47204) made one connection to `https://example.com/` during the window and
returned `HTTP/1.1 200 OK`. **Its external destinations were found**: `2606:4700:10::6814:179a` (19 events),
`2606:4700:10::ac42:93f3` (18), `172.66.147.243`, `104.20.23.154`.

**Verdict: `ZERO_EXTERNAL_DESTINATIONS_IN_DAEMON_TREE`, with `control_detected: true`.**

## The instrument failure this control caught

The first analysis of this same trace reported a zero **and** `control_detected: false`. The control's messages
plainly contained `DstAddr: 104.20.23.154` and `for Destination 2606:4700:10::6814:179a`; the extractor simply
could not match them, because the script had been written through a JavaScript template literal that turned
`\s` into `s` and `\s+` into `s+`. A zero with no detected control is an instrument failure, not a result — and
the analyser now says so itself: it emits `INSTRUMENT_FAILED` whenever the control is not detected, so this
class of false zero cannot pass as a finding again.

## What this result covers, and what it does not

- **It covers** one mission, on this host, in a window of about a minute, for the daemon's process tree.
- **It covers connections that performed a route or source-address lookup inside the window** — that is how the
  destination is read, from the TCPIP 1370, 1371 and 1326 messages.
- **It does not cover a connection established before the window, or a reused socket.** Neither produces a
  lookup event. **The socket table was not sampled**, so a pre-existing external connection held by the daemon
  would not have been seen by this instrument. That gap is named, not closed.
- **It says nothing about the cloud tier**, which is disabled, and nothing about a mission that runs a
  sandboxed child — the sandbox's own egress refusal is a separate measurement.
- **The control is the only evidence that the instrument can see an external connection at all**, and it was
  detected. Coverage of *every* connection attempt is not measured.
