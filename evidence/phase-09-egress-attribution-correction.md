# Phase 9 — egress attribution correction

Date: 2026-12-12. Lane: LIVE egress evidence. Labels: IMPLEMENTED / TESTED / MEASURED where stated.

## The withdrawn claim

The earlier microphone receipt reported `EXTERNAL_DESTINATIONS_FOUND_IN_DAEMON_TREE` for
`2606:b740:1:20::102`. That claim is **WITHDRAWN**. Reading the saved ETL showed a TCPIP 1370
`IppFindNextHopAtDpcHelper` ROUTE LOOKUP, not a connection. Its process id is ETW context, not a
proven requester. The old analyser's `DstAddr` and `for Destination` patterns counted route lookups
and source-address selections as destinations.

## Instrument defects found from the primary source

1. TCPIP 1300 is a start-of-trace connection table, not a live connection stream. The committed mic
   trace had 50 entries inside 0.052 ms; the fresh coverage run had 85 inside 0.072 ms. The owner is
   in the message's `PID = N` field; the ETW process id was the tracer.
2. TCPIP 1332 send events and WFP 1466/1467 events carry a CONTEXT process id. Ownership may only be
   resolved when connection pointer AND both endpoints match; a pointer alone can be reused.
3. PowerShell `$PID` is read-only. Using `$pid` as an analyser function parameter aborted those
   functions and produced an empty attribution table. The parameters are renamed, and an empty table
   now refuses a clean zero.
4. A start-of-run tree snapshot omitted the per-window ffmpeg and keyword-spotter children. A tree
   watcher now records every holder with creation time and a GONE observation.
5. A final watched-pid list did not prove live socket coverage. The watcher now publishes each child
   immediately, and the sampler records every timestamped watch pass.
6. The first corrected receipt was TCP-only. TCPIP 1169 UDP sends carry the remote endpoint AND owner
   pid; they are now extracted, and a named UDP control is required. Other protocols remain NOT VERIFIED.

## Instrument self-test — TESTED

`phase-09-tree-coverage-selftest.json`: a real 1.8 s child (pid 376) was observed 3 times; GONE was
recorded; 3 sampler watch passes occurred while it was alive; watcher and sampler exited 0.

## Fresh microphone control — MEASURED, TCP evidence only

Run `phase-09-wake-listener-mic.json`, started `2026-12-12T00:29:34.756Z`:

- 3 real microphone windows, 0 detections, 0 listener errors.
- 21 observed tree pids; 3 alive at the final table; no reused pids observed.
- 4 keyword-spotter children observed and 4 covered while alive (pids 12840, 6748, 12192, 18732).
- 54 timestamped socket-sampler watch passes; coverage gate passed.
- Both named TCP controls detected; no external TCP destination was observed for the tree in the ETW
  attribution or the socket samples. Loopback `127.0.0.1` was observed.
- Daemon and engine stopped; their ports closed; no covert-engine process remained.

This run preceded the UDP control, so **no network call is NOT VERIFIED for this mic receipt**. Its
zero is TCP evidence, not an all-transport claim.

## Spoken LIVE turn — MEASURED; NO NETWORK CALL NOT VERIFIED

Run `phase-09-wake-listener-wake.json`, started `2026-12-12T00:52:40.186Z`:

- HEY_CIPHER detected on the second window. The source was a synthesised FILE; the microphone was not
  opened for the turn.
- STT 3,270 ms (whisper.cpp-cli), THINK 11,443 ms (governed), TTS 1,792 ms (piper-neural); total
  16,516 ms. The spoken answer was “The capital of Portugal is Lisbon.”
- 3 keyword-spotter children observed and 3 covered while alive; 60 watch passes; no pid reuse observed.
- The named TCP socket control, ETW control and UDP control were all detected. UDP 1169 recorded the
  control's send to `1.1.1.1` with owner pid 13124.
- The first analysis reported external send activity with whisper-cli pid 16232 in context. Reading the
  ETL found TCPIP 1033 `connect completed. PID = 15292` for `23.61.255.164`; pid 15292 is outside the
  tree. Adding 1033 resolved that observed TCP connection and its parsed sends to the outside owner.
- `2600:1404:a00:16::17dd:18cd` has a start-of-trace connection owned by pid 14396 (`MiniMax Code.exe`),
  outside the tree. The 1370 route lookup has the same destination and constrained source, but that is
  NOT ownership evidence: a source IP is host-wide and another process can use it. The route event has
  no pointer or local port and no owner-bearing chain, so it remains UNRESOLVED. The interim v4 clean
  verdict was rejected and is not evidence.

Current receipt: `phase-09-wake-listener-wake-egress-strict.json`. No parsed external TCP/UDP send was
attributed to the tree; the observed external TCP connection resolved to an outside owner. The external
route lookup still has whisper-cli only as ETW context. **NO NETWORK
CALL is NOT VERIFIED.** The daemon and engine stopped and no covert-engine process remained.

## Evidence-file correction

The files named `phase-09-wake-listener-mic-precoverage.json` and
`phase-09-wake-listener-mic-precoverage-egress.json` are **duplicates of the coverage run started at
`2026-12-12T00:29:34.756Z`**, not preceding receipts. They were copied after that run had written its
record. Do not cite them as pre-coverage evidence.

## Remaining limits

- ETW TCP live-owner resolution is limited to the start table and exact pointer+endpoint matches;
  unresolved activity is context-only.
- UDP egress uses owner-tagged TCPIP 1169 send events. TCP socket sampling has no equivalent remote
  address for an unconnected UDP endpoint.
- Protocols other than TCP and UDP are NOT VERIFIED.
- No human voice has woken the platform; the wake-mode source is a synthesised file through the
  measurement seam.
