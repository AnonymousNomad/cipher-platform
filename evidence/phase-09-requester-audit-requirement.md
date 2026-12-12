# Phase 9 — requester-bearing connection evidence requirement

Date: 2026-12-12. Status: RESEARCHED and MEASURED; host configuration unchanged.

## Remaining question

The spoken LIVE turn has no parsed external TCP/UDP send attributed to Cipher's tree, but an external
TCPIP 1370 route lookup still has `whisper-cli.exe` only as ETW context. The event has no connection
pointer or local port. Source and destination IPs are not unique ownership evidence, so NO NETWORK CALL
is NOT VERIFIED.

## Security event 5156 — OPENED primary documentation

Microsoft's event 5156 documentation says the Security event carries `ProcessID`, `Application`,
`Direction`, `SourceAddress`, `SourcePort`, `DestAddress`, `DestPort` and `Protocol`. That is the
requester-bearing evidence the current TCPIP trace lacks.

Source: https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-10/security/threat-protection/auditing/event-5156

## Local state — MEASURED, no changes made

- `auditpol /get /subcategory:"Filtering Platform Connection"` returns **No Auditing**.
- A Security-log query for event 5156 returned **0 events**.
- `Microsoft-Windows-WFP` exposes 46 event templates. Its flow-creation and flow-deletion templates
  (1039/1040) contain `Counter`, local/remote address lengths and addresses, and `IPProtocol`. They do
  NOT contain a process id or application owner. Their ETW context pid is not independent ownership.

## Smallest unblocking action

Temporarily enable **Filtering Platform Connection** auditing for one instrumented LIVE run, capture the
named controls and the turn, then restore **No Auditing**. This is an admin, host-wide audit-policy
change and can produce high-volume Security logs, so it requires the operator's explicit approval.
Until then the current verdict stands: NO NETWORK CALL NOT VERIFIED.
