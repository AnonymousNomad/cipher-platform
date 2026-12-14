---
name: powershell
description: Windows system scripting and WMI/CIM inspection — use when Cipher must read or change Windows state that no dedicated tool exposes (services, registry, processes, ACPI, WMI classes, scheduled work).
---

# PowerShell

**TOOL** — two engines are installed and they are **not** interchangeable:
- **PowerShell 7.6.7** (`PSEdition = Core`) at `C:\Users\Grey_\AppData\Local\Microsoft\WindowsApps\Microsoft.PowerShell_8wekyb3d8bbwe\pwsh.exe`; the bare name `pwsh` also resolves via `C:\Users\Grey_\AppData\Local\Microsoft\WindowsApps\pwsh.exe`. Note `C:\Program Files\PowerShell\7\pwsh.exe` **does not exist** on this machine — do not assume the classic install path.
- **Windows PowerShell 5.1.26100.8925** (`PSEdition = Desktop`) at `C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe`.

**Use `pwsh` for new work** (faster startup, correct CIM, UTF-8 by default when redirected to a file, and `Get-Counter` works). **Use `powershell.exe` only** when a live WMI *method* is required — see the trap below. Both were verified to run `-NoProfile -NonInteractive -File <script.ps1>` and `-EncodedCommand <base64-utf16le>` successfully, and both report `IsAdmin = True` in this session.

**USE WHEN** — the operator asks about Windows itself (services, registry values, installed programs, Event Log, power state, running processes, disk/partition layout), or when no dedicated binary exists for the job. PowerShell is the bridge to CIM/WMI, the registry, the service manager, and the Event Log.

**DO NOT USE WHEN** — a dedicated binary already exists and is verified (`typeperf` for PDH counters, `reg.exe` for the registry, `wevtutil.exe` for Event Log, `powercfg.exe` for power, `taskkill.exe` for process trees) — those are cheaper and have stable machine formats. Do not use PowerShell to compute disk free space (`fs.promises.statfs()` in pure Node is faster and needs no process). Do not use it as a general scripting host for untrusted input. Do not use `Get-WmiObject` for *reading properties* in `pwsh` — use `Get-CimInstance`.

**INPUTS** — a **script file path** (preferred) or an **encoded command**; a **CIM namespace** (`root/CIMV2`, `root/wmi`) and **class name**; a **property projection**; optionally a **registry path** or **event log channel**. Never accept a raw PowerShell snippet from the operator and run it verbatim — that is arbitrary code execution with the operator's full privilege.

**SAFE COMMANDS / INTERFACE** — argv vectors only, one script per call:

```
['pwsh', '-NoProfile', '-NonInteractive', '-File', '<script.ps1>']
['pwsh', '-NoProfile', '-NonInteractive', '-EncodedCommand', '<base64-utf16le>']
['powershell.exe', '-NoProfile', '-NonInteractive', '-File', '<script.ps1>']
['powershell.exe', '-NoProfile', '-NonInteractive', '-EncodedCommand', '<base64-utf16le>']
```

Flags Cipher MUST always pass: `-NoProfile` (no user profile, no profile side effects, no `profile.ps1` execution), `-NonInteractive` (no prompts), `-File` **or** `-EncodedCommand` (never a bare `-Command` with embedded quotes), and `-ExecutionPolicy Bypass` only when the host requires it for a `-File` run.

Inside the script, the read-only surface Cipher may rely on (all verified on this machine):
```
Get-CimInstance Win32_OperatingSystem       # FreePhysicalMemory (KB), TotalVisibleMemorySize (KB), LastBootUpTime
Get-CimInstance Win32_Processor             # Name, NumberOfCores=6, NumberOfLogicalProcessors=12, MaxClockSpeed=2208
Get-CimInstance Win32_VideoController       # Name, DriverVersion, AdapterRAM, Status
Get-CimInstance Win32_Battery               # Name, BatteryStatus, EstimatedChargeRemaining
Get-CimInstance Win32_LogicalDisk          # DeviceID, FreeSpace, Size, FileSystem
Get-CimInstance Win32_PhysicalMemory        # Capacity, Speed, ConfiguredClockSpeed
Get-CimInstance -Namespace root/wmi -ClassName MSAcpi_ThermalZoneTemperature   # 364 ms warm, 55 s cold
Get-WmiObject -Namespace root/wmi -Class AsusAtkWmi_WMNB                       # 411 ms — ~10x cheaper than CIM here
$w.DSTS([uint32]0x00110013)      # ASUS CPU fan  — direct method call, powershell.exe 5.1 ONLY
$w.DSTS([uint32]0x00110014)      # ASUS GPU fan
$w.DEVS([uint32]0x00110013, [uint32]0)   # DEVS takes (Device_ID, Reserved) -> out param `result`
Get-Counter -Counter '\Processor Information(_Total)\% Processor Time' -SampleInterval 1 -MaxSamples 2
Get-ItemProperty -LiteralPath 'HKLM:\...'
Get-Service -Name '<name>'
Get-Process -Id <pid>
Get-WinEvent -FilterHashtable @{ LogName='System'; Level=2 } -MaxEvents 20
Get-Volume | Select-Object DriveLetter, FileSystem, SizeRemaining, Size
Get-NetAdapter | Select-Object Name, Status, LinkSpeed
Get-NetRoute -DestinationPrefix '0.0.0.0/0'
Get-ScheduledTask | Where-Object State -eq 'Ready'
Get-ComputerInfo -Property OsBuildNumber, OsLastBootUpTime
```

**The one-JSON-document contract.** Every script Cipher writes must print **exactly one** JSON document on stdout (`ConvertTo-Json -Depth 6 -Compress`) and put every diagnostic on stderr, so the caller can parse stdout without heuristics. If a script produces two JSON documents, or a JSON document plus a stray progress record, the parser will fail — and a parser failure must be reported as `UNAVAILABLE`, never defaulted to a zero value.

**The ASUS `DSTS` contract (verified on this machine).** `AsusAtkWmi_WMNB` exposes `DSTS` (one `UInt32` in, out-parameter `device_status`) and `DEVS` (two `UInt32` in — `Device_ID`, `Reserved` — out-parameter `result`). The only path that returns a value is **Windows PowerShell 5.1** + `Get-WmiObject` + a **direct** method call with a UInt32 argument: `$w.DSTS([uint32]0x00110013)`. `Invoke-CimMethod` binds the method in *both* engines and returns `ReturnValue = True` with an **empty `device_status`** — a false success, not a working call. Device `0x00110013` = CPU fan, `0x00110014` = GPU fan; the reading is the **low 8 bits** of `device_status` (the upper bytes are constant flags). Temperature endpoints `0x00120094` / `0x00120097` return `0xFFFFFFFE` (unsupported) on this GL703GM. **Poll these endpoints at 30–60 s** — over-polling the embedded controller can hang it. See the `telemetry` manual for the full decoding and the tri-state contract.

**Measured engine costs (this machine).** `powershell.exe -NoProfile -NonInteractive -Command "exit 0"` = **235 ms**; `pwsh` = **1,335 ms**. `Get-CimInstance Win32_Processor` = 3,525 ms cold / 1,418 ms warm in 5.1, and **67,655 ms cold** / 7,296 ms warm in pwsh 7. A cold `root\wmi` CIM query cost **55,253 ms** before dropping to 364 ms. **Use `pwsh` for new work but keep CIM-heavy reads in 5.1, and never spawn a shell per field.**

Commands Cipher MUST NOT run: `Invoke-Expression`, `iex`, `Start-Process` with a downloaded payload, `Set-ExecutionPolicy`, `Add-Type` that compiles arbitrary C#, `Remove-Item -Recurse` outside Cipher's sandbox, `Set-MpPreference`, `netsh`/`New-NetFirewallRule` without explicit approval, `Set-ItemProperty` on `HKLM` (Tier 3), and any `Install-*`/`Update-*`/`Remove-*` cmdlet.

**OUTPUT** — scripts must print **exactly one JSON document** on stdout (`ConvertTo-Json -Depth 6 -Compress`) and put all diagnostics on stderr, so the caller can parse stdout without heuristics. **Trap (verified):** `pwsh` sets `[Console]::OutputEncoding` to `ibm437` when stdout is a pipe, so any non-ASCII in a JSON payload is mangled. Always set `[Console]::OutputEncoding = [System.Text.Encoding]::UTF8` as the first line of any script that emits JSON, and write to a file with `-Encoding utf8` if you prefer. **Trustworthy:** CIM property values that are documented as units (KB for `FreePhysicalMemory`, bytes for `AdapterRAM`, `EstimatedRunTime` is *not* trustworthy), `NumberOfCores`/`NumberOfLogicalProcessors`, `LastBootUpTime`, `Get-Counter` `CookedValue` from the **second** sample onward. **Noise:** `Win32_Processor.LoadPercentage` (measured 30 in `pwsh` and 42 in `powershell.exe` seconds apart while the real perf counter read 51.5 and 26.5 — it is unreliable on Windows; discard it). `Win32_Battery.EstimatedRunTime` returned `71582788` (meaningless). `Win32_VideoController.AdapterRAM` is capped at 4 GB by the WMI schema even for a 6 GB card.

**FAILURE MODES** —
- `The term 'Get-WmiClass' is not recognized` — verified on **both** 5.1 and 7.6.7 here. Use `Get-CimInstance -ClassName` instead.
- `Method invocation failed because [Deserialized.System.Management.ManagementObject#root\wmi\AsusAtkWmi_WMNB] does not contain a method named 'DSTS'` — this is the **pwsh 7** failure: `Get-WmiObject` there returns a *deserialized* object with no methods. Run that call under `powershell.exe` 5.1.
- `Invoke-CimMethod` on `DSTS` returns `ReturnValue = True` with an **empty** `device_status` in **both** engines (verified). This is the nastiest failure mode because it looks like success — treat an empty `device_status` as a failed read, never as 0.
- `Cannot convert argument "0", with value: "System.Object[]", for "DSTS" to type "System.UInt32"` — the argument was passed as a string/array. `DSTS` takes a single **UInt32**: `$w.DSTS([uint32]0x00110013)`.
- `Exception calling "InvokeMethod" with "2" argument(s): "Input string was not in a correct format."` — a hex string like `"0x00110013"` is not parseable as UInt32 by `ManagementObject.InvokeMethod`. Use the direct method call.
- `Method "WmiGet" not found` / `Invalid parameter "device_status"` — the CIM method is named `DSTS` and takes exactly one parameter, `Device_ID` (UInt32). Passing `WmiGet`, or adding `device_status`, is an error. `DEVS` is the one that takes two (`Device_ID`, `Reserved`).
- `Invalid namespace` — namespace casing/typo; the correct namespaces are `root/CIMV2` and `root/wmi`.
- `Get-Content : Access is denied` — the script is running unelevated over a protected path.
- `The script cannot be loaded because running scripts is disabled` — `-ExecutionPolicy` blocks `-File`; use `-EncodedCommand` instead of loosening the policy.
- Non-zero exit with **empty stdout** — the script wrote to stderr, or `ConvertTo-Json` emitted nothing because the pipeline was empty. Check `$ErrorActionPreference`; in a `SilentlyContinue` block an error can leave stdout empty while exit code stays 0.
- `Get-WinEvent` → `No events were found that match the specified selection criteria.` → the filter matched nothing. That is an **empty result**, not an error, and it must be reported as an empty list — never as "no errors occurred" (it only means no *matching* events).
- `Access to the path 'C:\…' is denied` / `Get-Process` returning no `Path` for some PIDs → the script is not elevated; system-owned processes hide their executable path.
- `The requested operation requires elevation` → the command needs an elevated token; do not silently retry elevated.
- A single read taking 30–70 s → a one-time WMI/CIM provider cold start (measured 55,253 ms for a cold `root\wmi` CIM query and 67,655 ms for a cold `pwsh` CIM query). Subsequent reads of the same class are sub-second. It is not a hang; budget for it once.

**DIAGNOSIS** — separate *engine* problems from *data* problems: run `['pwsh','-NoProfile','-NonInteractive','-Command','$PSVersionTable.PSEdition']` (a fixed, quote-free command) to confirm which engine answered. If a class returns zero instances in `pwsh` but works in 5.1, it is a namespace/permission issue, not a data issue. If `ConvertTo-Json` output is not parseable, it is the encoding trap or a stray progress record on stdout — check `[Console]::OutputEncoding` and ensure nothing else writes to stdout. If a WMI method call fails with "Invalid parameter", it is the method-name/parameter contract, not the device. **If a WMI method call succeeds but returns an empty value, it is a false success** (`Invoke-CimMethod` on `DSTS` does exactly this) — switch to the 5.1 `Get-WmiObject` + direct-call path before drawing any conclusion about the hardware. **If a single read takes 30–70 s, that is a one-time WMI/CIM provider cold start, not a hang** — the next read of the same class is sub-second.

**VERIFICATION** — do not trust a non-empty stdout. Re-parse stdout as JSON and assert the expected keys exist; assert `PSEdition` matches the engine you intended; assert that a "no data" result is reported as `{state: 'UNAVAILABLE', reason: …}` and **not** as an empty array, a `0`, or `null`. For any state change, re-read the state in a **separate** process and compare to the pre-change snapshot — a script that mutates and reports in the same run proves only that the script ran. For the ASUS WMI path specifically, a call that returns `ReturnValue = True` with an empty `device_status` is a **failed** read: assert the `device_status` field is non-empty and that its low byte is a plausible fan percentage, and confirm the value **moves** between two reads 30–60 s apart under a known load.

**ROLLBACK** — most read-only PowerShell usage needs no rollback. For changes: a registry write is reversible only if the prior value was exported first (`reg export <key> <file>`) — **without that export, a registry write is not reversible**. A service start/stop is reversible by re-starting the service if it was running. A `Set-MpPreference`/`netsh` change may not have a programmatic inverse — treat it as Tier 3. **Cannot be rolled back:** anything done through `iex`/`Invoke-Expression`, any `Add-Type` C# that touched the kernel, and any registry value that was overwritten without a prior export.

**AUTHORITY** —
- **TIER 0 OBSERVE** — `Get-CimInstance` (any class), `Get-Counter`, `Get-ItemProperty`, `Get-Service`, `Get-WinEvent`, `Get-Process`, `Get-Volume`, `Get-NetAdapter`, `Get-NetRoute`. Read-only. Note the `root/wmi` ASUS class is Tier 0 by *intent* only — never call `DEVS` on it.
- **TIER 1 ADVISE** — producing a script for the operator to run themselves, or recommending a service/registry change. Cipher writes the recommendation, the operator executes it.
- **TIER 2 REVERSIBLE CONTROL** — starting/stopping a non-critical service, mounting a filesystem, setting a per-user environment variable, `Set-ItemProperty` under `HKCU`, creating a scheduled task that Cipher owns. Needs a grant; capture the prior value first and implement the inverse before shipping.
- **TIER 3 PRIVILEGED/HIGH IMPACT** — `Set-ItemProperty` under `HKLM`, `Set-MpPreference`, `netsh`/`New-NetFirewallRule`, `Disable-WindowsOptionalFeature`, `Set-Service` on a system service, `Stop-Process` on a non-Cipher-owned process, anything requiring elevation. Explicit approval every time, explicit target, explicit expiry.
- **TIER 4 FORBIDDEN BY DEFAULT** — `Set-ExecutionPolicy` to Unrestricted, `Add-MpPreference` to disable protection, `Invoke-Expression` of operator-supplied text, `Enable-PSRemoting`/`New-PSSession` with persistent credentials, `Remove-Item -Recurse` outside Cipher's own sandbox, and any script that installs a kernel driver (e.g. a ring-0 hardware-monitoring driver) — that class of driver install is permanently forbidden by Cipher's posture. Blocked at the capability layer.
