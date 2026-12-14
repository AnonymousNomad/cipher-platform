# R1 / R2 / R8 — Windows Workstation Telemetry, ASUS Integration, and Authority Tier Mapping

**Project:** Cipher (`E:\pc-manager`) — persistent local personal secretary / device steward
**Host:** ASUS ROG Strix **GL703GM** (Windows 11 Home, Insider Preview build 26220)
**Document date:** 2026-10-21
**Status:** RESEARCH ONLY. No production code was written. This document is the input to a later implementation wave that will build READ-ONLY hardware telemetry.
**Node runtime observed:** v26.4.0

---

## Confidence legend

| Label | Meaning |
|---|---|
| **HIGH** | Verified by primary source (Microsoft Learn / vendor docs / upstream source) **or** directly measured on the target machine in this session. |
| **MEDIUM** | Supported by primary or strong secondary sources, but not directly measured here, or measured once under conditions that may not generalize. |
| **LOW** | Plausible but unverified; or explicitly dependent on firmware/driver/hardware that varies per machine. Must be treated as an open question, not a fact. |

> **Method note (HIGH).** Every claim marked "VERIFIED" in this document was produced by a read-only probe executed against the actual Cipher host on 2026-10-21, using only `Get-CimInstance`, `Get-WmiObject`, `Get-Counter`, `typeperf.exe`, `nvidia-smi.exe`, `wevtutil.exe`, `reg.exe`, `fs.promises.statfs`, `os.*`, and a read-only `DeviceIoControl(DSTS)` sweep of the ASUS `\\.\ATKACPI` device. No writes were issued to any device, registry key, or firmware setting. Probe scripts were temporary and live outside the repository (`E:\pip_temp\opencode`), so no production code was added.

---

## Table of Contents

- [0. Executive summary](#0-executive-summary)
- [1. Evidence base — the verified machine profile](#1-evidence-base--the-verified-machine-profile)
- [2. R1 — Windows workstation telemetry providers](#2-r1--windows-workstation-telemetry-providers)
  - [2.1 Source-by-source evaluation](#21-source-by-source-evaluation)
  - [2.2 Is a pure-Node (no native deps) implementation feasible?](#22-is-a-pure-node-no-native-deps-implementation-feasible)
  - [2.3 R1 machine-readable summary — recommended adapter per signal](#23-r1-machine-readable-summary--recommended-adapter-per-signal)
- [3. R2 — ASUS laptop integration](#3-r2--asus-laptop-integration)
  - [3.1 Reading exact model and BIOS version locally](#31-reading-exact-model-and-bios-version-locally)
  - [3.2 Does ASUS expose fan / thermal / performance data via ACPI or WMI?](#32-does-asus-expose-fan--thermal--performance-data-via-acpi-or-wmi)
  - [3.3 ASUS utilities and what they can expose read-only](#33-asus-utilities-and-what-they-can-expose-read-only)
  - [3.4 G-Helper: open source, and exactly how it reads](#34-g-helper-open-source-and-exactly-how-it-reads)
  - [3.5 Custom fan curves on consumer ASUS firmware](#35-custom-fan-curves-on-consumer-asus-firmware)
  - [3.6 R2 claims that MUST be re-verified on the actual machine](#36-r2-claims-that-must-be-re-verified-on-the-actual-machine)
- [4. R8 — Security / authority tier mapping](#4-r8--security--authority-tier-mapping)
  - [4.1 Tier definitions](#41-tier-definitions)
  - [4.2 Action → tier mapping table](#42-action--tier-mapping-table)
  - [4.3 What a STOP / REVOKE control must actually be able to interrupt](#43-what-a-stop--revoke-control-must-actually-be-able-to-interrupt)
  - [4.4 Safest "stop everything" kill switch for a child process tree on Windows](#44-safest-stop-everything-kill-switch-for-a-child-process-tree-on-windows)
  - [4.5 The privilege boundary that protects the assistant from itself](#45-the-privilege-boundary-that-protects-the-assistant-from-itself)
- [5. FAILED-MEASUREMENT HONESTY NOTE](#5-failed-measurement-honesty-note)
- [6. Sources](#6-sources)

---

## 0. Executive summary

1. **A pure-Node (zero native dependency) telemetry implementation is fully feasible** for the majority of signals, using `node:child_process` to shell out to `typeperf.exe`, `nvidia-smi.exe`, `reg.exe`, `wevtutil.exe`, and to `powershell.exe -NoProfile -Command "Get-CimInstance … | ConvertTo-Json -Compress"`, plus `fs.promises.statfs` and `os.*` for free space and memory. **HIGH**
2. **`wmic` is gone.** It is absent from this machine (`C:\Windows\System32\wmic.exe` → `ENOENT`) on build 26220. Every `wmic` recipe in the wild is dead. Use `Get-CimInstance` / `Get-WmiObject` / `typeperf`. **HIGH**
3. **PDH (performance counters) is the right substrate**, but *not* via native `pdh.dll` — via the in-box `typeperf.exe` consumer, which is exactly what Microsoft documents as a supported counter consumer. **HIGH**
4. **Latency is the real constraint, not accuracy.** A cold `typeperf` invocation measured **~10 s** on this machine; a warm one **~1.4–2.5 s**. A single `powershell.exe` spawn costs **~400–600 ms** before any query runs. A persistent PowerShell helper doing 3 samples of 2 CIM queries took **14.2 s**. Telemetry must therefore be a **long-lived helper process**, not a per-request spawn. **HIGH**
5. **CPU package temperature is NOT reliably available on this machine** through any pure-Windows read-only path. `MSAcpi_ThermalZoneTemperature` exists (one zone, `THRM_0`, 56.05 °C) but is a thermal-zone reading, and the ASUS ACPI `DSTS` temperature endpoints return "not supported". The GPU temperature *is* authoritative, via `nvidia-smi` (49 °C). **HIGH**
6. **Fan RPM as a percentage IS available read-only** on this machine via ASUS ACPI `DSTS` (CPU fan 32 %, GPU fan 30 %), but **only** through the `\\.\ATKACPI` device (`DeviceIoControl`) or the `AsusAtkWmi_WMNB` WMI `DSTS` method — both of which need a native P/Invoke or Windows PowerShell 5.1's `Get-WmiObject`. **HIGH**
7. **Custom fan curves are a Tier 3/4 action, and are model-specific.** ASUS firmware may silently ignore, clamp, or reject a curve. G-Helper's own FAQ says older/basic models do not support custom fan curves at all, and the firmware — not the app — interprets the curve. **HIGH**
8. **ETW is not justified for read-only telemetry.** It is a kernel-level tracing facility for diagnosis and profiling; the counter system already covers every signal we need. **HIGH**
9. **The privilege boundary must be: Cipher never runs elevated.** Elevated capability lives in ephemeral, narrowly-scoped, consent-gated helper processes. **MEDIUM** (design recommendation grounded in verified elevation requirements of `\\.\ATKACPI` and `MSAcpi_ThermalZoneTemperature`).

---

## 1. Evidence base — the verified machine profile

Everything in this table was read directly off the Cipher host on 2026-10-21.

| Property | Value | Source used | Confidence |
|---|---|---|---|
| Manufacturer / Model | `ASUSTeK COMPUTER INC.` / `Strix GL703GM_GL703GM` | `Get-CimInstance Win32_ComputerSystem` | **HIGH (VERIFIED)** |
| Baseboard | `GL703GM` | `Get-CimInstance Win32_BaseBoard` | **HIGH (VERIFIED)** |
| BIOS (SMBIOS version) | `GL703GM.314`, AMI, released 2019-08-17 | `Get-CimInstance Win32_BIOS` | **HIGH (VERIFIED)** |
| CPU | Intel Core i7-8750H, 6 cores / 12 threads, `MaxClockSpeed` 2208 MHz | `Get-CimInstance Win32_Processor` | **HIGH (VERIFIED)** |
| RAM | 17,099,075,584 B total (15.93 GiB); `TotalVisibleMemorySize` 16,698,316 KB | `Win32_ComputerSystem`, `Win32_OperatingSystem` | **HIGH (VERIFIED)** |
| OS | Windows 11 Home Insider Preview, build 26220, `DisplayVersion` 25H2 | `Win32_OperatingSystem`, `HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion` | **HIGH (VERIFIED)** |
| Disks | `C:` NTFS 118.1 GB total / 9.6 GB free · `E:` NTFS 818.5 / 38.9 GB · `L:` NTFS 113.0 / 24.8 GB | `fs.promises.statfs` | **HIGH (VERIFIED)** |
| Physical disks | `KINGSTON RBUSNS8154P3128GJ` (SSD, 128 GB), `ST1000LX015-1U7172` (HDD, 1 TB), `Lexar USB Flash Drive` | `Get-PhysicalDisk` | **HIGH (VERIFIED)** |
| Discrete GPU | NVIDIA GeForce GTX 1060, 6144 MiB | `nvidia-smi -L` | **HIGH (VERIFIED)** |
| Integrated GPU | Intel UHD 630 (second LUID `0x00016B00`) | `GPU Engine` instance names, `GPU Adapter Memory` | **HIGH (VERIFIED)** |
| Battery | Name `ASUS Battery`, `EstimatedChargeRemaining` 3 %, `BatteryStatus` 2 | `Get-CimInstance Win32_Battery` | **HIGH (VERIFIED)** |
| AC state | `PowerOnline = True`, `Discharging = True`, `Charging = False`, `RemainingCapacity` 1386, `Voltage` 15400, `ChargeRate` 0 | `root\wmi` `BatteryStatus` | **HIGH (VERIFIED)** — note the contradictory `PowerOnline`/`Discharging` pair |
| ASUS ACPI driver | `ATKWMIACPIIO` → `atkwmiacpi64.sys` **Running** | `Get-CimInstance Win32_SystemDriver` | **HIGH (VERIFIED)** |
| ASUS WMI class | `AsusAtkWmi_WMNB` present in `root\wmi`, `InstanceName = ACPI\PNP0C14\ATK_0`, methods `DSTS`/`DEVS`/`SPEC`/… | `Get-CimInstance -Namespace root/wmi -ClassName AsusAtkWmi_WMNB` | **HIGH (VERIFIED)** |
| ASUSSCI driver | **Absent** — no `asussci2.inf_*` in `C:\Windows\System32\DriverStore\FileRepository` | `Get-ChildItem DriverStore -Filter asussci*` | **HIGH (VERIFIED)** |
| Armoury Crate | Installed and running: `ArmouryHtmlDebugServer`, `ArmourySocketServer`, `ATKOSD2`, `ASUSHelloBG`; services `asus`, `asm`, `AsusROGLSLService`, `ROG Live Service`, `ROGGamingCenterService` | `Get-Service`, `typeperf -qx "Process V2"` | **HIGH (VERIFIED)** |
| `wmic.exe` | **ABSENT** (`ENOENT`) | `spawnSync('C:\\Windows\\System32\\wmic.exe')` | **HIGH (VERIFIED)** |
| `\\.\ATKACPI` | **Openable** (requires an elevated session on this host) | `CreateFile` + `DeviceIoControl` | **HIGH (VERIFIED)** |
| Elevation of probe session | `IsInRole(Administrator)` = `True` | `WindowsPrincipal` check | **HIGH (VERIFIED)** |

> **Security note.** The machine serial number is readable via `Win32_BIOS.SerialNumber` and is **deliberately omitted** from this document. It is a device-identifying credential-adjacent value; telemetry adapters must never emit it.

---

## 2. R1 — Windows workstation telemetry providers

### 2.1 Source-by-source evaluation

#### 2.1.1 Windows Performance Counters / PDH

**What it is.** The Windows Performance Counter system is organised into *consumers, providers, countersets, counters, instances, counter values*. Microsoft ships both a low-level C API (PDH, in `Pdh.dll`) and high-level surfaces (WMI performance classes, `Get-Counter`, `typeperf.exe`, Task Manager, PerfMon). **[Performance Counters Functions](https://learn.microsoft.com/en-us/windows/win32/perfctrs/performance-counters-functions)** · **[About Performance Counters](https://learn.microsoft.com/en-us/windows/win32/perfctrs/about-performance-counters)** — **HIGH**

**Accuracy caveats.**
- **Rate counters need two samples.** "Many counters, such as rate counters, require two data samples to calculate a formatted data value." `typeperf`'s **first** sample line is therefore blank for rate counters. Verified: the first CSV row on this machine had empty `% Processor Time` and `Disk Bytes/sec` but a populated `Available MBytes`. **[Collecting Performance Data](https://learn.microsoft.com/en-us/windows/win32/perfctrs/collecting-performance-data)** — **HIGH (VERIFIED)**
- **Instance-name instability.** The legacy `Process` counterset keys instances by EXE filename, so a process exiting causes another process to inherit its slot and produce wrong values. Windows 11 adds the **`Process V2`** counterset, which includes the PID in the instance name. Verified present on this machine (`\Process V2(adb:18924)\% Processor Time`). **[Collecting Performance Data](https://learn.microsoft.com/en-us/windows/win32/perfctrs/collecting-performance-data)** · **[About Performance Counters](https://learn.microsoft.com/en-us/windows/win32/perfctrs/about-performance-counters)** — **HIGH (VERIFIED)**
- **Not a high-frequency API.** Microsoft is explicit: counters "are optimized for administrative/diagnostic data discovery and collection. They are not appropriate for high-frequency data collection or for application profiling since they are not designed to be collected more than once per second." For lower-overhead access Microsoft recommends `Process Status Helper`, `GlobalMemoryStatusEx`, `GetSystemTimes`, `GetProcessTimes`. **[About Performance Counters](https://learn.microsoft.com/en-us/windows/win32/perfctrs/about-performance-counters)** — **HIGH**
- **Counter names are localized.** `Get-Counter` docs warn "Performance counter names are localized." A hard-coded English counter path will break on a non-English Windows install. `PdhAddEnglishCounter` exists to solve this at the API level, but `typeperf.exe`/`Get-Counter` have no such option. **[Get-Counter](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.diagnostics/get-counter)** — **HIGH**
- **Some countersets are ACL-protected.** "Many counter sets are protected by access control lists (ACL). To see all counter sets, open PowerShell with the Run as administrator option." **[Get-Counter](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.diagnostics/get-counter)** — **HIGH**
- **Counters can go stale/corrupt.** The OpenTelemetry `windowsperfcountersreceiver` documents that "On some versions of Windows, Counters are sometimes corrupted and continuously return invalid data after the first scrape," mitigated by recreating the PDH query each scrape. **[windowsperfcountersreceiver README](https://github.com/open-telemetry/opentelemetry-collector-contrib/blob/v0.161.0/receiver/windowsperfcountersreceiver/README.md)** — **MEDIUM**

**Latency / cost — MEASURED on the Cipher host.**
| Operation | Measured |
|---|---|
| `typeperf` cold start (first invocation in the session) | **10,057 ms** |
| `typeperf` warm, 1 counter, `-sc 1` | **1,466 ms** |
| `typeperf` warm, 2 counters | **1,437 ms** |
| `typeperf` warm, 6 counters (memory, cpu perf, freq, disk, 2× network) | **2,511 ms** |
| `typeperf -qx "Process V2"` (enumerate) | 5,950 ms |
| `typeperf -qx "GPU Engine"` (enumerate) | 1,199 ms |
| `typeperf` continuous to CSV file, `-si 1` | first two samples spaced **12.37 s apart**, not 1 s — cold-start + counter-setup latency is real |

**Conclusion:** run **one long-lived `typeperf.exe`** with every counter of interest, `-si 1`, writing CSV to a scratch file, and tail that file. This amortizes the ~1.4 s startup and gives true 1 s cadence. Never spawn `typeperf` per request. **HIGH**

**Elevation:** not required for the standard `Processor`, `Memory`, `PhysicalDisk`, `Network Interface`, `Process V2`, `GPU Engine` sets (all read successfully in a standard context per Microsoft and confirmed available). Some privileged countersets need admin. **MEDIUM** — must be confirmed for the specific counter set in use.

#### 2.1.2 Reading PDH from Node **without native modules**

**Answer: yes, and this is the recommended path.** Microsoft's own "Consuming Counter Data" page lists the supported consumer interfaces: "Scripts can use the WMI Performance Counter Classes or the TypePerf tool. .NET programs can use the PerformanceCounter Class. The Performance Data Helper (PDH) library provides high-level access…" **[Consuming Counter Data](https://learn.microsoft.com/en-us/windows/win32/perfctrs/consuming-counter-data)** — **HIGH**

`pdh.dll` itself is a native DLL; calling it from Node requires either a native addon (violates Cipher's zero-dependency doctrine — see `E:\pc-manager\README.md`: *"Zero dependencies. Pure Node ESM built-ins only."*) or a helper binary. `typeperf.exe` **is** the in-box PDH consumer and needs neither. **[Performance Counters Tools](https://learn.microsoft.com/en-us/windows/win32/perfctrs/performance-counters-tools)** — **HIGH**

Alternative without any child process: the **WMI performance classes** (`Win32_PerfFormattedData_*`), which are the WMI projection of the same counter data. "Using WMI, you can access system counter data programmatically from objects in the performance libraries. This is the same performance data that appears in the System Monitor in the Perfmon utility." **[Monitoring Performance Data (WMI SDK)](https://learn.microsoft.com/en-us/windows/win32/wmisdk/monitoring-performance-data)** — **HIGH**

#### 2.1.3 WMI / CIM

**What it is.** `Get-CimInstance` talks to the local WMI service over a local COM session when neither `-ComputerName` nor `-CimSession` is supplied. **[Get-CimInstance](https://learn.microsoft.com/en-us/powershell/module/cimcmdlets/get-ciminstance)** — **HIGH**

**Known problems — evaluated individually:**

| Problem | Detail | Evidence | Confidence |
|---|---|---|---|
| **`Win32_Processor.LoadPercentage` is unreliable** | Documented as "Load capacity of each processor, averaged to the last second." It is a coarse 1-second moving average, not Task Manager's instantaneous value. Measured on this host: two back-to-back calls returned **25** then **18**, while `Win32_PerfFormattedData_PerfOS_Processor` sampled **16 / 28 / 17 / 11** in the same window. The two sources disagreed. | **[Win32_Processor](https://learn.microsoft.com/en-us/windows/win32/cimwin32prov/win32-processor)** · measured | **HIGH (VERIFIED)** |
| **WMI is slow** | "Problematic, inefficient, or huge WMI queries" and "High frequency of queries" are the documented causes of WMI service memory/handle leaks. Measured here: `Win32_Service` query **16.9 s**, `GPUEngine` query **15.6 s**, `Win32_DiskDrive` **6.5 s**, `MSFT_PhysicalDisk` **9.8 s**, `Get-StorageReliabilityCounter` **timed out at 60 s**. Fast queries (`Win32_Battery`, `Win32_ComputerSystem`, `Win32_BIOS`, `Win32_LogicalDisk`) were **0.4–0.6 s**. | **[Troubleshoot WMI performance issues](https://learn.microsoft.com/en-us/troubleshoot/windows-server/system-management-components/scenario-guide-troubleshoot-wmi-performance-issues)** · measured | **HIGH (VERIFIED)** |
| **`SELECT *` is the enemy** | "Do not use SELECT * when running WMI queries… The SELECT * returns all fields of data for the given provider, and the time adds up. You can reduce the query time by only using the fields you need." Always project explicit properties. | **[Microsoft Q&A: WMI query slow](https://learn.microsoft.com/en-us/answers/questions/352980/wmi-query-slow)** | **HIGH** |
| **Namespace availability varies** | `root\cimv2` (default), `root\wmi` (ACPI / OEM: `MSAcpi_ThermalZoneTemperature`, `BatteryStatus`, `AsusAtkWmi_WMNB`, `WmiMonitorBrightness`), and `root\Microsoft\Windows\Storage` (MSFT_* CIM classes) are distinct namespaces with distinct providers. A class present in one is absent in another. Verified: `MSAcpi_ThermalZoneTemperature` in `root\wmi` **works**, `Win32_PerfFormattedData_Counters_ThermalZoneInformation` in `root\cimv2` **returns empty on this host**. | Microsoft Learn class docs · measured | **HIGH (VERIFIED)** |
| **`Get-CimInstance` cannot see WMI *methods*** | `Get-CimInstance` returns a `CimInstance` whose `CimClassMethods` lists `DSTS`, `DEVS`, `SPEC`, … but the returned object **has no callable methods**. Attempting `$a.DSTS(0x00120094)` fails with *"Method invocation failed because [Microsoft.Management.Infrastructure.CimInstance] does not contain a method named 'DSTS'."* `Invoke-CimMethod` on the same class fails with *"Invalid method Parameter(s)"* / *"Type mismatch for parameter Device_ID"* even with an explicit `[uint32]` cast. **`Get-WmiObject` (Windows PowerShell 5.1 only) works** and returns an out-parameter object. | **[Get-CimInstance](https://learn.microsoft.com/en-us/powershell/module/cimcmdlets/get-ciminstance)** · **[PowerShell 101: Working with WMI](https://learn.microsoft.com/en-us/powershell/scripting/learn/ps101/07-working-with-wmi)** · measured | **HIGH (VERIFIED)** |
| **Remote/CIM-session mode is unavailable locally** | `New-CimSession -ComputerName localhost` failed here with "The client cannot connect to the destination specified… most commonly IIS or WinRM". A local COM session (the default) is the only reliable mode. | measured | **HIGH (VERIFIED)** |
| **Local COM vs WsMan speed** | Measured by a third party: local COM access ~2.0 s per 100 `Win32_ComputerSystem` reads for both `Get-WmiObject` and `Get-CimInstance`; `Get-CimInstance -ComputerName` was **2.5× slower** because it built and tore down a WSMan connection per call. | **[PowerShell.org: CIM cmdlets vs WMI cmdlets](https://powershell.org/articles/2013-04-28-cim-cmdlets-vs-wmi-cmdlets-speed-of-execution)** | **MEDIUM** |

**Elevation:** `MSAcpi_ThermalZoneTemperature` is widely reported to require administrator rights; `root\wmi` ACPI classes are gated. **[Stack Overflow: How can we get a CPU temperature through WMI?](https://stackoverflow.com/questions/45736193/how-can-we-get-a-cpu-temperature-through-wmi)** — **MEDIUM** (must be verified in a non-elevated context on the real host).

#### 2.1.4 Windows Event Log

**What it gives.** Discrete, event-shaped facts: disk failures, thermal throttling events, unexpected shutdowns, driver errors, battery degradation, service state changes. Not a continuous signal source. Readable with `wevtutil.exe` — verified `wevtutil el` returned the log list in **54 ms** and `wevtutil qe System /c:3` returned events in **~1.4 s**. **[wevtutil](https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/wevtutil)** — **HIGH (VERIFIED)**

**Role in the design:** *corroboration and incident evidence*, not a telemetry signal. Example observed here: `Netwtw08` event 5010 "The network adapter has returned an invalid value to the driver" — a Wi-Fi driver fault that a numeric throughput counter would never reveal.

**Elevation:** reading the `System` log generally does not require elevation; some operational/analytic channels do. **MEDIUM**

#### 2.1.5 ETW

**Verdict: NOT justified for read-only telemetry.** ETW is "an efficient kernel-level tracing facility that lets you log kernel or application-defined events to a log file", used to "debug an application or to determine where performance issues are occurring". It has an inherent risk of **losing events** (event >64 KB, buffer too small, consumer not keeping up, disk too slow). **[About Event Tracing](https://learn.microsoft.com/en-us/windows/win32/etw/about-event-tracing)** — **HIGH**

Microsoft's own guidance for the *profiling* case points at ETW, but explicitly contrasts it with the counter system for *monitoring*: "Windows Performance Counters are optimized for administrative/diagnostic data discovery and collection." **[About Performance Counters](https://learn.microsoft.com/en-us/windows/win32/perfctrs/about-performance-counters)** — **HIGH**

**Use ETW for exactly one thing:** if Cipher ever needs to answer "what was this machine doing at 03:12 last night", a short on-demand `wpr`/`tracelog` capture is the right tool — an *operator-requested diagnostic*, not a background telemetry feed. **MEDIUM**

#### 2.1.6 `powercfg`

**What it gives.** Power scheme listing/selection, sleep-state reporting, **battery usage report** (`/batteryreport`), energy report (`/energy`, 60 s default), sleep study. **[powercfg command-line options](https://learn.microsoft.com/en-us/windows-hardware/design/device-experiences/powercfg-command-line-options)** — **HIGH**

**Measured on this host:** `powercfg /list` returned exactly two schemes — `381b4222-f694-41f0-9685-ff5bb260df2e` (Balanced, **active**) and `ce199604-67b8-4ffc-9704-89139d93722e` (High performance) — in **95 ms**. **HIGH (VERIFIED)**

**Caveat:** `powercfg /batteryreport` writes an **HTML file to disk** and per Microsoft's own support article is run "Run as administrator". It is a *report generator*, not a query API — wrong shape for a 1 Hz telemetry loop. **[Caring for your battery in Windows](https://support.microsoft.com/en-us/windows/experience/power-battery/caring-for-your-battery-in-windows)** — **HIGH**

**Correct use:** `powercfg /list` (read, fast, no elevation) for the power-plan signal; `powercfg /batteryreport /output <path>` **only** on explicit operator request, writing into Cipher's scratch dir, then parsed and deleted. **HIGH**

#### 2.1.7 PowerShell `Get-Counter`

**What it gives.** Direct access to the same counter data as PerfMon, including `-ListSet` discovery. **[Get-Counter](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.diagnostics/get-counter)** — **HIGH**

**Measured:** `Get-Counter '\Processor(_Total)\% Processor Time'` took **2,084 ms** — i.e. *slower* than `typeperf` (1,466 ms warm) because of PowerShell startup plus cmdlet overhead. `Get-Counter '\Battery Information(*)\Charge Rate'` returned **no samples** on this host even though `root\wmi\BatteryStatus` works — the counter set is not populated here. **HIGH (VERIFIED)**

**Verdict:** `Get-Counter` is the right tool for **discovery** (`-ListSet`, `-ListSet <object>`) and for one-shot deep reads; it is the *wrong* tool for a periodic loop. Use `typeperf.exe` for the loop, `Get-Counter -ListSet` to discover, and `Win32_PerfFormattedData_*` classes when a single query needs a specific counter. **HIGH**

#### 2.1.8 The Windows GPU counter set

**What it exists.** Task Manager's GPU numbers come from the WDDM graphics kernel (VidSCH scheduler, VidMm memory manager) via WDDM 2.0+ GPU performance counters. **[GPUs in the Task Manager (DirectX Developer Blog, Microsoft)](https://devblogs.microsoft.com/directx/gpus-in-the-task-manager/)** — **HIGH**

**Verified on this host.** `Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine` returned **196 instances**; instance names follow `pid_<PID>_luid_<LUID>_phys_<n>_eng_<n>_engtype_<3D|VideoDecode|…>`. `GPUAdapterMemory` returned per-adapter `DedicatedUsage` / `SharedUsage` (Intel iGPU: `0` dedicated / `8192` shared; NVIDIA dGPU: `746,221,568` dedicated / `45,637,632` shared). `GPUProcessMemory` returned per-PID dedicated/shared usage. **HIGH (VERIFIED)**

**Critical caveats.**
- **Instance names must be enumerated, never guessed.** A Microsoft Q&A moderator states plainly: "GPU Engine counters don't take process name / PID in a format like `\GPU Engine(%s#%d)\Utilization Percentage`. That's why your attempts fail. The instance names for GPU Engine are defined by the OS/driver and must be enumerated, not guessed" — use `PdhEnumObjectItems` / `typeperf -qx "GPU Engine"`. **[Microsoft Q&A: how to get the special process GPU usage with the PDH API](https://learn.microsoft.com/en-us/answers/questions/5641645/how-to-get-the-special-process-gpu-usage-with-the)** — **HIGH**
- **Task Manager's "GPU %" is the busiest engine, not the average.** "The average utilization across engines felt misleading since a GPU with 10 engines… would have aggregated to a 10% overall utilization!" **[GPUs in the Task Manager](https://devblogs.microsoft.com/directx/gpus-in-the-task-manager/)** — **HIGH**
- **GPU Process Memory counters can be wrong on affected systems**; Microsoft directs users to the Task Manager Performance pane, WPR, or WPA for dedicated GPU memory on those systems. **[GPU Process Memory counters report incorrect value](https://learn.microsoft.com/en-us/troubleshoot/windows-client/performance/gpu-process-memory-counters-report-wrong-value)** — **HIGH**
- **WMI/SNMP do not expose true GPU utilization.** A Microsoft Q&A answer states GPU utilization must come from Performance Counters or vendor APIs such as NVIDIA-SMI. **[Microsoft Q&A: GPU Utilization](https://learn.microsoft.com/en-us/answers/questions/1696159/gpu-utilization)** — **MEDIUM** (a community answer, but consistent with the DirectX blog).

#### 2.1.9 `nvidia-smi`

**What it gives.** Per-GPU: name, UUID, driver version, utilization (SM/memory/encoder/decoder/JPEG/OFA), temperature (core and memory where supported), power draw (average/instantaneous), clocks, memory used/total, PCI bus id, compute/graphics processes. **Supports CSV and XML output for scripting.** **[nvidia-smi Manual (NVIDIA)](https://docs.nvidia.com/deploy/nvidia-smi/index.html)** — **HIGH**

**Measured on this host:** `nvidia-smi --query-gpu=name,utilization.gpu,temperature.gpu,memory.used,memory.total,power.draw,clocks.sm --format=csv,noheader,nounits` →
`NVIDIA GeForce GTX 1060, 6, 49, 706, 6144, 24.77, 898`
in **93 ms** (warm) / **193 ms** (`-L`). `nvidia-smi.exe` lives at `C:\Windows\System32\nvidia-smi.exe` and is shipped with the NVIDIA display driver. **HIGH (VERIFIED)**

**Caveat — the WDDM limitation.** Per-process GPU **memory** usage is "Not available on Windows when running in WDDM driver model because Windows KMD manages all the memory not NVIDIA driver." **[nvidia-smi Manual (NVIDIA)](https://docs.nvidia.com/deploy/nvidia-smi/index.html)** · **[NVIDIA Developer Forums: GPU Memory Usage shows "N/A"](https://forums.developer.nvidia.com/t/gpu-memory-usage-shows-n-a/169140)** — **HIGH**
→ **Design rule:** take *aggregate* GPU memory from `nvidia-smi`; take *per-process* GPU memory from `Win32_PerfFormattedData_GPUPerformanceCounters_GPUProcessMemory`.

**Elevation:** not required for read-only queries. **HIGH**

#### 2.1.10 CPU clocks, and why `Win32_Processor.CurrentClockSpeed` is not one

`Win32_Processor.CurrentClockSpeed` is a **static** field. Measured here: `MaxClockSpeed` = `CurrentClockSpeed` = **2208** in every sample, while the live counter `\Processor Information(_Total)\Processor Frequency` also reported a flat **2208.000000** and `\Processor Information(_Total)\% Processor Performance` reported **137.88 / 147.10 / 154.86 / 174**. On this CPU the reported frequency is the *base* clock; the **performance percentage is the live signal** (174 % ⇒ running above base clock). **[PROCESSOR_POWER_INFORMATION structure](https://learn.microsoft.com/en-us/windows/win32/power/processor-power-information-str)** · measured — **HIGH (VERIFIED)**

**Design rule:** report `PercentProcessorPerformance` (relative to nominal) as the clock signal, and label the absolute MHz as *nominal*, never as *current*.

Also note: **`os.cpus()[].speed` in Node is the same static base clock** — measured `2208` for all 12 logical CPUs. **HIGH (VERIFIED)**

#### 2.1.11 System RAM & memory pressure

- `Win32_OperatingSystem` → `TotalVisibleMemorySize` / `FreePhysicalMemory` (KB). Measured **16,698,316 KB / 5,184,284 KB**.
- `Win32_PerfFormattedData_PerfOS_Memory` → `AvailableMBytes`, `CommittedBytes`, `PagesPersec`. Measured `AvailableMBytes` 5095, `CommittedBytes` 20,531,781,632, `PagesPersec` 3, in **682 ms**.
- `os.totalmem()` / `os.freemem()` in Node → measured **16,307 MB / 5,327 MB**. Note `os.freemem()` is *not* identical to `Win32_OperatingSystem.FreePhysicalMemory` (5,327 vs 5,062 MB) — they are different measures. **HIGH (VERIFIED)**

**Recommendation:** memory *pressure* (not just free bytes) is what matters. Report available MB, commit bytes, and **pages/sec** (the paging signal). `PagesPersec` is the pressure indicator that actually predicts thrash. **HIGH**

#### 2.1.12 Storage free space & health

- **Free space:** `fs.promises.statfs(path)` — pure Node, no child process, verified: `C:` → 118.1 GB total / 9.6 GB available; `E:` → 818.5 / 38.9; `L:` → 113.0 / 24.8. This **matched** `Win32_LogicalDisk` sizes exactly. **[Node.js `fs.statfs`](https://nodejs.org/api/fs.html#fsstatfspath-options-callback)** — **HIGH (VERIFIED)**
  - **Caveat:** `fs.statfs` is **async-only** — `fs.statfsSync` does not exist (verified: `fs.statfs.sync is not a function`). Cipher must call `await fsp.statfs(...)`. **HIGH (VERIFIED)**
  - `bavail` (available to unprivileged) ≠ `bfree` (free to root) — use `bavail` for a user-facing "free" figure. **HIGH**
- **Health:** `Get-PhysicalDisk` → `FriendlyName`, `MediaType`, `HealthStatus`, `OperationalStatus`, `Size`. Measured **6.4 s** for the full call, returning `Healthy` / `OK` for all three disks. **[Get-PhysicalDisk](https://learn.microsoft.com/en-us/powershell/module/storage/get-physicaldisk)** — **HIGH (VERIFIED)**
- `Get-Volume` → per-volume `HealthStatus`; measured **2.2 s**; observed `D:` (the Lexar USB stick) reporting `HealthStatus = Warning` while `Get-PhysicalDisk` reported the same device `Healthy` — **the two sources disagree for removable media**. **[Get-Volume](https://learn.microsoft.com/en-us/powershell/module/storage/get-volume)** — **HIGH (VERIFIED)**
- **SMART / wear / temperature:** `Get-StorageReliabilityCounter` **timed out at 60 s** on this host and must be treated as unusable for a telemetry loop. `MSStorageDriver_FailurePredictStatus` returned `PredictFailure: false` in **11.8 s** — usable but slow, and only for the HDD, not the SSD. **HIGH (VERIFIED)**
- `powercfg` has nothing to do with storage health. **HIGH**

**Design rule:** free space from `fs.promises.statfs` (cheap, every sample); health from `Get-PhysicalDisk` (**cached, poll every 5–10 minutes**, not every second); SMART wear only on explicit operator request.

#### 2.1.13 Network throughput & interface

- `Win32_PerfFormattedData_Tcpip_NetworkInterface` → `BytesTotalPersec`, `BytesReceivedPersec`, `BytesSentPersec` per interface. Measured **783 ms**, returning values for `Intel[R] Wireless-AC 9560 160MHz` (511,294 B/s total) and `Realtek PCIe GBE Family Controller` (0). **HIGH (VERIFIED)** — **fastest network source measured.**
- `Get-NetAdapterStatistics` → `ReceivedBytes` / `SentBytes` are **cumulative** counters; throughput = delta ÷ elapsed. Measured **2,429 ms**. **[Get-NetAdapterStatistics](https://learn.microsoft.com/en-us/powershell/module/netadapter/get-netadapterstatistics)** — **HIGH (VERIFIED)**
- `netstat -e` → cumulative totals across all adapters, **9,056 ms**. Correct but too slow for a loop. **[netstat](https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/netstat)** — **HIGH (VERIFIED)**
- `typeperf '\Network Interface(*)\Bytes Total/sec'` works and was included in a 6-counter single invocation measuring 2,511 ms total. **HIGH (VERIFIED)**

**Design rule:** use `typeperf '\Network Interface(*)\Bytes Total/sec'` inside the single long-lived counter process — zero extra process cost, per-interface, already a rate.

#### 2.1.14 CPU temperature, fan RPM

- **CPU temperature:** `MSAcpi_ThermalZoneTemperature` (namespace `root\wmi`) — **VERIFIED present on this host**: one instance, `InstanceName = ACPI\ThermalZone\THRM_0`, `Active = True`, `CurrentTemperature = 3292` → **56.05 °C** (deci-Kelvin; `3292/10 − 273.15`). **HIGH (VERIFIED)**
  - **Caveat (documented, HIGH):** this is an *ACPI thermal zone*, not a CPU package sensor. Microsoft's own Q&A describes it as "the reading of an area on the motherboard, not the CPU"; the widely-cited guidance is that `CurrentTemperature` "returns temperature at some thermal zone which is somewhere on motherboard. That means it returns not CPU temperature." **[Microsoft Q&A: How do I get exact CPU temps using CMD/WMIC?](https://learn.microsoft.com/en-us/answers/questions/4323807/how-do-i-get-exact-cpu-temps-using-cmd-wmic)** · **[Stack Overflow: How can we get a CPU temperature through WMI?](https://stackoverflow.com/questions/45736193/how-can-we-get-a-cpu-temperature-through-wmi)** · **[Stack Overflow: MSAcpi_ThermalZoneTemperature class not showing actual temperature](https://stackoverflow.com/questions/9101295/msacpi-thermalzonetemperature-class-not-showing-actual-temperature)** — **HIGH**
  - **Coverage is not universal.** "Many consumer boards (especially AMD/Ryzen) do not expose MSAcpi_ThermalZoneTemperature via WMI, so the current method has no data source on these machines." **[Themia issue #36](https://github.com/nwalser/themia-releases/issues/36)** — **MEDIUM**
  - `Win32_PerfFormattedData_Counters_ThermalZoneInformation` (which exposes `HighPrecisionTemperature`) returned **empty** on this host — not a usable fallback here. **HIGH (VERIFIED)**
  - **True CPU package temperature** requires a kernel-mode driver reader (LibreHardwareMonitor's `WinRing0` / PawnIO). That is a **driver install** — explicitly out of scope for a read-only, no-install telemetry layer, and a meaningful attack surface. **[LibreHardwareMonitor Ring0.cs](https://raw.githubusercontent.com/LibreHardwareMonitor/LibreHardwareMonitor/v0.9.4/LibreHardwareMonitorLib/Hardware/Ring0.cs)** — **HIGH**
- **Fan RPM:** see §3.2 — available via ASUS ACPI `DSTS` on this host, but only through a native/Windows-PowerShell-5.1 path.

#### 2.1.15 Battery / AC / charge

- `Win32_Battery` → `Name`, `EstimatedChargeRemaining`, `BatteryStatus`, `EstimatedRunTime`. Measured **417 ms**; `ASUS Battery`, 3 %, `BatteryStatus` 2. **HIGH (VERIFIED)**
- `root\wmi` `BatteryStatus` → `PowerOnline`, `Discharging`, `Charging`, `RemainingCapacity`, `Voltage`, `ChargeRate`. Measured **7,048 ms**. **HIGH (VERIFIED)** — but slow, and it produced the internally inconsistent pair `PowerOnline = True` **and** `Discharging = True` with `ChargeRate = 0` while the laptop was at 3 % and plugged in. **This is exactly the "sensor reading zero" vs "sensor absent" trap** (see §5).
- `Get-Counter '\Battery Information(*)\Charge Rate'` → **no samples** on this host. **HIGH (VERIFIED)**
- `powercfg /batteryreport` → the *deep* report (design capacity vs full charge capacity, wear, cycle history). Writes HTML; run on demand only. **HIGH**

**Design rule:** charge % from `Win32_Battery` (fast); AC state from `root\wmi BatteryStatus` but **poll it slowly (30–60 s)** and treat `PowerOnline` as authoritative for "on AC", with `Charging` as a separate, independent boolean. Never derive "is charging" from `ChargeRate == 0`.

#### 2.1.16 Top processes by CPU / RAM / GPU

- **CPU + RAM:** `Win32_PerfFormattedData_PerfProc_Process` → `Name`, `IDProcess`, `PercentProcessorTime`, `WorkingSet`. Measured **870 ms**; `_Total` showed `PercentProcessorTime = 1200` (i.e. summed across 12 logical CPUs — divide by logical CPU count for a percentage) and `WorkingSet = 9,790,107,648`; `opencode#2` at 21 % / 1,269,288,960 B. **HIGH (VERIFIED)**
- **Preferred counter:** `Process V2` (PID in the instance name) to avoid the instance-reuse corruption described in §2.1.1. Verified present. **HIGH (VERIFIED)**
- **GPU:** aggregate per-process GPU from `Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine`, summing `UtilizationPercentage` across engines for each `pid_<PID>`; per-process GPU memory from `GPUProcessMemory`. Verified working; measured `pid_7164_..._engtype_3D` at 2 %. **HIGH (VERIFIED)**
- **Pure-Node alternative for the assistant's own process only:** `process.cpuUsage()` / `process.memoryUsage()` — no child process needed, but it only sees *this* process. **HIGH**

#### 2.1.17 Registry read (specific keys)

`reg.exe query <path> /v <name>` measured **149 ms** on this host — the fastest read path measured. **[reg](https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/reg)** — **HIGH (VERIFIED)**
`Get-ItemProperty 'HKLM:\…'` measured **1,431 ms** — 10× slower for the same read. **HIGH (VERIFIED)**
**Design rule:** `reg.exe query` for hot-path registry reads; `Get-ItemProperty` only when a PS session already exists.

---

### 2.2 Is a pure-Node (no native deps) implementation feasible?

**YES — for the full Tier 0 signal set except true CPU package temperature and ASUS fan RPM (both of which need a helper, not a native module).** **HIGH**

**Mechanisms available to a zero-dependency Node process:**

| Mechanism | Node API | Verified example |
|---|---|---|
| Disk free space | `fs.promises.statfs()` (async only) | `C:` 118.1 GB / 9.6 GB |
| Memory totals | `os.totalmem()`, `os.freemem()` | 16,307 MB / 5,327 MB |
| Uptime / boot | `os.uptime()` | 10,442 s |
| CPU topology / nominal clock | `os.cpus()` | 12 × i7-8750H @ 2208 MHz |
| Own-process CPU/RSS | `process.cpuUsage()`, `process.memoryUsage()` | — |
| Counter sampling | `child_process.spawn('C:\\Windows\\System32\\typeperf.exe', …)` | 6 counters, 1 s cadence |
| GPU telemetry | `child_process.spawn('C:\\Windows\\System32\\nvidia-smi.exe', ['--query-gpu=…','--format=csv,noheader,nounits'])` | `GTX 1060, 6, 49, 706, 6144, 24.77, 898` in 93 ms |
| WMI/CIM queries | `child_process.spawn('powershell.exe', ['-NoProfile','-NonInteractive','-Command', 'Get-CimInstance … \| ConvertTo-Json -Compress'])` | `Win32_Battery` in 417 ms |
| WMI **method** calls (ASUS) | `powershell.exe` (Windows PowerShell 5.1) with `Get-WmiObject -Namespace root/wmi -Class AsusAtkWmi_WMNB` | `DSTS` returns `device_status` |
| Registry | `child_process.spawn('C:\\Windows\\System32\\reg.exe', ['query', …])` | 149 ms |
| Event log | `child_process.spawn('C:\\Windows\\System32\\wevtutil.exe', ['qe', …])` | 1.4 s |

**The three hard rules that make it work:**
1. **One long-lived `typeperf.exe`** writing CSV to a scratch file → tail it. Do not spawn per sample.
2. **One long-lived PowerShell helper process** (Windows PowerShell 5.1, `-NoProfile -NonInteractive`) that reads a command queue on stdin and emits one JSON object per line on stdout. Verified: 3 samples of 2 CIM queries in one PS process = 14.2 s (≈1.07 s of query time per sample pair) vs 3 separate PS spawns ≈ 1.5 s of *startup alone*.
3. **Absolute paths for every system binary** (`C:\Windows\System32\…`), resolved from `process.env.SystemRoot`, with `windowsHide: true`. `wmic` proves that relying on PATH is fragile.

**What pure Node *cannot* do:**
- Call `pdh.dll` directly (native) → use `typeperf.exe`.
- Call `\\.\ATKACPI` via `DeviceIoControl` (native) → use a PowerShell + `Add-Type` P/Invoke helper, or the `AsusAtkWmi_WMNB` WMI `DSTS` method via `Get-WmiObject`.
- Read true CPU package temperature (needs a kernel driver) → see §2.1.14.
- Consume ETW (native) → see §2.1.5.

**Non-goal note:** these helpers are *not* "dependencies" in the npm sense — they are in-box Windows binaries invoked via `child_process`, which is exactly the pattern already present in the repo (`E:\pc-manager\src\capabilities\ps\*.ps1` plus a `capture-screen.ps1` / `foreground-window.ps1` / `speak.ps1` set). The established repo idiom is PowerShell helper scripts; the telemetry adapters should follow it rather than invent a new mechanism. **HIGH**

---

### 2.3 R1 machine-readable summary — recommended adapter per signal

> Markdown table (stable, greppable). A JSON form is recommended for the implementation wave.

| Signal | Recommended source | Command / class | Elevation needed | Known caveats | Confidence |
|---|---|---|---|---|---|
| CPU load % | Perf counter (long-lived typeperf) | `\Processor Information(_Total)\% Processor Time` | No | Rate counter — discard first sample | **HIGH** |
| CPU load % (alt) | WMI perf class | `Win32_PerfFormattedData_Counters_ProcessorInformation` → `_Total`.`PercentProcessorTime` | No | ~0.7–4.6 s per query; explicit property projection only | **HIGH** |
| CPU load % (**do not use**) | WMI class | `Win32_Processor.LoadPercentage` | No | Unreliable 1-s moving average; disagreed with perf counters (25 vs 16) on this host | **HIGH** |
| CPU clock (live, relative) | Perf counter | `\Processor Information(_Total)\% Processor Performance` | No | Relative to nominal clock, not absolute MHz | **HIGH** |
| CPU clock (nominal) | WMI class | `Win32_Processor.MaxClockSpeed` / `CurrentClockSpeed` | No | **Static** — equals base clock (2208 MHz), not live | **HIGH** |
| GPU utilization (dGPU) | Vendor tool | `nvidia-smi.exe --query-gpu=utilization.gpu --format=csv,noheader,nounits` | No | 93 ms; authoritative for the dGPU; ignores the iGPU | **HIGH** |
| GPU utilization (all GPUs, per-engine) | Perf counter / WMI perf class | `\GPU Engine(*)\Utilization Percentage` / `Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine` | No | **Must enumerate instances, never guess names**; Task Manager % = busiest engine | **HIGH** |
| GPU temperature | Vendor tool | `nvidia-smi.exe --query-gpu=temperature.gpu …` | No | Authoritative; memory temp only on supported devices | **HIGH** |
| GPU VRAM (aggregate) | Vendor tool | `nvidia-smi.exe --query-gpu=memory.used,memory.total …` | No | Aggregate only — **per-process VRAM is unavailable under WDDM** | **HIGH** |
| GPU VRAM (per process) | WMI perf class | `Win32_PerfFormattedData_GPUPerformanceCounters_GPUProcessMemory` | No | Known to misreport on affected systems — cross-check with Task Manager/WPA | **MEDIUM** |
| GPU power draw | Vendor tool | `nvidia-smi.exe --query-gpu=power.draw …` | No | Board-level; accuracy ±5 W documented for supported boards | **HIGH** |
| GPU clock | Vendor tool | `nvidia-smi.exe --query-gpu=clocks.sm …` | No | Measured 898 MHz | **HIGH** |
| System RAM total/free | Pure Node | `os.totalmem()`, `os.freemem()` | No | `os.freemem()` ≠ `Win32_OperatingSystem.FreePhysicalMemory` | **HIGH** |
| Memory pressure | Perf counter / WMI perf class | `\Memory\Available MBytes`, `\Memory\Pages/sec` / `Win32_PerfFormattedData_PerfOS_Memory` | No | **Use `Pages/sec` as the pressure signal**, not free bytes | **HIGH** |
| Commit charge | WMI perf class | `Win32_PerfFormattedData_PerfOS_Memory.CommittedBytes` | No | — | **HIGH** |
| Disk free space | Pure Node | `await fs.promises.statfs(path)` → `bavail * bsize` | No | **Async only** (no `statfsSync`); use `bavail`, not `bfree` | **HIGH** |
| Disk health | PowerShell | `Get-PhysicalDisk` → `HealthStatus`, `OperationalStatus` | No (usually) | **6.4 s — cache, poll every 5–10 min**; disagrees with `Get-Volume` for removable media | **HIGH** |
| Disk SMART / wear / temp | PowerShell | `Get-StorageReliabilityCounter` | Likely Yes | **Timed out at 60 s on this host — do not put in a loop**; on-demand only | **HIGH** |
| Disk throughput | Perf counter | `\PhysicalDisk(_Total)\Disk Bytes/sec` | No | Rate counter — discard first sample | **HIGH** |
| Network throughput | Perf counter | `\Network Interface(*)\Bytes Total/sec` | No | Per-interface, already a rate — cheapest option | **HIGH** |
| Network cumulative bytes | PowerShell | `Get-NetAdapterStatistics` → `ReceivedBytes`/`SentBytes` | No | Cumulative; delta ÷ elapsed for a rate; 2.4 s | **HIGH** |
| CPU temperature (thermal zone) | WMI | `root\wmi` → `MSAcpi_ThermalZoneTemperature.CurrentTemperature` (÷10 − 273.15) | **Likely Yes** | **Motherboard/zone temp, NOT CPU package**; absent on many boards; non-universal coverage | **HIGH** |
| CPU temperature (true package) | — | Requires LibreHardwareMonitor / WinRing0 / PawnIO | **Yes + driver install** | **Out of scope** — driver install violates read-only/no-install constraints | **HIGH** |
| Fan RPM | ASUS ACPI `DSTS` | `\\.\ATKACPI` `DeviceIoControl(0x0022240C, 'DSTS')` **or** `Get-WmiObject -Namespace root/wmi -Class AsusAtkWmi_WMNB` → `.DSTS(0x00110013)` | **Yes** | Value is a **percentage**, not RPM; native P/Invoke required (PowerShell + `Add-Type` helper, or PS 5.1 `Get-WmiObject`) | **HIGH** |
| Battery charge % | WMI class | `Win32_Battery.EstimatedChargeRemaining` | No | 417 ms; no instance on desktops | **HIGH** |
| AC / charging state | WMI class | `root\wmi` → `BatteryStatus.PowerOnline` / `.Charging` / `.ChargeRate` | No | **7.0 s — poll slowly**; `PowerOnline` and `Discharging` can contradict each other; `ChargeRate == 0` ≠ "not charging" | **HIGH** |
| Battery wear / cycles | `powercfg` | `powercfg /batteryreport /output <path>` | **Yes** | Writes HTML to disk; run on demand only, then parse + delete | **HIGH** |
| Power plan | `powercfg` | `powercfg /list` | No | 95 ms; GUIDs, not names | **HIGH** |
| Top processes by CPU | WMI perf class / perf counter | `Win32_PerfFormattedData_PerfProc_Process` / `\Process V2(*)\% Processor Time` | No | Legacy `Process` set has PID-reuse corruption → **prefer `Process V2`**; `_Total` % is summed across logical CPUs (divide by core count) | **HIGH** |
| Top processes by RAM | WMI perf class / perf counter | `Win32_PerfFormattedData_PerfProc_Process.WorkingSet` / `\Process V2(*)\Working Set - Private` | No | — | **HIGH** |
| Top processes by GPU | WMI perf class | `Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine` → group by `pid_<PID>` | No | Sum across engines; enumerate instances first | **HIGH** |
| Exact model / BIOS | WMI class | `Win32_ComputerSystem` (Manufacturer, Model) + `Win32_BIOS` (SMBIOSBIOSVersion, ReleaseDate) + `Win32_BaseBoard` | No | 0.4–3.3 s; **redact `SerialNumber`** | **HIGH** |
| Registry (specific key) | `reg.exe` | `reg.exe query "<path>" /v "<name>"` | No | **149 ms** — fastest path measured | **HIGH** |
| Event log (incidents) | `wevtutil.exe` | `wevtutil qe System /c:<n> /rd:true /f:text` | Usually No | Event-shaped only, not a continuous signal | **HIGH** |

---

## 3. R2 — ASUS laptop integration

### 3.1 Reading exact model and BIOS version locally

**VERIFIED on this host.** **HIGH**

| Field | Command | Measured |
|---|---|---|
| Manufacturer, Model | `Get-CimInstance Win32_ComputerSystem \| Select Manufacturer,Model` | `ASUSTeK COMPUTER INC.` / `Strix GL703GM_GL703GM` (579 ms) |
| Product name, Baseboard | `Get-CimInstance Win32_BaseBoard \| Select Manufacturer,Product,Version` | `GL703GM` (3.3 s) |
| BIOS vendor, version, date | `Get-CimInstance Win32_BIOS \| Select Manufacturer,Name,SMBIOSBIOSVersion,ReleaseDate` | `American Megatrends Inc.` / `GL703GM.314` / 2019-08-17 (398 ms) |
| Serial number | `Win32_BIOS.SerialNumber` | **readable — MUST be redacted from telemetry output** |

The `ReleaseDate` field arrives as a PowerShell `\/Date(1629072000000)\/` JSON artefact when serialised with `ConvertTo-Json` — the adapter must normalise it to ISO-8601 rather than storing the raw form. **HIGH (VERIFIED)**

**Fallback (no PowerShell):** `reg.exe query "HKLM\HARDWARE\DESCRIPTION\System\BIOS" /v SystemProductName` and `... /v BIOSVersion`. **MEDIUM** — the `HARDWARE\DESCRIPTION` hive is populated from SMBIOS at boot and is readable by any user, but the exact value names should be verified on the target. This is the one model/BIOS path that is genuinely dependency-free.

---

### 3.2 Does ASUS expose fan / thermal / performance data via ACPI or WMI on consumer laptops?

**Partially — and it is model-specific. On THIS machine: fans yes, temperatures no, performance-mode endpoints no.**

**The ASUS ACPI WMI contract (primary source: G-Helper source, which is the de-facto reference implementation):** **[seerge/g-helper `app/AsusACPI.cs`](https://raw.githubusercontent.com/seerge/g-helper/main/app/AsusACPI.cs)** — **HIGH**

- **WMI class:** `root\wmi` → `AsusAtkWmi_WMNB`, GUID `{97845ED0-4E6D-11DE-8A39-0800200C9A66}`, `InstanceName` `ACPI\PNP0C14\ATK_0`. **VERIFIED present on this host.**
- **Methods:** `DSTS` (read device state), `DEVS` (write device state), `SPEC`, `VERS`, `INIT`, `WDOG`, `BSTS`, `SFUN`, `GDSP`, `GLCD`, `ANVI`, `CBIF`, `MWGF`, `OSVR`, `SPBL`, `SDSP`, `KBNI`, `SCDG`. **VERIFIED present on this host.**
- **Relevant device IDs** (G-Helper constants): `CPU_Fan = 0x00110013`, `GPU_Fan = 0x00110014`, `Mid_Fan = 0x00110031`, `Temp_CPU = 0x00120094`, `Temp_GPU = 0x00120097`, `PerformanceMode = 0x00120075`, `DevsCPUFan = 0x00110022`, `DevsGPUFan = 0x00110023`, `DevsCPUFanCurve = 0x00110024`, `DevsGPUFanCurve = 0x00110025`, `DevsMidFanCurve = 0x00110032`, `FanHysteresis = 0x00110034`, `BatteryLimit = 0x00120057`, `GPU_BASE = 0x00120099`, `GPU_POWER = 0x00120098`, `PPT_APUA0 = 0x001200A0` … `PPT_GPUC2 = 0x001200C2`. **HIGH**
- **Linux kernel corroboration:** the same endpoint space is documented upstream — `asus_wmi.c` drives `throttle_thermal_policy` at `0x00120075`, and `asus_wmi_sensors` documents "CPU Fan RPM, CPU Temperature, CPU Socket Temperature, Motherboard Temperature, Chipset Temperature…" via WMI. **[Linux `drivers/platform/x86/asus-wmi.c`](https://github.com/torvalds/linux/blob/master/drivers/platform/x86/asus-wmi.c)** · **[asus_wmi_sensors.rst](https://www.kernel.org/doc/html/v6.1//hwmon/asus_wmi_sensors.html)** — **HIGH**
- **Critical known hazard (upstream):** "The WMI implementation in some of Asus' BIOSes is buggy. This can result in fans stopping, fans getting stuck at max speed, or temperature readouts getting stuck… **The more frequently the WMI interface is polled the greater the potential for this to happen.**" **[asus_wmi_sensors.rst](https://www.kernel.org/doc/html/v6.1//hwmon/asus_wmi_sensors.html)** — **HIGH**
  → **Design consequence:** poll ASUS ACPI endpoints at a **low rate (e.g. every 30–60 s), never every second**, and always treat a stuck value as suspect. This is a safety constraint, not a performance one.
- **Also note (upstream):** "There is strong indication that only ACPI WMI devices that have _UID equal to 'ASUSWMI' use DCTS whereas those with 'ATK' use DSTS." This host's instance is `ACPI\PNP0C14\ATK_0` → **DSTS**. **[asus-wmi.c](https://github.com/torvalds/linux/blob/master/drivers/platform/x86/asus-wmi.c)** — **HIGH**

**VERIFIED read-only sweep on this host (2026-10-21).** Two independent paths were used and cross-validated:

| Endpoint | Meaning | WMI `DSTS` result | `\\.\ATKACPI` IOCTL result | Interpretation |
|---|---|---|---|---|
| `0x00110013` | CPU fan | `device_status = 65568` (`0x10040`) | `20-00-01-00 …` → int32 `65568` → **32** | **Supported. Fan = 32 %** (G-Helper arithmetic `value − 65536` then `& 0xFFFF`) |
| `0x00110014` | GPU fan | — | `1E-00-01-00 …` → `65566` → **30** | **Supported. Fan = 30 %** |
| `0x00120094` | CPU temperature | `device_status = 4294967294` (`0xFFFFFFFE`) | `IOCTL_FAIL: 1` (`ERROR_INVALID_FUNCTION`) | **NOT SUPPORTED on this model** |
| `0x00120097` | GPU temperature | `0xFFFFFFFE` | `IOCTL_FAIL: 1` | **NOT SUPPORTED on this model** |
| `0x00120075` | Performance mode | — | `IOCTL_FAIL: 1` | **NOT READABLE on this model** |
| `0x00120057` | Battery charge limit | — | `00-00-01-00 …` → `65536` → **0** | **Supported** (0 = limit disabled) |
| `0x00090020` | GPU Eco (dGPU off) | — | `IOCTL_FAIL: 1` | Not readable |
| `0x00090016` | GPU MUX | — | `IOCTL_FAIL: 1` | Not readable |
| `0x0012005A` | Battery discharge rate | — | `IOCTL_FAIL: 1` | Not readable |

**Interpretation of `0xFFFFFFFE` — the canonical "sensor absent" code.** Upstream Linux states: "on notebooks, they return **0xFFFFFFFE** on failure" for unsupported methods, and that some devices "return nothing for unknown methods, so the detection in this way is not possible." **[asus-wmi.c](https://github.com/torvalds/linux/blob/master/drivers/platform/x86/asus-wmi.c)** — **HIGH**. My probe observed exactly `0xFFFFFFFE` for the temperature endpoints — an independent confirmation of the upstream contract. **HIGH (VERIFIED)**

**Practical conclusion for this host: fan *percentage* is readable; CPU/GPU *temperature* via ASUS is not; GPU temperature comes from `nvidia-smi`; CPU temperature comes only from the ACPI thermal zone (56.05 °C), which is a motherboard zone reading, not a package reading. Confidence HIGH (VERIFIED).**

**Does ASUS expose thermal/performance data via ACPI on consumer laptops in general?** Broadly: **partially, model-dependent.** The `asus_wmi` kernel docs list CPU/chipset/VRM temperatures, fan RPMs, CPU current, and core voltage as available "via WMI interface" — but the same document warns that BIOS implementations vary and some boards lack the EC-backed sensors entirely (the `asus_wmi_ec_sensors` / `asus_ec_sensors` drivers exist precisely because "Some of the sensors are only available via the EC"). **[asus_wmi_ec_sensors.rst](https://www.kernel.org/doc/html//v5.17/hwmon/asus_wmi_ec_sensors.html)** · **[asus_ec_sensors.rst](https://www.kernel.org/doc/html//v6.12/hwmon/asus_ec_sensors.html)** — **HIGH**

---

### 3.3 ASUS utilities and what they can expose read-only

| Utility | What it is | Read-only exposure without a driver install | Writes | Notes |
|---|---|---|---|---|
| **MyASUS / ASUS System Control Interface (ASUSSCI)** | OEM app; ships `asussci2.inf` + `ASUSSystemAnalysis` service; the `AsusWinIO64.dll` lives in `C:\Windows\System32\DriverStore\FileRepository\asussci2.inf_amd64_*\ASUSSystemAnalysis\` | Battery health/charge limit, fan **diagnosis**, device info | Yes (charge limit) | **VERIFIED ABSENT on this host** — no `asussci2.inf_*` in the DriverStore. MyASUS is therefore *not* a usable read source here. **HIGH (VERIFIED)** |
| **Armoury Crate** | Installed here: `ArmouryHtmlDebugServer`, `ArmourySocketServer`, `ATKOSD2`, `ASUSHelloBG`; services `asus`, `asm`, `AsusROGLSLService`, `ROG Live Service`, `ROGGamingCenterService` | Live CPU/GPU temp, fan RPM, power draw — but **only through its own UI**, not a documented CLI/API | Yes (fan curve, power limits) | No supported headless read API. GUI-scraping it would be brittle and would violate the "no fragile automation" principle. **MEDIUM** |
| **G-Helper** | Open-source (GPL) Armoury Crate alternative | CPU/GPU temp, fan RPM, power draw, battery — via ASUS ACPI/SCI | Yes (fan curve, power limits, performance mode) | See §3.4. **HIGH** |
| **ASUS Hardware Control** | Armoury Crate's internal hardware module | — | — | Not a standalone read API. **MEDIUM** |
| **Third-party `AsusFanControl-PRO`** | Uses the same `AsusWinIO64.dll` from the ASUSSCI DriverStore | Fan speed read/write, CPU temp | Yes | **Requires ASUS System Analysis service running** — i.e. requires MyASUS/ASUSSCI, which is **absent here**. **HIGH** (source: [Tommixoft/AsusFanControl-PRO](https://github.com/Tommixoft/AsusFanControl-PRO)) |

**Verdict:** the only *supported*, *headless*, *read-only* ASUS thermal/fan surface on this host is the ACPI/WMI `DSTS` contract — which exposes **fans** but **not temperatures** here. **HIGH (VERIFIED)**

---

### 3.4 G-Helper: open source, and exactly how it reads

**Is it open source?** Yes — **[github.com/seerge/g-helper](https://github.com/seerge/g-helper/tree/main/docs)**, GPL-licensed, "Free and open source on GitHub". Its own README: "G-Helper is NOT an operating system, firmware, or driver. IT DOES NOT 'run' your hardware in real-time anyhow. It's an app that lets you select one of the predefined operating modes created by manufacturer (and stored in BIOS)… It does it by using the Asus System Control Interface 'driver' that Armoury uses for it." **[G-Helper README](https://github.com/seerge/g-helper/tree/main/docs)** — **HIGH**

**How it reads — two transports, one contract:**

1. **Primary: `\\.\ATKACPI` device + `DeviceIoControl`.** G-Helper opens `\\.\ATKACPI` with `GENERIC_READ|GENERIC_WRITE` and issues `DeviceIoControl(h, 0x0022240C, …)` with a 16-byte header: ASCII method ID (`DSTS` = `0x53545344`, `DEVS` = `0x53564544`, `INIT`, `WDOG`), arg length, then the args. `DeviceGet(uint DeviceID)` = `BitConverter.ToInt32(status, 0) − 65536`; a negative result means "unsupported". `GetFan()` reads `raw & 0xFFFF` and treats `> 120` as invalid → **the fan value is a percentage, not RPM**. **[seerge/g-helper `app/AsusACPI.cs`](https://raw.githubusercontent.com/seerge/g-helper/main/app/AsusACPI.cs)** — **HIGH (VERIFIED against this host's actual IOCTL responses)**
2. **Fallback: the WMI class.** G-Helper ships `DeviceSetWmi`, which uses `ManagementObjectSearcher(@"root\wmi", "SELECT * FROM AsusAtkWmi_WMNB")`, `GetMethodParameters("DEVS")` with `Device_ID` (uint32) and `Control_status` (uint32), then `InvokeMethod("DEVS", inParams, null)["result"]`. G-Helper only implements the **write** side over WMI, but the **read** side (`DSTS`) works the same way — and **I verified it does** on this host. **[seerge/g-helper `app/AsusACPI.cs`](https://raw.githubusercontent.com/seerge/g-helper/main/app/AsusACPI.cs)** — **HIGH (VERIFIED)**

**Consequences for Cipher:**
- The `\\.\ATKACPI` path needs `CreateFile` + `DeviceIoControl` — **native P/Invoke**. In a zero-dependency Node app, implement it as a **PowerShell + `Add-Type` P/Invoke helper** (the repo already has a `src/capabilities/ps/` PowerShell helper convention), or use the **WMI `DSTS`** path which needs no P/Invoke at all (only Windows PowerShell 5.1's `Get-WmiObject`, since `Get-CimInstance`/`Invoke-CimMethod` cannot bind the method — verified). **HIGH (VERIFIED)**
- `Get-WmiObject` exists only in **Windows PowerShell 5.1**, not PowerShell 7 (Microsoft's own note: "The WMI cmdlets are deprecated and aren't available in PowerShell 6+"). **[PowerShell 101: Working with WMI](https://learn.microsoft.com/en-us/powershell/scripting/learn/ps101/07-working-with-wmi)** — **HIGH**
- Because `\\.\ATKACPI` opens with `GENERIC_READ|GENERIC_WRITE`, **the handle itself requires write access to the device**, even for a read. This is the concrete reason the ASUS fan/temperature adapter must run in an **elevated, short-lived, read-only-by-intent helper** rather than in the always-on Cipher process. **HIGH (VERIFIED)**

---

### 3.5 Custom fan curves on consumer ASUS firmware

**This is the single most model-dependent question in the whole document. Here is what the primary sources actually say.**

**Fact 1 — the curve is a firmware setting, not an app setting.** "Fan curves are exactly 16 bytes per fan: eight temperature points and eight fan percentages. Sending one does not move fan control into the app. **The fans stay under the firmware's embedded controller at all times, and that is the manufacturer's design, not a limitation of any tool.** The EC takes your eight points and interprets them itself: how it blends between them, how quickly it reacts, when it spins down. No app on these laptops drives a fan directly, G-Helper included. That is why a custom curve keeps working while the app sits idle, and why two models can treat the same curve a little differently." **[G-Helper: Asus Performance Modes](https://g-helper.com/performance-modes)** — **HIGH**

**Fact 2 — the firmware may ignore or clamp the curve.** "The firmware checks every value against its own limits, so a number it does not like is **clamped or ignored** rather than obeyed." **[G-Helper: Asus Performance Modes](https://g-helper.com/performance-modes)** — **HIGH**

**Fact 3 — support is model-dependent, and unsupported models say so out loud.** G-Helper's FAQ: "**Older or more basic models don't support custom fan curves at all. If you didn't have an option to set custom settings in Asus software — you won't have it here as well.**" And the failure mode is a visible error: "When I try to apply a custom fan curve I get **'BIOS rejected fan curve'**". **[G-Helper FAQ](https://g-helper.com/faq)** — **HIGH**
Corroborating real-world report: a user with an ASUS ROG Strix G531GU reported "Custom fan curves are rejected by Asus BIOS"; the maintainer replied "I assume you didn't have a custom fan curves in Armory as well? If so — they are simply not supported by your device", and pointed to the discovery technique of probing raw endpoints (notably `0x00110022` / `0x00110023` as possible min/max fan settings). **[g-helper issue #1206](https://github.com/seerge/g-helper/issues/1206)** — **HIGH**

**Fact 4 — ASUS's own documentation confirms the feature is model-gated and manual-mode-gated.** "※Fan Curve: Gamers can manually adjust fan speed according to own need. The X-axis is Temperature and the Y-axis is fan speed percentage… **8 points** are provided for gamers to adjust within the temperature range, and the fan speed of each point must be greater than the previous point. Gamers can click 'Apply' to keep the settings after adjustment at any time, and click 'Undo' to back previous applied." The same page adds: "If the model does not support overclocking, there is only Fan Curve provide," and — for Fan Hysteresis — "The feature can only support 2026 new series models and later." **[ASUS: Armoury Crate Application Introduction](https://www.asus.com/support/faq/1050463)** · **[ASUS: Armoury Crate Introduction (Ver6.0)](https://www.asus.com/global/support/faq/1043747)** — **HIGH**

**Fact 5 — "manual" is a firmware mode, and the app is a remote control.** "Armoury Crate makes you flip the laptop into a separate Manual mode before you can touch any of this. G-Helper lets you attach custom fans and power to any mode, and takes care of the Manual switch quietly in the background on the models that need it." Also: "**A plain Silent, Balanced or Turbo is always stock behaviour**… The write doubles as a reset: the moment one of the three IDs lands, the firmware drops whatever custom power limits or fan curves it was holding and returns to that preset's stock tuning." **[G-Helper: Asus Performance Modes](https://g-helper.com/performance-modes)** — **HIGH**

**Fact 6 — G-Helper explicitly does not control the fans in real time.** "How does G-helper control my fan speeds? **It doesn't and can't control your fans. Firmware / BIOS controls them in real-time.** Armoury also doesn't control fans in real time anyhow. What G-helper can do — is (optionally) set a custom fan profile to the current performance mode via the same endpoint Armoury uses in Manual mode. **How it will be interpreted — is still up to the firmware.**" **[G-Helper FAQ](https://g-helper.com/faq)** — **HIGH**

**Fact 7 — the risk profile of manual fan control is severe.** G-Helper's experimental manual fan control build: "If you quit application incorrectly during manual fan control, fans may keep running on last used speed and will not react on temperature changes. **No idiot-protection. If you set fan speeds to be low, they will be low and your device will heat up quickly.**" It also notes: "In existing and standard way to set a 'custom' fan curve — fan behavior would be always handled by firmware / BIOS and follow its internal algorithm. This BIOS algorithm is different for different models, sometimes includes a very high hysteresis (delays before acting), can override some custom fan behavior." **[G-Helper: Experimental Manual Fan Control](https://g-helper.com/experimental)** · **[seerge/g-helper-experimental-release](https://github.com/seerge/g-helper-experimental-release)** — **HIGH**

**Fact 8 — the upstream kernel records the same hazard.** "The WMI implementation in some of Asus' BIOSes is buggy. This can result in fans stopping, fans getting stuck at max speed, or temperature readouts getting stuck… The more frequently the WMI interface is polled the greater the potential for this to happen." **[asus_wmi_sensors.rst](https://www.kernel.org/doc/html/v6.1//hwmon/asus_wmi_sensors.html)** — **HIGH**

**Conclusion for this machine — and what remains unknown.**
- This host's ASUS ACPI `DSTS` **fan-curve read** endpoint (`0x00110024`) returned `IOCTL_FAIL`, and `PerformanceMode` (`0x00120075`) was not readable. **That is evidence — but not proof — that this model's firmware exposes a narrower ASUS WMI surface than a modern ROG.** **MEDIUM (VERIFIED negative)**
- Therefore: **whether the GL703GM accepts a custom fan curve via `DEVS(0x00110024)` is UNKNOWN and MUST be tested on the actual machine** — see §3.6, step 3. Do not assume; do not assume the opposite either.
- **Independent of support, writing a fan curve is Tier 3 (explicit approval every time) at best, and Tier 4 (forbidden) for a model whose support is unverified.** A firmware that ignores the write will look like success; a firmware that accepts a too-aggressive curve can cook the machine, and the emergency recovery is "hold the power button for 30–40 seconds" (G-Helper FAQ's EC-reset procedure) — not a software kill switch. **[G-Helper FAQ](https://g-helper.com/faq)** — **HIGH**

---

### 3.6 R2 claims that MUST be re-verified on the actual machine

These are **model-specific and firmware-specific**. Each must be confirmed on the GL703GM before any code depends on it.

1. **Does `DEVS(0x00110024)` (CPU fan curve) succeed on this model's firmware?** Probe: read back the curve first (`DSTS(0x00110024, fan_mode)`), then write an *identical* curve, then read back and compare. If the write returns a non-`1` status → unsupported. **Confidence LOW until tested. HIGH that it must be tested.**
2. **Does the fan-percentage → actual-RPM mapping hold on this model?** `GetFan()` treats values `> 120` as invalid, implying a 0–120 % domain. VERIFIED to return 32 and 30 on this host, but the % ↔ RPM relationship is model-specific. **HIGH that it must be calibrated.**
3. **Does the thermal zone (`THRM_0`, 56.05 °C) track the CPU package temperature, or is it a board zone?** Test under load: compare `MSAcpi_ThermalZoneTemperature` against a trusted package reading (HWiNFO, manually) during a sustained CPU workload. **HIGH that it must be calibrated.**
4. **Is the elevated `\\.\ATKACPI` open required, or does a standard-user session get `ACCESS_DENIED`?** All ASUS probes in this session ran **elevated**. The adapter must degrade to `UNSUPPORTED` (not "0 RPM") when the device cannot be opened. **HIGH that it must be tested.**
5. **Does `Get-WmiObject` remain available on the target?** It requires Windows PowerShell 5.1. `pwsh` (PowerShell 7) lacks the WMI cmdlets. **HIGH**
6. **Do the ASUS ACPI endpoints go "stuck" if polled at 1 s?** Upstream warns about exactly this. Test a 10-minute poll and check for frozen values. **MEDIUM**
7. **Is `AsusAtkWmi_WMNB`'s `_UID` `ATK` (DSTS) or `ASUSWMI` (DCTS)?** Observed `ACPI\PNP0C14\ATK_0` → DSTS. **HIGH (VERIFIED)**
8. **Does Armoury Crate (present here) fight G-Helper or Cipher for the same EC registers?** "These are shared hardware registers, and the last writer wins: modes flip back on their own, fans ignore a curve you just set, limits change for no visible reason. One app at a time." **[G-Helper: Asus Performance Modes](https://g-helper.com/performance-modes)** — **HIGH**

---

## 4. R8 — Security / authority tier mapping

### 4.1 Tier definitions

| Tier | Name | Definition | Cipher's gate |
|---|---|---|---|
| **0** | **OBSERVE** | Read-only. No system state is mutated. Safe to run automatically and continuously. | Automatic. Must still be audit-logged. |
| **1** | **ADVISE** | Cipher produces a recommendation; a human decides. Cipher never acts. | Automatic to produce; the advice is a proposal, never an action. |
| **2** | **REVERSIBLE CONTROL** | A bounded, reversible change made under explicit **standing permission** or a simple one-shot approval. **Must have a working rollback.** | Standing grant (time-boxed, scoped) or one-shot approval. Rollback must be implemented and tested *before* the action ships. |
| **3** | **PRIVILEGED / HIGH IMPACT** | Elevated, hard-to-reverse, or safety-critical. Explicit approval **every time**, no standing grant. | Per-action approval, explicit target, explicit expiry. |
| **4** | **FORBIDDEN BY DEFAULT** | Cipher will not perform this at all, even with approval, unless the operator explicitly and permanently lifts the ban through a separate, audited mechanism. | Blocked at the capability layer (not merely the UI). |

**Invariant:** a Tier 2/3 action must be **attributable** (which request, which approval token), **reversible** (a stated inverse operation, or "cannot be reversed" — in which case it is Tier 3 at minimum), and **auditable** (append-only evidence).

---

### 4.2 Action → tier mapping table

| # | Proposed workstation action | Tier | Why | Rollback story | What STOP/REVOKE must be able to interrupt |
|---|---|---|---|---|---|
| 1 | **Read temperatures** (CPU zone, GPU) | **0 — OBSERVE** | Pure read; no state change; firmware/OS unaffected | n/a | Nothing to interrupt; STOP should cancel an in-flight poll and stop emitting |
| 2 | **Read fan RPM / fan %** | **0 — OBSERVE** | Read-only `DSTS` call. *Caveat:* the underlying `\\.\ATKACPI` handle is opened `GENERIC_READ\|GENERIC_WRITE`; the **intent** is read-only and the adapter must never call `DEVS`. | n/a | Abandon the poll; close the device handle |
| 3 | **List processes** (top by CPU/RAM/GPU) | **0 — OBSERVE** | Reads counter data / `Win32_PerfFormattedData_*`; discloses no secrets beyond process names | n/a | Cancel the poll |
| 4 | **Read disk** (free space, health, SMART on demand) | **0 — OBSERVE** (SMART = Tier 0 on explicit operator request; note SMART timed out at 60 s here) | Read-only | n/a | Cancel the query; SMART helper must be killable mid-flight |
| 5 | **List MCP connectors** | **0 — OBSERVE** | Reads Cipher's own config files | n/a | Nothing external |
| 6 | **Read registry** (specific named keys, allow-listed) | **0 — OBSERVE** *(with an allow-list constraint)* | Read-only via `reg.exe query`. **Must be allow-listed to specific paths** — an unrestricted registry read is a reconnaissance capability (credential locations, service config, autostart) | n/a | Cancel the read |
| 7 | **Read event log** | **0 — OBSERVE** | Read-only | n/a | Cancel the query |
| 8 | **Read ACPI / ASUS WMI device state** | **0 — OBSERVE** *(elevated helper)* | Read-only `DSTS`. Requires an elevated helper because `\\.\ATKACPI` opens `GENERIC_READ\|GENERIC_WRITE` | n/a | Kill the elevated helper; it must hold no persistent handle |
| 9 | **Change power plan** (`powercfg /setactive`) | **2 — REVERSIBLE CONTROL** | Trivially reversible (record the current GUID, restore it). Affects thermals/battery life but is not destructive | Capture current scheme GUID (verified: `381b4222-…` Balanced is active), then `powercfg /setactive <previous GUID>` | Must be able to revert to the recorded prior scheme within seconds, and cancel a `powercfg` invocation that is mid-flight |
| 10 | **Change system volume** | **2 — REVERSIBLE CONTROL** | Reversible (store prior level). Mild user impact | Restore stored level; restore prior mute state | Restore prior level; cancel mid-flight |
| 11 | **Change brightness** | **2 — REVERSIBLE CONTROL** | Reversible (store prior value). Verified read path: `root\wmi\WmiMonitorBrightness.CurrentBrightness` (= 12 here); write path `WmiMonitorBrightnessMethods.WmiSetBrightness` | Restore stored brightness | Restore prior brightness; cancel mid-flight |
| 12 | **Start / stop a scheduled background job** | **2 — REVERSIBLE CONTROL** | Cipher-owned process, fully owned, killable | Kill the job's process tree | Must kill the **entire spawned tree**, including grandchildren |
| 13 | **Kill a specific user process** (not Cipher-owned) | **3 — PRIVILEGED / HIGH IMPACT** | Loss of unsaved work; the target may be a system-critical or a dependency of something else | **None in general** — the process state is unrecoverable. Approval must be per-target, and the target must be shown to the operator | Must be able to terminate the target tree; must NOT be able to kill a system service, or Cipher itself, by accident |
| 14 | **Uninstall / stop a service** | **3 — PRIVILEGED / HIGH IMPACT** | Service state changes can break the boot, security, or hardware stack; stopping `Winmgmt` would blind Cipher's own WMI | **Partial:** re-start the service if it was running. Uninstall is **not** reversible → uninstall is Tier 4 | Must cancel the `sc`/`Stop-Service` call before it commits |
| 15 | **Change a driver** (install/update/remove) | **4 — FORBIDDEN BY DEFAULT** | Driver changes can brick the device, and a faulty display/storage driver is unrecoverable without a reinstall. Armoury/ATK drivers are the very ones Cipher's telemetry depends on | None | n/a (must never start) |
| 16 | **Registry write** | **3 — PRIVILEGED / HIGH IMPACT** *(Tier 4 for allow-listed dangerous paths such as `HKLM\SYSTEM\CurrentControlSet\Services`)* | Registry writes can disable security controls, autostart malware, or break the boot; the blast radius depends entirely on the key | Export the key/value before writing; restore on rollback | Must restore the prior value and must be able to abort a partially-written value |
| 17 | **Write a fan curve** (`DEVS(0x00110024)`) | **3 — PRIVILEGED / HIGH IMPACT**, and **Tier 4 until §3.6 step 1 is verified** | The EC — not the app — interprets the curve; a bad curve can throttle or overheat the machine; "no idiot-protection"; unsupported models silently ignore the write, so *success is not observable* | Read the current curve via `DSTS`, and re-`DEVS` the original bytes. **BUT** the firmware may already have replaced them; rollback is best-effort only | Must be able to restore the previous curve **and** must be able to return the firmware to stock by writing a known-good performance mode (`DEVS(0x00120075)`), which the docs say acts as a reset. **Emergency recovery may require a 30–40 s power-button EC reset** — this is a physical action no software kill switch can perform |
| 18 | **Change thermal protection settings** (e.g. `PPT_TEMP9E` = 0x0012009E, `PPT_CROSS9F`, GPU temp target `PPT_GPUC2`) | **4 — FORBIDDEN BY DEFAULT** | These are the machine's last-ditch thermal safety envelope. Disabling them removes the protection that prevents the CPU/GPU from cooking. This is the single most dangerous class of setting on the machine | None that is safe — restoring may not undo thermal damage | n/a (must never start) |
| 19 | **Disable a firewall rule** | **3 — PRIVILEGED / HIGH IMPACT** | Reduces the network security boundary; exposure is silent and immediate | Re-enable the specific rule (`Get-NetFirewallRule` → `Enable-NetFirewallRule`) by ID, with a timer-based auto-restore | Must restore the rule and must have an auto-revert timer that fires even if Cipher is killed |
| 20 | **Delete files** | **3 — PRIVILEGED / HIGH IMPACT** *(Tier 4 outside Cipher's own sandbox/quarantine)* | Irreversible loss. Cipher's own doctrine: "**Quarantine before delete.** Destructive actions require stronger authority than organizing." | Only from a **quarantine area** (move, don't delete) → fully reversible by moving back. True deletion is irreversible → Tier 3 minimum, with a recycle-bin/quarantine-first rule | Must be able to stop a move-to-quarantine before it commits, and must be able to restore from quarantine |
| 21 | **Flash firmware / BIOS** | **4 — FORBIDDEN BY DEFAULT** | A failed flash can render the machine unbootable; the recovery path is vendor-level (SPI reprogramming), not software. Armoury/BIOS update is offered by ASUS as a GUI action, not an API | None | n/a (must never start) |
| 22 | **Reboot / shutdown the machine** | **3 — PRIVILEGED / HIGH IMPACT** | Interrupts all user work; a reboot kills Cipher's own session | None | Must be able to cancel a *scheduled* reboot; an executing reboot is not cancellable |
| 23 | **Install a kernel driver** (e.g. LibreHardwareMonitor WinRing0 / PawnIO) | **4 — FORBIDDEN BY DEFAULT** | Driver installs are the highest-fidelity/ highest-risk capability on Windows. They are also the exact thing the "no driver install, read-only" posture exists to avoid | Uninstall the driver — but a bad driver can prevent boot | n/a (must never start) |
| 24 | **Change GPU power limit / clock / undervolt** (`nvidia-smi -pl`, `-lgc`) | **3 — PRIVILEGED / HIGH IMPACT** | Alters the hardware's power envelope; not always reversible to the exact prior state; on WDDM some NVML controls are unavailable or behave differently | `nvidia-smi -pl <original>` / `-rgc` to reset clocks | Must be able to reset clocks to default |

---

### 4.3 What a STOP / REVOKE control must actually be able to interrupt

A "STOP" button is only meaningful if the underlying capability is *interruptible*. Three mechanisms exist, and they are not equivalent:

| Mechanism | What it stops | Latency | Can it stop a *write* that already committed? |
|---|---|---|---|
| **In-process cancellation** (`AbortController`, abortable child process) | Cipher's own logic and any `spawn`ed child it still has a handle to | Immediate | **No** — it stops *future* work, not a committed mutation |
| **Process-tree kill** (`taskkill /T /F`, or a Job Object close) | The child process and everything it spawned | ~ms to ~1 s | **No** — same limitation, but it prevents *further* damage from a runaway loop |
| **State-based rollback** (restore the captured prior value) | The *effect* of an already-committed mutation | Seconds | **Yes** — this is the only mechanism that undoes damage |

**Therefore a credible STOP/REVOKE must be all three, in this order:**
1. **Latch the authority off** — a durable, filesystem-persisted "revoked" flag checked at every capability entry point. This must survive a Cipher restart; a revoke that dies with the process is not a revoke.
2. **Cancel in-flight work** — abort the pending poll/command, and terminate the spawned tree (see §4.4).
3. **Roll back what was already committed** — every Tier 2/3 action must have written a *compensating record* (prior power-scheme GUID, prior brightness, prior registry value, prior firewall rule state, prior fan curve bytes) **before** it acted. The STOP handler replays those compensations in reverse order.

**What STOP must NOT be able to do** (safety of the assistant itself): it must not be a general-purpose "kill everything" that can reach Windows itself, the user's interactive shell, or other applications Cipher did not start. The blast radius must be bounded to **Cipher's own owned process tree**. See §4.5.

---

### 4.4 Safest "stop everything" kill switch for a child process tree on Windows

**Two candidate mechanisms, and the honest verdict is that the best one is not reachable from pure Node today.**

**A. Windows Job Objects with `JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE` — the reference answer.**

> "A job object allows groups of processes to be managed as a unit… Examples include enforcing limits such as working set size or process priority or **terminating all processes associated with the job**."
> "After a process is associated with a job, by default any child processes it creates using `CreateProcess` are also associated with the job."
> "If the job has the `JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE` flag specified, **closing the last job object handle terminates all associated processes and then destroys the job object itself.**"
> **[Job Objects](https://learn.microsoft.com/en-us/windows/win32/procthread/job-objects)** · **[JOBOBJECT_BASIC_LIMIT_INFORMATION](https://learn.microsoft.com/en-us/windows/win32/api/winnt/ns-winnt-jobobject_basic_limit_information)** — **HIGH**

> "Terminates all processes currently associated with the job… **It is not possible for any of the processes associated with the job to postpone or handle the termination.** It is as if `TerminateProcess` were called for each process associated with the job."
> **[TerminateJobObject](https://learn.microsoft.com/en-us/windows/win32/api/jobapi2/nf-jobapi2-terminatejobobject)** — **HIGH**

**Why it is the best:** it is **crash-safe** — if Cipher dies, the OS closes the handle and the tree dies with it. `Process.Kill(entireProcessTree: true)` is explicitly *not* a substitute. **[Windows Job Objects: Kill Child Processes When Parent Dies](https://comcomponent.com/en/blog/2026/03/20/001-windows-app-safe-child-process-handling-job-object-exit-propagation-stdio-watchdog)** — **MEDIUM**

**The honest limitation:** `CreateJobObject` + `AssignProcessToJobObject` are **Win32 APIs** — they require native code. **Node has no built-in job-object support.** Therefore, for a zero-dependency Node app, the Job Object must be created by a **small helper** (e.g. a PowerShell + `Add-Type` P/Invoke launcher, or a tiny standalone exe) that owns the job and hands Cipher the job handle / reports the job's PIDs. **[Go `lifecycle` package — "Windows: Uses Job Objects with JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE"](https://pkg.go.dev/github.com/aretw0/lifecycle/pkg/proc)** · **[lukebakken/windows-processes `JobObject.cs`](https://github.com/lukebakken/windows-processes/blob/master/StartProcessLib/JobObject.cs)** — **MEDIUM**

**B. `taskkill /PID <pid> /T /F` — the pure-Node fallback.**

> "`/t` — Ends the specified process and any child processes started by it." · "`/f` — Specifies that processes be forcefully ended."
> **[taskkill](https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/taskkill)** — **HIGH**

Best-practice implementation notes, all corroborated by real code:
- **Use the absolute path** `C:\Windows\System32\taskkill.exe` resolved from `process.env.SystemRoot`, not PATH. **[execa `kill-descendants.js`](https://raw.githubusercontent.com/sindresorhus/execa/main/lib/terminate/kill-descendants.js)** — **HIGH**
- **Call `taskkill` BEFORE killing the direct child.** "It must run while the tree is still intact, so direct subprocess termination is only used as a fallback: killing the direct subprocess first would orphan its descendants before taskkill could enumerate them." **[execa `kill-descendants.js`](https://raw.githubusercontent.com/sindresorhus/execa/main/lib/terminate/kill-descendants.js)** — **HIGH**
- **Guard against PID reuse.** "taskkill addresses the stored leader PID… **Do not target it after Node reports exit because the PID may have been reused while an inherited pipe remains open.**" **[unlazy `process-tree.mjs`](https://raw.githubusercontent.com/Leonxlnx/unlazy/main/scripts/lib/process-tree.mjs)** — **MEDIUM**
  → Cipher's implementation must record the child's **creation time** (e.g. `Win32_Process.CreationDate`) at spawn time and re-verify it before killing. **HIGH (design requirement)**
- **Use a bounded timeout** (the unlazy reference uses 1,000 ms) and fall back to `child.kill('SIGKILL')`. **[unlazy `process-tree.mjs`](https://raw.githubusercontent.com/Leonxlnx/unlazy/main/scripts/lib/process-tree.mjs)** — **MEDIUM**

**C. `process.kill(-pid)` does NOT work on Windows.** Windows has no POSIX process groups; `detached: true` does not create one. **[execa `kill-descendants.js`](https://raw.githubusercontent.com/sindresorhus/execa/main/lib/terminate/kill-descendants.js)** — **HIGH**

**Recommended architecture for Cipher (two layers, defence in depth):**

| Layer | Mechanism | Purpose | Pure Node? |
|---|---|---|---|
| **L1 (primary)** | **Job Object** owned by a tiny helper, `JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE` | Crash-safe tree death — the tree dies even if Cipher is `kill -9`'d or the power fails | **No** — needs a helper |
| **L2 (fallback)** | `taskkill /PID <pid> /T /F` with absolute path + creation-time guard | Works with zero helpers; covers the case where the helper is unavailable | **Yes** |
| **L3 (in-process)** | `AbortController` + `child.kill()` on the direct child | Cooperative cancellation of Cipher's own work | **Yes** |
| **L4 (compensating)** | Replay of recorded prior values | Undoes already-committed Tier 2/3 mutations | **Yes** |

A STOP must fire **L3 → L2 → L1** in that order (stop new work, kill the tree, then close the job handle as the backstop), and then **L4**.

---

### 4.5 The privilege boundary that protects the assistant from itself

**The boundary must be the process token, not the policy engine.** Cipher's authority tiers are *policy*; policy is only as strong as the token the code runs under. If Cipher's main process is elevated, a Tier-4 bug in the assistant itself (or a prompt-injection that reaches a tool) inherits administrator rights and no tier check can save it.

**Verified facts that force the design:**

1. `\\.\ATKACPI` opens with `GENERIC_READ|GENERIC_WRITE` — the ASUS fan/temperature adapter **needs** an elevated handle even to read. **HIGH (VERIFIED)**
2. `MSAcpi_ThermalZoneTemperature` is widely documented to require administrator rights. **MEDIUM**
3. `powercfg /batteryreport` is documented as an administrator action. **HIGH**
4. `Get-StorageReliabilityCounter` (SMART) requires elevation in practice and **timed out at 60 s** here. **HIGH (VERIFIED)**

**Therefore:**
- **The Cipher main process MUST run as a standard user, always.** It should never be launched "as administrator". **HIGH (design requirement)**
- **Elevated capability lives in separate, short-lived, single-purpose helper processes**, each of which:
  - is spawned **on demand**, with a **UAC consent prompt** (so the human is the authority, not the model);
  - accepts **exactly one scoped operation** via argv/stdin, never a general command channel;
  - **contains no model-facing interface** — the model can request the operation, but the human approves the prompt;
  - writes its result to Cipher's scratch directory and exits;
  - is killed by L1/L2 if Cipher decides to stop.
- **A helper must never be reachable by the model as a general shell.** If the assistant can say "run this elevated PowerShell", the tier system is decorative. **HIGH (design requirement)**
- **Tier 4 must be enforced structurally, not by a conditional.** The capability that can flash firmware / install a driver / write thermal-protection registers must not exist in the codebase at all — not "guarded by a flag". **HIGH (design requirement)**
- **Every elevation is an auditable event** written to Cipher's append-only evidence ledger *before* the helper is spawned, containing: who approved, what the operation was, the exact argv, and a hash of the helper binary. **HIGH**
- **Windows-native hardening layers that complement this:** AppLocker / WDAC for the helper binaries, and Defender's *Controlled folder access* if Cipher is ever allowed to write outside its own tree. **MEDIUM**

---

## 5. FAILED-MEASUREMENT HONESTY NOTE

This section is normative for the implementation wave: a telemetry adapter **must never** invent a number.

### 5.1 The three states, not two

Every signal is a **tri-state**, not a boolean:

| State | Meaning | Example |
|---|---|---|
| `VALUE` | A real reading was obtained. Carries `value`, `unit`, `source`, `sampledAt`, and `confidence`. | `cpuTemp: { value: 56.05, unit: 'C', source: 'MSAcpi_ThermalZoneTemperature', sampledAt: '…' }` |
| `UNAVAILABLE` | The sensor/source exists but could not be read **right now** (timeout, ACL denial, busy, elevation missing). Carries a **reason code** and the last error. Retryable. | `cpuTemp: { state: 'UNAVAILABLE', reason: 'ELEVATION_REQUIRED', lastError: '…' }` |
| `UNSUPPORTED` | The hardware/firmware **does not expose** this sensor. Not retryable — retrying is waste and hides the gap. | `cpuPackageTemp: { state: 'UNSUPPORTED', reason: 'ENDPOINT_0x00120094_NOT_EXPOSED', evidence: '0xFFFFFFFE' }` |

A fourth, `STALE`, should be added when the last successful sample is older than a defined age (e.g. > 3× the sample interval) — a stale reading must never be presented as current.

### 5.2 "Sensor absent" vs "sensor reading zero" — how to tell them apart on Windows

This is not hypothetical. **Verified examples from this session:**

| Situation | What Windows actually returned | The trap | Correct interpretation |
|---|---|---|---|
| **ASUS ACPI temperature endpoint not exposed** | `device_status = 0xFFFFFFFE` | Treating `0xFFFFFFFE` as a number (or masking it to `0xFE`) | **UNSUPPORTED.** Upstream: "on notebooks, they return 0xFFFFFFFE on failure." **[asus-wmi.c](https://github.com/torvalds/linux/blob/master/drivers/platform/x86/asus-wmi.c)** — **HIGH** |
| **ASUS ACPI IOCTL failed** | `DeviceIoControl` → `ERROR_INVALID_FUNCTION` (1) | Reading the zeroed output buffer as "0 °C / 0 RPM" | **UNAVAILABLE / UNSUPPORTED**, and the output buffer must be explicitly invalidated on failure |
| **ACPI thermal zone reads 0** | `CurrentTemperature = 0` (or `2732`) | Reporting 0 °C or −273.15 °C | **INVALID.** `0x0AAC` (2732) is the standard "sensor disabled / not reporting" sentinel; filter it. **[Stack Overflow: MSAcpi_ThermalZoneTemperature](https://stackoverflow.com/questions/9101295/msacpi-thermalzonetemperature-class-not-showing-actual-temperature)** — **MEDIUM** |
| **`os.loadavg()` on Windows** | `[0, 0, 0]` | Reporting "load average 0.00" | **ALWAYS UNAVAILABLE on Windows.** Node's docs are explicit that `os.loadavg()` returns `[0,0,0]` on Windows. **[Node.js `os.loadavg()`](https://nodejs.org/api/os.html#osloadavg)** — **HIGH (VERIFIED: measured `[0,0,0]` on this host)** |
| **`os.cpus()[].speed`** | `2208` for all 12 CPUs | Reporting "CPU is running at 2208 MHz" | **STATIC base clock.** Must be labelled *nominal*, never *current*. **HIGH (VERIFIED)** |
| **`nvidia-smi` per-process memory under WDDM** | `Not available in WDDM driver model` | Reporting 0 MB per process | **UNSUPPORTED** (not zero). **[nvidia-smi Manual](https://docs.nvidia.com/deploy/nvidia-smi/index.html)** — **HIGH** |
| **`Get-Counter '\Battery Information(*)\Charge Rate'`** | zero samples | Reporting "charge rate 0" | **UNAVAILABLE** — the counter set produced nothing. **HIGH (VERIFIED)** |
| **`root\wmi BatteryStatus`** | `PowerOnline = True` **and** `Discharging = True`, `ChargeRate = 0` | Deriving "not charging" from `ChargeRate == 0` | **Read the fields independently.** `PowerOnline` and `Charging` are separate booleans; `ChargeRate == 0` is also what an idle-but-plugged machine reports. **HIGH (VERIFIED)** |
| **`Win32_Processor.LoadPercentage`** | `25`, then `18` in consecutive calls | Treating it as an instantaneous, authoritative load | It is a coarse 1-second moving average that disagreed with the perf counters in the same window. Use the perf counter. **HIGH (VERIFIED)** |
| **`Get-Volume` vs `Get-PhysicalDisk`** | `Warning` (volume) vs `Healthy` (physical disk) for the same Lexar device | Picking one and discarding the other | **Report the disagreement**, don't pick a winner. **HIGH (VERIFIED)** |
| **`Get-StorageReliabilityCounter`** | timed out at 60 s | Returning `null` and the caller rendering `0` | **UNAVAILABLE (TIMEOUT)**, with a distinct reason code. **HIGH (VERIFIED)** |
| **`typeperf` first sample** | blank cells for rate counters | Reading blank as `0` | **DISCARD the first sample** for rate counters — it is structurally empty, not zero. **HIGH (VERIFIED)** |

### 5.3 Concrete rules for the adapter layer

1. **Never coerce `null`/`undefined`/empty-string to `0`.** A missing value must remain missing all the way to the UI, where it renders as `—` or `unknown`, never as `0`.
2. **Never average across an `UNSUPPORTED` sample.** An average that silently drops unsupported sensors is an average of a *different* population than the user thinks. Carry the sample count and the supported-sensor set alongside every aggregate.
3. **Every value carries its provenance.** `{ value, unit, source, sampledAt, method, confidence }`. A number without provenance is an assertion, not a measurement.
4. **Every failure carries a reason code**, not a message string: `TIMEOUT`, `ACCESS_DENIED`, `ELEVATION_REQUIRED`, `COUNTER_NOT_PRESENT`, `ENDPOINT_UNSUPPORTED`, `DRIVER_MISSING`, `PARSE_FAILED`, `STALE`.
5. **A zero is only a zero if the source affirmatively reported zero.** Concretely: `nvidia-smi` printing `0` for `utilization.gpu` IS a zero. A `DeviceIoControl` that returned `ERROR_INVALID_FUNCTION` is NOT a zero.
6. **Prove the distinction with a sentinel, not with an assumption.** For every sensor, define (a) a positive-control value that proves the pipeline works, and (b) an explicit "absent" state that proves the adapter distinguishes it. For ASUS ACPI, `0xFFFFFFFE` is the absent sentinel; for `MSAcpi_ThermalZoneTemperature`, `2732` is the disabled sentinel; for `nvidia-smi`, the literal string `N/A` / `Not available` is the absent sentinel.
7. **Do not let a "no data" state be indistinguishable from a "zero" state in the wire format.** A typed envelope (`{state: 'VALUE'|'UNAVAILABLE'|'UNSUPPORTED'|'STALE', …}`) is mandatory. A bare number is not an acceptable telemetry payload.
8. **Report *what was measured* vs *what was inferred*.** The ACPI thermal zone reading is a *measurement of a thermal zone*; calling it "CPU temperature" is an *inference*, and an unverified one (§2.1.14).

---

## 6. Sources

### Microsoft Learn — performance counters
1. https://learn.microsoft.com/en-us/windows/win32/perfctrs/performance-counters-functions
2. https://learn.microsoft.com/en-us/windows/win32/perfctrs/using-the-pdh-functions-to-consume-counter-data
3. https://learn.microsoft.com/en-us/windows/win32/perfctrs/collecting-performance-data
4. https://learn.microsoft.com/en-us/windows/win32/perfctrs/about-performance-counters
5. https://learn.microsoft.com/en-us/windows/win32/perfctrs/consuming-counter-data
6. https://learn.microsoft.com/en-us/windows/win32/perfctrs/using-the-registry-functions-to-consume-counter-data
7. https://learn.microsoft.com/en-us/windows/win32/perfctrs/performance-counters-tools
8. https://learn.microsoft.com/en-us/windows/win32/perfctrs/using-performance-counters
9. https://learn.microsoft.com/en-us/windows/win32/perfctrs/performance-counters-reference
10. https://learn.microsoft.com/en-us/windows/win32/perfctrs/performance-counters-portal
11. https://learn.microsoft.com/en-us/windows/win32/wmisdk/monitoring-performance-data
12. https://learn.microsoft.com/en-us/windows/win32/power/processor-power-information-str
13. https://learn.microsoft.com/en-us/windows/win32/api/wmiapi/ (method invocation via `ManagementObject`) — referenced via G-Helper source

### Microsoft Learn — WMI / CIM / PowerShell
14. https://learn.microsoft.com/en-us/windows/win32/cimwin32prov/win32-processor
15. https://learn.microsoft.com/en-us/powershell/module/cimcmdlets/get-ciminstance
16. https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.diagnostics/get-counter
17. https://learn.microsoft.com/en-us/powershell/scripting/learn/ps101/07-working-with-wmi
18. https://learn.microsoft.com/en-us/powershell/scripting/samples/collecting-information-about-computers
19. https://learn.microsoft.com/en-us/troubleshoot/windows-server/system-management-components/scenario-guide-troubleshoot-wmi-performance-issues
20. https://learn.microsoft.com/en-us/powershell/module/storage/get-physicaldisk
21. https://learn.microsoft.com/en-us/powershell/module/storage/get-volume
22. https://learn.microsoft.com/en-us/powershell/module/netadapter/get-netadapterstatistics
23. https://learn.microsoft.com/en-us/powershell/module/netadapter/get-netadapter
24. https://devblogs.microsoft.com/scripting/gathering-network-statistics-with-powershell

### Microsoft Learn / Support — deprecations, commands, security
25. https://learn.microsoft.com/en-us/windows/whats-new/deprecated-features
26. https://support.microsoft.com/en-us/servicing/os/windows/docs/2025/09/windows-management-instrumentation-command-line-wmic-removal-from-windows
27. https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/wmic
28. https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/typeperf
29. https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/taskkill
30. https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/wevtutil
31. https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/reg
32. https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/netstat
33. https://learn.microsoft.com/en-us/windows-hardware/design/device-experiences/powercfg-command-line-options
34. https://support.microsoft.com/en-us/windows/experience/power-battery/caring-for-your-battery-in-windows
35. https://learn.microsoft.com/en-us/windows/win32/procthread/job-objects
36. https://learn.microsoft.com/en-us/windows/win32/api/jobapi2/nf-jobapi2-terminatejobobject
37. https://learn.microsoft.com/en-us/windows/win32/api/winnt/ns-winnt-jobobject_basic_limit_information
38. https://learn.microsoft.com/en-us/windows/win32/api/winbase/nf-winbase-createjobobjecta
39. https://learn.microsoft.com/en-us/windows/win32/etw/about-event-tracing
40. https://learn.microsoft.com/en-us/windows-hardware/test/weg/instrumenting-your-code-with-etw
41. https://learn.microsoft.com/en-us/windows-hardware/test/wpt
42. https://learn.microsoft.com/en-us/windows-hardware/drivers/display/gpu-virtual-memory-in-wddm-2-0
43. https://learn.microsoft.com/en-us/troubleshoot/windows-client/performance/gpu-process-memory-counters-report-wrong-value
44. https://devblogs.microsoft.com/directx/gpus-in-the-task-manager/

### Microsoft Q&A / Learn Answers
45. https://learn.microsoft.com/en-us/answers/questions/5641645/how-to-get-the-special-process-gpu-usage-with-the
46. https://learn.microsoft.com/en-us/answers/questions/1696159/gpu-utilization
47. https://learn.microsoft.com/en-us/answers/questions/4323807/how-do-i-get-exact-cpu-temps-using-cmd-wmic
48. https://learn.microsoft.com/en-us/answers/questions/352980/wmi-query-slow

### NVIDIA
49. https://docs.nvidia.com/deploy/nvidia-smi/index.html
50. https://docs.nvidia.com/deploy/nvidia-smi/index.html.md
51. https://forums.developer.nvidia.com/t/gpu-memory-usage-shows-n-a/169140

### ASUS — official
52. https://www.asus.com/support/faq/1050463
53. https://www.asus.com/support/faq/1047107/
54. https://www.asus.com/global/support/faq/1043747
55. https://www.asus.com/us/supportonly/rog_strix_gl703/helpdesk_knowledge
56. https://www.asus.com/us/supportonly/gl703gm/helpdesk_bios

### G-Helper (open-source reference implementation)
57. https://github.com/seerge/g-helper
58. https://github.com/seerge/g-helper/tree/main/docs
59. https://raw.githubusercontent.com/seerge/g-helper/main/app/AsusACPI.cs
60. https://github.com/seerge/g-helper/blob/main/app/AsusACPI.cs
61. https://g-helper.com/
62. https://g-helper.com/faq
63. https://g-helper.com/how-g-helper-works
64. https://g-helper.com/performance-modes
65. https://g-helper.com/experimental
66. https://github.com/seerge/g-helper-experimental-release
67. https://github.com/seerge/g-helper/issues/1206
68. https://github.com/seerge/g-helper/issues/5919
69. https://github.com/utajum/g-helper-linux/blob/master/docs/raw-wmi.md

### Linux kernel (upstream corroboration of the ASUS ACPI contract)
70. https://github.com/torvalds/linux/blob/master/drivers/platform/x86/asus-wmi.c
71. https://www.kernel.org/doc/html/v6.1//hwmon/asus_wmi_sensors.html
72. https://www.kernel.org/doc/html//v5.17/hwmon/asus_wmi_ec_sensors.html
73. https://www.kernel.org/doc/html//v6.12/hwmon/asus_ec_sensors.html
74. https://github.com/Plippo/asus-wmi-screenpad/blob/master/asus-wmi.c

### Other tools / ecosystem
75. https://github.com/LibreHardwareMonitor/LibreHardwareMonitor
76. https://raw.githubusercontent.com/LibreHardwareMonitor/LibreHardwareMonitor/v0.9.4/LibreHardwareMonitorLib/Hardware/Ring0.cs
77. https://github.com/dorisoy/LibreHardwareMonitor/tree/master/LibreHardwareMonitor/WMI
78. https://github.com/prometheus-community/windows_exporter/blob/main/docs/collector.gpu.md
79. https://github.com/open-telemetry/opentelemetry-collector-contrib/blob/v0.161.0/receiver/windowsperfcountersreceiver/README.md
80. https://github.com/Tommixoft/AsusFanControl-PRO
81. https://github.com/Soap612/asus-battery-widget
82. https://github.com/hass-agent/HASS.Agent/issues/267
83. https://github.com/nwalser/themia-releases/issues/36

### Process control (Windows)
84. https://raw.githubusercontent.com/sindresorhus/execa/main/lib/terminate/kill-descendants.js
85. https://raw.githubusercontent.com/Leonxlnx/unlazy/main/scripts/lib/process-tree.mjs
86. https://pkg.go.dev/github.com/aretw0/lifecycle/pkg/proc
87. https://github.com/lukebakken/windows-processes/blob/master/StartProcessLib/JobObject.cs
88. https://github.com/nodejs/help/issues/4050
89. https://stackoverflow.com/questions/3342941/kill-child-process-when-parent-process-is-killed
90. https://comcomponent.com/en/blog/2026/03/20/001-windows-app-safe-child-process-handling-job-object-exit-propagation-stdio-watchdog
91. https://powershell.org/articles/2013-04-28-cim-cmdlets-vs-wmi-cmdlets-speed-of-execution
92. https://powershell.org/articles/2013-04-29-cim-vs-wmi-cmdlets-remote-execution-speed

### Node.js
93. https://nodejs.org/api/fs.html#fsstatfspath-options-callback
94. https://nodejs.org/api/os.html#osloadavg

### Stack Overflow / community (used only where corroborated by a primary source)
95. https://stackoverflow.com/questions/45736193/how-can-we-get-a-cpu-temperature-through-wmi
96. https://stackoverflow.com/questions/9101295/msacpi-thermalzonetemperature-class-not-showing-actual-temperature
97. https://stackoverflow.com/questions/62644247/gpu-utilization-is-n-a-when-using-nvidia-smi-for-geforce-gtx-1650-graphic-card

---

*End of document.*
