---
name: telemetry
description: Windows hardware telemetry — use when Cipher must report what the machine is doing right now: CPU load, memory, disk, network rate, GPU state, thermals, fans, power plan, and events.
---

# Windows Hardware Telemetry

**TOOL** — a set of Windows built-ins, each with a different cost and a different truthfulness level:
- `typeperf.exe` — `C:\Windows\System32\typeperf.exe` — PDH performance counters (CPU, memory, disk, network). Output is **PDH-CSV 4.0**. **No version**; it is the OS build.
- `powershell.exe` — `C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe` — **Windows PowerShell 5.1.26100.8925** (`PSEdition=Desktop`). Use it for CIM/WMI and for the ASUS ACPI calls.
- `pwsh.exe` — `C:\Users\Grey_\AppData\Local\Microsoft\WindowsApps\Microsoft.PowerShell_8wekyb3d8bbwe\pwsh.exe` — **PowerShell 7.6.7** (`PSEdition=Core`).
- `nvidia-smi.exe` — `C:\Program Files\NVIDIA Corporation\NVSMI\nvidia-smi.exe` — **PRESENT BUT BROKEN**: every invocation prints `Failed to initialize NVML: Unknown Error` and exits **255** (WDDM). GPU telemetry via NVML is **UNSUPPORTED**, never zero.
- `powercfg.exe` — `C:\Windows\System32\powercfg.exe`; `wevtutil.exe` — `C:\Windows\System32\wevtutil.exe`; `reg.exe` — `C:\Windows\System32\reg.exe`.
- `wmic` is **NOT installed** on this machine. Never write a `wmic` recipe.
- `C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\MSBuild\Current\Bin\MSBuild.exe` is unrelated to telemetry.

**THE TRI-STATE RULE (non-negotiable).** Every reading Cipher publishes must be an object, never a bare number:
`{ state: 'VALUE', value: <number>, unit: '<unit>', source: '<tool>:<counter>', at: <epoch_ms> }`
`{ state: 'UNAVAILABLE', reason: '<why the read failed>' }`
`{ state: 'UNSUPPORTED', reason: '<this hardware/OS cannot report it>' }`
`{ state: 'STALE', reason: '<the reading is older than its freshness budget>', age_ms: <n> }`
A bare `0` is a **claim** that the value is zero. A bare `null` coerced to `0` is a **lie**. A missing sensor must be `UNSUPPORTED`; a failed read must be `UNAVAILABLE`; a stale cached number must be `STALE`. **Absence of a sensor is not the absence of the phenomenon** — a machine with no CPU-temperature sensor is not a cold machine, and `nvidia-smi` failing is not an idle GPU.

**USE WHEN** — the operator asks what the machine is doing now (load, memory pressure, disk activity, network rate), what state the battery and power plan are in, whether the fans are spinning, or what happened recently in the Event Log. Also as the evidence layer under any claim like "it is slow", "it is overheating", "the network is down".

**DO NOT USE WHEN** — the operator wants the **CPU package temperature** — it is **not readable** on this machine (see FAILURE MODES); say UNSUPPORTED rather than substituting the motherboard thermal zone. Do not use `Win32_Processor.LoadPercentage` — it is unreliable on Windows; use the perf counter. Do not use `os.loadavg()` — on Windows it always returns `[0,0,0]` (verified) and is meaningless. Do not use `nvidia-smi` for GPU load/VRAM/temperature — NVML does not initialise, so **no** GPU number is available from that route. Do not use the ASUS `DSTS` fan reading as a **temperature** — it is a fan duty, not degrees. Do not use telemetry as a substitute for a **model-driven** measurement (benchmark, profiling) — counters describe the OS's view, not the workload's.

**INPUTS** — a **counter path** (for `typeperf`), a **CIM/WMI namespace and class** (for PowerShell), an **event log name** (for `wevtutil`), a **registry path and value name** (for `reg`), a **drive root** (for disk space), and the **freshness budget** in milliseconds for each reading.

**SAFE COMMANDS / INTERFACE** — argv vectors only:

```
['typeperf', '\\Processor Information(_Total)\\% Processor Time', '-sc', '2', '-si', '1']
['typeperf', '\\Memory\\Available MBytes', '\\Memory\\% Committed Bytes In Use', '-sc', '2', '-si', '1']
['typeperf', '\\Network Interface(*)\\Bytes Total/sec', '-sc', '2', '-si', '1']
['typeperf', '\\PhysicalDisk(_Total)\\% Disk Time', '-sc', '2', '-si', '1']
['powershell.exe', '-NoProfile', '-NonInteractive', '-EncodedCommand', '<base64-utf16le>']
['pwsh', '-NoProfile', '-NonInteractive', '-EncodedCommand', '<base64-utf16le>']
['nvidia-smi', '--query-gpu=name,driver_version,utilization.gpu,memory.used,temperature.gpu', '--format=csv,noheader']
['powercfg', '/getactivescheme']
['powercfg', '/list']
['powercfg', '/availablesleepstates']
['powercfg', '/requests']
['wevtutil', 'el']
['wevtutil', 'qe', 'System', '/c:5', '/rd:true', '/f:text']
['reg', 'query', 'HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion', '/v', 'DisplayVersion']
```

Disk free space needs **no process at all**: `fs.promises.statfs('E:/')` in pure Node (async only — use `bavail`, **not** `bfree`; `bfree` counts blocks reserved for root and overstates what an unprivileged process may write). Verified on `E:/`: `bsize=4096, blocks=214565375, bavail=9519506` → ~36.3 GiB available.

**POLLING COST (measured on this machine today — this drives the architecture).** One `powershell.exe` spawn costs **235 ms before any query runs**; the query itself dominates.
| Read | Cold (first ever) | Warm | Notes |
|---|---|---|---|
| `typeperf … -sc 2 -si 1` | 2,715 ms | 2,499 ms | earlier sessions measured up to **10 s** cold; the PDH provider pays a one-time init |
| `powershell.exe -NoProfile -NonInteractive -Command "exit 0"` | 235 ms | — | process spawn only, no query |
| `pwsh -NoProfile -NonInteractive -Command "exit 0"` | 1,335 ms | — | **pwsh is 5× slower to spawn than 5.1 here** |
| `powershell.exe` + `Get-CimInstance Win32_Processor` | 3,525 ms | 1,418 ms | |
| `pwsh` + `Get-CimInstance Win32_Processor` | **67,655 ms** | 7,296 ms | pwsh's CIM stack is pathological on this box — do not use it in a hot path |
| `powershell.exe` + `Get-CimInstance -Namespace root/wmi MSAcpi_ThermalZoneTemperature` | **55,253 ms** | 364 ms | the WMI provider cold-start is a one-time ~55 s hit |
| `powershell.exe` + `Get-CimInstance -Namespace root/wmi AsusAtkWmi_WMNB` | 4,064 ms | — | |
| `powershell.exe` + `Get-WmiObject -Namespace root/wmi AsusAtkWmi_WMNB` | **411 ms** | — | **legacy `Get-WmiObject` is ~10× cheaper than CIM for the same class** |
| `powershell.exe` + ASUS `DSTS` call (two endpoints) | 2,116–2,884 ms total | — | includes the WMI object creation |
| `wevtutil qe System /c:1 /rd:true /f:text` | 72 ms | — | cheap, no PowerShell needed |
| `reg query … /v DisplayVersion` | 24 ms | — | cheapest read in the set |
| `nvidia-smi --query-gpu=…` | 43 ms | — | fails instantly, exit 255 |
| `fs.promises.statfs()` in Node | ~0 ms | — | in-process, no spawn |

**Architecture consequence: use a long-lived helper, never a per-request spawn.** A PowerShell script that reads every counter in one process costs one spawn, not eight. A `typeperf` loop (`-si 1` with a long `-sc`) keeps the PDH provider warm. Poll the ASUS ACPI endpoints at **30–60 s** — polling the embedded controller too often can **hang the EC** and freeze the machine. Never poll them at 1 s.

**OUTPUT** — `typeperf` prints **PDH-CSV 4.0** (verified):
```
"(PDH-CSV 4.0)","\\NEURO-MIRROR\Processor Information(_Total)\% Processor Time","\\NEURO-MIRROR\Memory\Available MBytes"
"10/22/2026 00:39:53.222","14.007798","3501.000000"
"10/22/2026 00:39:54.227","10.166995","3503.000000"
Exiting, please wait...
The command completed successfully.
```
The header row is the **counter set actually used** (it can be **shorter than what was requested** — see FAILURE MODES). Each data row is a local timestamp followed by the values, in header order. **Trustworthy:** the values from the **second and later** samples (rate counters need one warm-up interval); `\\Memory\\Available MBytes`; `\\Memory\\% Committed Bytes In Use`; `\\PhysicalDisk(_Total)\\% Disk Time`; `\\Network Interface(*)\\Bytes Total/sec` per instance. **Noise:** the `Exiting, please wait...` and `The command completed successfully.` trailer, the `"(PDH-CSV 4.0)"` tag, the machine name prefix `\\NEURO-MIRROR\`, and the **first sample of any rate counter**. `powercfg /list` / `/getactivescheme` return a scheme GUID + name (`381b4222-f694-41f0-9685-ff5bb260df2e (Balanced)` is active; `ce199604-67b8-4ffc-9704-89139d93722e (High performance)` is the alternative). `wevtutil el` lists **1,257** log names. `reg query` prints `DisplayVersion    REG_SZ    25H2` — parse the third column, not the whole line.

**FAILURE MODES** —
- `nvidia-smi` → stderr `Failed to initialize NVML: Unknown Error`, exit **255**. This is **UNSUPPORTED**, not zero.
- `Win32_Processor.LoadPercentage` → present but unreliable on Windows (measured **23** here while the perf counter read 51.5 and 26.5 seconds apart; earlier sessions saw 30 and 42). Never publish it.
- `MSAcpi_ThermalZoneTemperature` → returns `CurrentTemperature` in **tenths of Kelvin** (measured **3292** → 329.2 K → **56.05 °C**). This is a **motherboard ACPI thermal zone**, *not* the CPU package. Report it as `motherboard_thermal_zone_c`, never as `cpu_temp_c`.
- **CPU package temperature is not available read-only here.** The ASUS temperature endpoints `0x00120094` (CPU) and `0x00120097` (GPU) both return `device_status = 0xFFFFFFFE` (4294967294) = unsupported on this GL703GM.
- ASUS **fan** endpoints: `DSTS` on device `0x00110013` = CPU fan, `0x00110014` = GPU fan. The live reading is the **low 8 bits** of the `device_status` out-parameter; the upper bytes are constant flags (bit 16 set, bits 8–15 zero) — measured raw `0x00010020`–`0x00010026` (CPU) and `0x0001001E` / `0x00010036` (GPU). Every other probed device ID returned either `0xFFFFFFFE` or `0`.
- `Invoke-CimMethod -MethodName DSTS` returns `ReturnValue = True` with an **empty** `device_status` — a **false success**. `Get-CimInstance` cannot bind the method at all in pwsh 7. Only the legacy path works: `powershell.exe` + `Get-WmiObject -Namespace root/wmi -Class AsusAtkWmi_WMNB` + a **direct** method call `$w.DSTS([uint32]0x00110013)`. Passing a string arg list fails with `Invalid parameter "`.
- `typeperf` with an invalid counter → `Error: No valid counters.` and exit **-268435454** (0xF0000002).
- `typeperf` with a counter that needs an instance, e.g. `\Network Interface\Bytes Total/sec` → **silently dropped**: the header row comes back with **fewer** counters than requested and the exit code is still 0. Use `\Network Interface(*)\Bytes Total/sec`, which expands to one column per NIC (here: `Realtek PCIe GBE Family Controller`, `Intel[R] Wireless-AC 9560 160MHz`).
- `wevtutil el System` → `Too many arguments are specified.` + `The parameter is incorrect.` (`el` takes **no** log argument; `wevtutil el` alone lists all logs).
- `wevtutil qe <log>` on a channel that does not exist → `The specified channel could not be found.`
- `reg query` on a missing key → `ERROR: The system was unable to find the specified registry key or value.` (exit 1).
- A PowerShell script that dies before `ConvertTo-Json` → **empty stdout with exit 0**. Check stderr.
- `powershell.exe -EncodedCommand` emits a **CLIXML progress stream on stderr** (`Preparing modules for first use`) — noise that will corrupt stderr parsing.

**DIAGNOSIS** — **KNOWN TRAPS**
| Trap | How it presents | The correct response |
|---|---|---|
| Missing sensor read as zero | a "0 °C CPU" or "0 % GPU load" | `UNSUPPORTED` with the endpoint and the reason |
| Broken tool read as zero | `nvidia-smi` exit 255 | `UNSUPPORTED` (NVML/WDDM), not zero |
| Failed read as zero | empty stdout, exit 0 | `UNAVAILABLE` with the stderr excerpt |
| Cached read republished | value identical across polls | `STALE` + `age_ms`; re-read or mark stale |
| Rate counter's first sample | a 0 or a spike on the first row | discard it; use sample 2+ |
| Wrong namespace | class returns 0 instances | check namespace casing (`root/CIMV2`, `root/wmi`) and engine |
| Schema-capped field | `Win32_VideoController.AdapterRAM` = 4 GB on a 6 GB card | the WMI schema caps it — do not report it as VRAM |
| Free-space miscount | using `bfree` | use `bavail` (unprivileged-writable blocks) |
| WMI cold start mistaken for a hang | a single 55 s or 68 s read | it is a one-time provider init — subsequent reads are sub-second |
| EC over-polling | the machine freezes / inputs lag | back off to 30–60 s; stop polling the ASUS endpoints |
| Counter silently dropped | header row shorter than requested | use `(*)` instantiation; always diff the header against the request |
| Locale/encoding | non-ASCII mangled in JSON | set `[Console]::OutputEncoding = [System.Text.Encoding]::UTF8` first |

Distinguishing causes from each other: *sensor absent* → the endpoint returns a fixed unsupported sentinel (`0xFFFFFFFE`) on every attempt; *tool broken* → the process exits non-zero with a fixed stderr string (`Failed to initialize NVML`); *read failed* → the process exits 0 but the payload is empty; *genuinely zero* → the process exits 0 and the payload contains a real `0` that tracks the workload (a 0 % CPU counter while a known busy loop runs is a **measurement** problem, not a real zero). Test that last case explicitly: load the machine and confirm the counter moves.

**VERIFICATION** — every reading is proven by cross-checking, not by exit code:
1. **Parse** the payload (JSON for PowerShell/ffprobe, PDH-CSV for typeperf) and assert the expected keys exist. An unparseable payload is `UNAVAILABLE`, never a default value.
2. **Cross-check against a second source** where one exists: `Get-CimInstance Win32_Processor` cores/logical count against the registry; `powercfg /getactivescheme` against `powercfg /list`'s `*` marker; the `typeperf` CPU counter against the ASUS CPU-fan reading (CPU load and CPU fan should move together over a 30–60 s window — this is also the correct way to prove the fan decoding is a percentage).
3. **Prove freshness**: the payload's timestamp must be within the freshness budget; otherwise mark `STALE`.
4. **Prove the counter is live**: take two samples ≥1 interval apart and require the values to differ for a counter that *should* move under load. A constant value across a known load is a broken read.
5. **Prove absence honestly**: for a sensor that genuinely does not exist, verify the unsupported sentinel **twice**, 30 s apart, before publishing `UNSUPPORTED` — one bad read is `UNAVAILABLE`, two consistent unsupported sentinels are `UNSUPPORTED`.

**ROLLBACK** — read-only telemetry needs no rollback. Any change it *suggests* (a power plan switch, a counter reset) has its own contract: `powercfg /setactive <guid>` is reversible by capturing the previous GUID first and re-running `/setactive` with it; `powercfg /requests` and `/availablesleepstates` are read-only. **Cannot be rolled back:** `powercfg /hibernate on|off` (changes the disk's hiberfil and the firmware's sleep support), `powercfg /setdcvalueindex`/`/setacvalueindex` (hidden power-plan settings are not fully restored by switching back to another plan — the *active* plan's own values must be captured first), a `powercfg /energy` report (it runs a 60 s trace and writes a file), and `wevtutil cl` (clearing a log **destroys the event history permanently** — never do it as telemetry). Polling the ASUS WMI endpoint too aggressively can leave the embedded controller wedged; that state is **not** recoverable by Cipher — it clears with a full EC reset (power cycle), which is an operator action.

**AUTHORITY** —
- **TIER 0 OBSERVE** — every `typeperf` counter read, every `Get-CimInstance` / `Get-WmiObject` read, `nvidia-smi` (which fails and is reported as UNSUPPORTED), `powercfg /list|/getactivescheme|/availablesleepstates|/requests`, `wevtutil el|qe`, `reg query`, `fs.promises.statfs()`. Read-only: none of these changes machine state. The ASUS `DSTS` fan read is Tier 0 **by intent** — it only *reads* a sensor.
- **TIER 1 ADVISE** — reporting the readings, naming the likely bottleneck, recommending a counter to watch next, recommending a power plan. Cipher recommends; the operator decides.
- **TIER 2 REVERSIBLE CONTROL** — starting a long-lived polling helper that writes samples into Cipher's sandbox (rollback = stop the helper and delete the file); `powercfg /setactive` back to the captured previous scheme GUID; `wevtutil` export of a log to a file. Requires a grant.
- **TIER 3 PRIVILEGED/HIGH IMPACT** — `powercfg /setactive` to a *different* scheme, `powercfg /hibernate`, `powercfg /setacvalueindex`/`/setdcvalueindex`, changing the processor power policy, any `reg` **write**, `wevtutil cl` (clearing a log), `wevtutil sl` (log configuration), and any driver or firmware-level sensor access. Explicit approval every time, explicit target, explicit expiry.
- **TIER 4 FORBIDDEN BY DEFAULT** — writing a **kernel-mode hardware-monitoring driver** to obtain the CPU package temperature (permanently forbidden by Cipher's posture — a ring-0 driver for a sensor is not an acceptable trade), `wevtutil cl` used as a "reset", `reg` writes to `HKLM` driver or security keys, any telemetry egress to the network, and inventing a reading for a sensor that does not exist (a fabricated number is a Tier 4 violation regardless of the tool involved). Blocked at the capability layer, not merely hidden from the operator.
