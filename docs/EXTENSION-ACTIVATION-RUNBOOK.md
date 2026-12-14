# EXTENSION + SILENT-ORIGIN ACTIVATION RUNBOOK (staged 2026-11-22, awaits operator word)
**Everything below is PREPARED but INERT. Execution = one operator word ("go") — it includes a production daemon restart.**

## STEP 0 — PREREQUISITE: THE EXTENSION IS NOT CURRENTLY LOADED (measured 2026-11-22)
Edge has one profile (`Default`) with 7 stock extensions — **Ask Cipher is not among them**. The
unpacked extension id is assigned by Edge and is NOT guessable. Before this runbook can run:
1. Open `edge://extensions` → enable **Developer mode**.
2. **Load unpacked** → `C:/NomadicLabs/droid-crew/deliveries/20261121/build-1-browser-extension/`
3. Read the **ID** shown on the new card. Use THAT id in Step 1 below (not `glpfpdlominb…` unless it matches).
4. Confirm the extension icon opens and its status call reaches the daemon.

Until Step 0 is done, the daemon-side silent-origin work is correct and tested but INERT for the extension lane.

## What this activates
The silent-origin middleware (built + 5/5 tested, committed at c9b0a57) lets TRUSTED local origins get a zero-ritual session on the Cipher daemon — killing the pairing ceremony for the Ask Cipher browser extension and any authorized local surface. Desktop shell path is unchanged (it already self-authenticates).

## Step 1 — set the env var (one line, user scope, persistent)
```powershell
[Environment]::SetEnvironmentVariable('CIPHER_SILENT_ORIGINS', 'chrome-extension://<ID-FROM-STEP-0>,http://127.0.0.1:4174', 'User')
```
(origins: the Ask Cipher MV3 extension id + the Covert IDE lane server — both loopback/trusted)

## Step 2 — restart the daemon (certified launcher, no cutover)
```powershell
E:\pc-manager\scripts\cipher-service.cmd
```
(idempotent: healthy daemon exits 0; otherwise starts exactly one replacement, detached)

## Step 3 — verify (all three, in order)
1. `curl http://127.0.0.1:8741/health` → 200 (daemon up, sustained +45s/+105s)
2. From a page served on an ORIGIN IN THE LIST: `fetch('/api/session/start', {method:'POST'})`-class zero-ritual flow → session granted WITHOUT token entry
3. From an origin NOT in the list: still 403 ORIGIN_DENIED (gate intact)
4. Extension loaded in Edge: cipher_status round-trip returns live daemon JSON

## Rollback
```powershell
[Environment]::SetEnvironmentVariable('CIPHER_SILENT_ORIGINS', $null, 'User')
E:\pc-manager\scripts\cipher-service.cmd
```
(empty env = byte-identical pre-middleware behavior, proven by test 5/5)

## Prerequisite check before "go"
- Ask Cipher extension actually loaded in Edge (edge://extensions — unpacked from
  `C:/NomadicLabs/droid-crew/deliveries/20261121/build-1-browser-extension/` or packaged)
- pc-manager suite green on the then-current box load
