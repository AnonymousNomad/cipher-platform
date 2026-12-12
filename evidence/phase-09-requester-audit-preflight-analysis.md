# Phase 9 — Security preflight failure analysis

Date: 2026-12-12. Status: MEASURED; host policy restored; no LIVE engine run occurred.

## Consumed first approval

The first approved wrapper invocation enabled Filtering Platform Connection auditing, ran one named
curl control (pid 11968, exit 0), found no matching event, and stopped before starting the daemon or
engine. It restored No Auditing in `finally`; a separate auditpol query confirmed the restoration.
Receipt: `phase-09-requester-audit-run.json`.

## Root cause 1 — Security StartTime/EndTime must be local time

Using the identical retained events and time window:

- UTC StartTime/EndTime: **0** events.
- Local StartTime/EndTime: **22** event-5156 records, **23** records for ids 5156+5157.
- The corrected local-time filter finds **4** records for the named curl pid 11968.

## Root cause 2 — this host's XML ProcessID is decimal

The retained curl event's XML `ProcessID` is the literal string `11968`, not a hexadecimal pointer.
The preflight converted it with base 16 and therefore compared a different pid. The parser now accepts
decimal and an explicit `0x` prefix. Offline validation parses `11968` as 11968 and reads Direction as
Outbound.

## Current state

The wrapper and analyser are patched and syntax-checked. The corrections were validated entirely
against retained events with auditing OFF. The first one-run approval is consumed; a second enable is
a new admin host-policy change and requires renewed operator approval.
