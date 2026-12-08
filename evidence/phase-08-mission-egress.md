# Phase 8 — a full local mission under capture: zero external destinations in the daemon's process tree, by two instruments

**Date:** 2026-12-08 · **Status: MEASURED for this mission and this window, with BOTH controls detected. The
coverage boundary below is part of the result.**
**Evidence:** this file, `evidence/phase-08-mission-egress-run.json`, `evidence/phase-08-mission-egress.json`
**Scripts:** `scripts/phase08-mission-egress.mjs`, `scripts/phase08-egress-analyse.ps1`,
`scripts/phase08-socket-sampler.ps1`

## What ran

A real mission through the product's own route, on a scratch home and scratch ports:

- `POST /api/local/mission` — objective, two acceptance criteria, model `cipher`.
- Result: **ok**, provider `local:covert-engine`, `model_result: REAL_MODEL_RESULT`, one tool call
  (`context_observe`, policy ALLOW) and the model's reply — **10.2 s**.
- The harness's **own** guard reported 8 attempts, every one to `127.0.0.1:8792`, `blocked_count: 0`, and
  the honesty block recorded `network_egress: NONE`, `credits_spent: 0`.

The daemon's process tree, named from the process table: `node.exe` 16748 (the daemon), `covert-engine.exe`
53560 (the resident engine), `conhost.exe` 32944.

## Instrument 1 — the ETW capture, for connections that begin inside the window

`netsh trace start scenario=InternetClient`, 6,815,744 bytes, opened after the resident was ready and closed
after the mission. Read with `Get-WinEvent`: **7,464 events**, **2,337** of them in the watched set.

| process | events | destinations |
|---|---|---|
| node.exe 16748 (daemon) | — | `127.0.0.1`, `127.0.0.1:50541`, `:50542`, `:50545`, `:50551` — **all loopback** |
| covert-engine.exe 53560 (engine) | — | none — it received connections and initiated none |
| conhost.exe 32944 | — | none |

**Its control:** a `curl.exe` process made one request to `https://example.com/` and returned
`HTTP/1.1 200 OK`; its four external destinations were found — `2606:4700:10::6814:179a`,
`2606:4700:10::ac42:93f3`, `172.66.147.243`, `104.20.23.154`.

## Instrument 2 — the socket table, for connections that are open right now

The first run's result named its own gap: an ETW capture cannot see a connection that already existed, or a
socket that is reused. So this run added a sampler that reads what the kernel reports as open, every 200 ms,
for the process ids named in a file it re-reads on every pass.

**148 samples** (38,368 bytes):

| process | what the socket table showed |
|---|---|
| node.exe 16748 (daemon) | `127.0.0.1` Established ×46; a listener and a bound socket on `0.0.0.0` |
| covert-engine.exe 53560 (engine) | `127.0.0.1` Established ×21; its listener on `0.0.0.0` |
| conhost.exe 32944 | nothing |

**Its control:** a second process held one TCP connection to `example.com:443` open for five seconds. The
sampler saw it — `2606:4700:10::6814:179a` Established, 9 samples.

## Verdict

**`ZERO_EXTERNAL_DESTINATIONS_IN_DAEMON_TREE (both instruments)`, with `control_detected: true` and
`socket_control_detected: true`.**

Each instrument covers the other's blind spot: the sampler sees a connection that already existed, and the
capture sees a connection that opens and closes between two sampler passes. Each has its own control, and the
analyser refuses to report a zero unless **both** controls are detected.

## The instrument failure these controls caught

The first analysis of the first run's trace reported a zero **and** `control_detected: false`. The control's
messages plainly contained `DstAddr: 104.20.23.154` and `for Destination 2606:4700:10::6814:179a`; the
extractor could not match them, because the script had been written through a JavaScript template literal that
turned `\s` into `s` and `\s+` into `s+`. A zero with no detected control is an instrument failure, not a
result — and the analyser now says so itself, emitting `INSTRUMENT_FAILED` whenever a control is missing.

## What this result covers, and what it does not

- **It covers** one mission, on this host, in a window of about a minute, for the daemon's process tree.
- **It covers new connections** through the capture's route and source-address lookups, and **connections open
  at a 200 ms sample** through the socket table.
- **The residual is a connection that both begins and ends between two sampler passes and produces no
  route-lookup event.** A new external connection does produce one — both controls' did — so the residual is
  narrow, but it is not proven zero.
- **The sampler watched the tree as it stood before the mission.** A child spawned during the mission is not
  in its watch list; the capture side uses the union of the tree before and after.
- **It says nothing about the cloud tier**, which is disabled, and nothing about a mission that runs a
  sandboxed child — the sandbox's own egress refusal is a separate measurement.
- **Coverage of *every* connection attempt is not measured.** The controls show each instrument can see a
  known external connection; they do not prove it sees every one.
