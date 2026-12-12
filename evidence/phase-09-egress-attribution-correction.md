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

## Spoken LIVE turn — MEASURED; TCP/UDP NO-CALL VERIFIED, OTHER PROTOCOLS NOT VERIFIED

Final audited run `phase-09-wake-listener-wake.json`, started `2026-12-12T02:33:59.310Z`:

- HEY_CIPHER detected from a synthesised FILE; the turn's microphone was not opened.
- STT 3,216 ms, THINK 11,141 ms (governed), TTS 2,167 ms (piper-neural); total 16,531 ms. The answer
  spoken was “The capital of Portugal is Lisbon.”
- The Security preflight produced 4 requester-bearing 5156 events for the named curl control.
- The analyser read 637 Security 5156/5157 events in the run window and kept 58 for the tree and named
  controls. Named controls were detected for TCP and UDP, including `1.1.1.1:53` (protocol 17).
- `security_tree_external` is EMPTY. The other 55 relevant tree events are loopback or inbound; the
  socket sampler also found no external tree destination, and there is no unresolved external route
  lookup in this run.
- 3 keyword-spotter children observed and 3 covered while alive; no pid reuse observed.
- Daemon and engine stopped, their ports closed, no covert-engine process remained.
- Filtering Platform Connection auditing was restored to **No Auditing** and independently re-queried.

Current receipt: `phase-09-wake-listener-wake-egress.json`. Verdict: **ZERO EXTERNAL TCP OR UDP
CONNECTION ATTEMPTS OBSERVED IN DAEMON TREE**. This is a bounded TCP/UDP verification, not an
unqualified all-protocol claim. Earlier strict/v4 receipts are historical, not the current result.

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
