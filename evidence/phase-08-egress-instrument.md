# Phase 8 — the egress instrument: ETW attributes a connection to a process id, measured with a control

**Date:** 2026-12-08 · **Status: MEASURED (the instrument). The mission run is NOT done, and no claim about
Cipher's egress exists.**
**Evidence:** this file, `evidence/phase-08-etw-control.json`, `evidence/phase-08-etw-control2.json`
**Scripts:** `scripts/phase08-etw-control.ps1`, `scripts/phase08-etw-control2.ps1`

## What the phase needs

The plan's exit gate has a second half: a full mission under network capture shows zero external connections.
A machine-wide capture cannot show that while this agent is itself making model calls, so connections have to be
attributed to the daemon's process tree.

## The control

One process — `curl.exe`, PID 68100 — making one connection to `https://example.com/` during a capture. The
control records its own output, so a capture that missed the connection can be told apart from a control that
never connected. It returned `HTTP/1.1 200 OK`.

## What was measured

- **Capture:** `netsh trace start scenario=InternetClient capture=yes report=no overwrite=yes traceFile=…` —
  30,408,704 bytes, stopped cleanly in the same run.
- **Read natively:** `Get-WinEvent -Path <etl> -Oldest` returns **150,802 events**.
- **Attribution works:** **213 events carry the control's process id in the header**, and 60 more carry it in
  their properties. The rendered messages name it too (`pid=68100`, `0x10a04`).
- **The destination is in the message:** TCPIP id 1370 reads `IP: RouteLookup … DstAddr: 104.20.23.154` and
  `DstAddr: 2606:4700:10::6814:179a`; id 1371 reads
  `SourceAddrLookup - DstAddr: 104.20.23.154 … SelectedSrcAddr: 192.168.12.135`.

## Three wrong instruments, each measured

1. **`tracerpt -of CSV` — the reader, not the trace.** Its CSV has 150,851 lines, 174 event names and 81
   process ids, and the control's id appears in neither the header column nor the payload. The `User Data`
   column is a collapsed summary — a TCPIP row's payload reads `IPV6` — and header process ids are printed in
   hex (`0x0000C168`). The first conclusion drawn from that CSV, that the scenario does not attribute
   connections, was **wrong**, and reading the same trace natively corrected it.
2. **A remembered provider GUID.** `{7DD42A49-5329-4832-8DFD-43D979EBA872}` produced 106 rows and no TCP
   events. `logman query providers` on this host reports Microsoft-Windows-Kernel-Network as
   `{7DD42A49-5329-4832-8DFD-43D979153A88}`.
3. **That provider with default keywords.** 188 rows, 72 Kernel-Network events, the control's id absent. Its
   keyword table on this host is `0x10` IPv4, `0x20` IPv6, `0x8000000000000000` Analytic, and the default
   enabled only `0x10`. `netsh trace start help` states that provider keywords default to all and level to
   255 — which is true of the option, not of every provider's useful set.

## The method this establishes

1. Start `netsh trace start scenario=InternetClient …` before the mission.
2. Run the mission through the daemon on a scratch home, and record the daemon's process tree — the daemon and
   every child it starts.
3. Stop the trace, read it with `Get-WinEvent -Path <etl> -Oldest`, keep the events whose `ProcessId` is in
   that tree, and extract `DstAddr` from the TCPIP 1370 and 1371 messages.
4. Classify: loopback and the local engine port are internal; every other destination is external. **Zero
   external destinations is the claim.**

## What is NOT established

- **The mission run was not done.** Nothing here says anything about Cipher's egress.
- **Coverage is not measured.** The control's connection produced 1370 and 1371 events; whether *every*
  connection attempt does is not measured. Before the method is used to claim zero, it should be validated on a
  run that also makes a known external connection, so a false zero is distinguishable from a real one.
- **The process-tree step is not built.** Children have to be enumerated, and a child that outlives the mission
  needs its own capture window.

## Left on the machine

Traces and CSVs under `%TEMP%` (`cipher-etw-*`, `cipher-etw2-*`), not deleted. **No trace session is
running.**
