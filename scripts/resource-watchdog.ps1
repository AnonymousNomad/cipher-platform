# CIPHER RESOURCE WATCHDOG
#
# The operator's laptop comes first. Model work - a comparison run, a long
# generation, a 12B on a 16 GB box - must never be allowed to squeeze the
# machine until Windows starts terminating processes. That is not a
# hypothetical: it is exactly how the E1 research job was lost on 2026-11-16.
#
# WHAT IT DOES
#   - watches reclaimable RAM, commit pressure and free VRAM
#   - if the machine is genuinely short, it stops the NEWEST engine process
#     (the one doing the heavy work) and records the numbers it decided on
#   - it never touches the operator's own applications
#
# THE LOOP THIS GUARD EXISTS TO BREAK
#   Killing an engine is not enough on its own. The daemon's supervisor
#   respawns it, and each respawn READS THE MODEL FROM DISK AGAIN. On a
#   machine whose pagefile is already thrashing, that turns one kill into a
#   disk-saturating restart loop - which is exactly what happened on
#   2026-11-17 and it is what made the operator's laptop unusable.
#
#   So the watchdog ESCALATES: after repeated kills in a short window it asks
#   the daemon to HOLD the engine. The daemon stays up - the UI, the
#   authority and the memory keep working - and the brain is parked instead
#   of being restarted into the storm. The operator can release it by hand.
#
# WHAT IT MEASURES, AND WHY (measured 2026-11-17)
#   The first version of this guard used Win32_OperatingSystem
#   .FreePhysicalMemory. That number EXCLUDES standby pages - the file cache.
#   Reading a 5.3 GB GGUF off the HDD fills standby, so "free" collapsed to
#   ~2 GB while the machine was in no danger at all: Windows discards standby
#   pages on demand. The guard then killed a resident load that was 70 seconds
#   from READY, four times, and the log looked like a series of unexplained
#   deaths. Measured at the moment of one such kill: free 4,639 MB against
#   available 4,359 MB with commit 17.7 GB of a 33.4 GB limit.
#
#   So the floor is applied to AVAILABLE memory (free + standby, i.e. what the
#   machine can actually hand to a process), and commit pressure is watched
#   separately because pagefile growth is what saturates this HDD.
#
# FLOOR
#   1200 MB of available RAM. Below that the machine is at risk and the work
#   stops. Raise it with -FloorMB to be more conservative.

param(
  [int]$FloorMB = 1200,
  [int]$VramFloorMiB = 150,
  # The absolute floor. Below this the machine itself is at risk and the engine
  # is stopped even mid-load. It is deliberately far below the "tight" line:
  # a load that is WORKING must not be killed for using the memory it declared.
  [int]$EmergencyMB = 64,
  [int]$CommitCeilingPct = 95,
  [int]$LoadGraceSeconds = 300,
  [int]$HardLoadCeilingSeconds = 900,
  [int]$EnginePort = 8788,
  [string]$Api = 'http://127.0.0.1:8741',
  [string]$OperatorTokenFile = 'E:\CipherHome\state\http-auth\operator.token',
  [int]$EscalateAfter = 3,
  [int]$EscalateWindowSeconds = 900
)

$log = 'C:\Users\Grey_\AppData\Local\Temp\opencode\watchdog.log'
$killLog = @()
# pid -> the last read-byte count observed for a LOADING engine. A load that is
# still reading is working; a load that is not reading is hung. That difference
# is the whole reason this guard can be both safe and patient.
$loadProgress = @{}

function Note($m) {
  $line = ('{0} {1}' -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $m)
  Add-Content -Path $log -Value $line -ErrorAction SilentlyContinue
}

function Get-OperatorToken {
  try { return (Get-Content $OperatorTokenFile -Raw -ErrorAction Stop).Trim() } catch { return '' }
}

function Invoke-Hold {
  $token = Get-OperatorToken
  if (-not $token) { return $false }
  try {
    $headers = @{ Authorization = "Bearer $token" }
    Invoke-RestMethod -Uri "$Api/api/engine/hold" -Method Post -Headers $headers `
      -ContentType 'application/json' -Body '{}' -TimeoutSec 10 -ErrorAction Stop | Out-Null
    return $true
  } catch {
    Note ("HOLD_FAILED: " + $_.Exception.Message)
    return $false
  }
}

# ONE GUARD PER MACHINE.
#
# This script is a permanent loop. The \Cipher-Watchdog scheduled task re-runs
# the launcher every five minutes as a recovery route, so without this lock each
# run would add ANOTHER permanent loop - and N loops means N independent kill
# decisions over the same engine. Any additional instance exits immediately.
$instanceLock = New-Object System.Threading.Mutex -ArgumentList $false, 'Local\CipherResourceWatchdog'
if (-not $instanceLock.WaitOne(0)) {
  Note 'watchdog already running - this instance exits'
  exit 0
}

Note ("watchdog started (available floor {0} MB, emergency {1} MB, commit ceiling {2}%, vram floor {3} MiB, load grace {4}s, hard ceiling {5}s, engine port {6})" -f $FloorMB, $EmergencyMB, $CommitCeilingPct, $VramFloorMiB, $LoadGraceSeconds, $HardLoadCeilingSeconds, $EnginePort)

while ($true) {
  Start-Sleep -Seconds 6
  try {
    $os = Get-CimInstance Win32_OperatingSystem -ErrorAction Stop
    $freeMB = [math]::Round($os.FreePhysicalMemory / 1KB, 0)

    # AVAILABLE = free + standby. This is the number a process can actually be
    # given; "free" alone punishes a legitimate file read.
    $availMB = $freeMB
    $commitPct = 0
    try {
      $perf = Get-CimInstance Win32_PerfFormattedData_PerfOS_Memory -ErrorAction Stop
      if ($perf.AvailableMBytes -gt 0) { $availMB = [int]$perf.AvailableMBytes }
      if ($perf.CommitLimit -gt 0) {
        $commitPct = [math]::Round(100 * $perf.CommittedBytes / $perf.CommitLimit, 1)
      }
    } catch {
      # No perf counters: free is the only signal left. Say so in the record.
      $availMB = $freeMB
    }

    $vramFree = 99999
    try {
      $line = (& nvidia-smi --query-gpu=memory.free --format=csv,noheader,nounits 2>$null | Select-Object -First 1)
      if ($line) { $vramFree = [int]$line }
    } catch { /* no nvidia-smi: memory alone decides */ }

    # ---- THE DECISION ------------------------------------------------------
    #
    # MEASURED 2026-11-17 18:56. The resident finished a 245 s cold load, wrote
    # "[covert-engine-lfm3] READY ... load_ms=9448" and "listening on
    # 127.0.0.1:8788" - and this guard killed it FIVE SECONDS LATER because
    # available memory was 296 MB. It was a healthy, listening engine. Four
    # loads before it died the same way, and every one of those kills forced
    # another 5,151 MB of reads off the HDD.
    #
    # The lesson is NOT "lower the floor". Available memory bottoming out during
    # a documented load is Windows reclaiming file cache - that is what the
    # cache is for. What puts this laptop at risk is COMMIT (the pagefile)
    # approaching its limit: measured 18.4 GB of 33.4 GB when the machine became
    # unusable. So commit is the only independent kill reason. Available memory
    # only decides the fate of an engine that is ALSO not working.
    $commitDanger = ($commitPct -ge $CommitCeilingPct)
    $emergency = ($availMB -lt $EmergencyMB)
    $tight = ($availMB -lt $FloorMB) -or ($vramFree -lt $VramFloorMiB) -or $commitDanger -or $emergency

    if ($tight) {
      $eng = @(Get-CimInstance Win32_Process -Filter "Name='covert-engine.exe'" -ErrorAction SilentlyContinue |
        Sort-Object CreationDate -Descending | Select-Object -First 1)
      if ($eng.Count -gt 0) {
        $e = $eng[0]
        $ageS = [math]::Round(((Get-Date) - $e.CreationDate).TotalSeconds, 0)

        # PROGRESS EVIDENCE, TWO CHANNELS.
        #   read - the hash pass and the tensor pass off the HDD;
        #   cpu  - the tensor pass once the read is served from page cache,
        #          which costs CPU and NO disk reads for about ten seconds.
        # Disk reads alone therefore look "stalled" for the exact minute the
        # engine is finishing, which is what the 18:56 kill recorded:
        # "read 5,151 MB, still_reading=False".
        $readBytes = [double]$e.ReadTransferCount
        $cpuS = ([double]$e.UserModeTime + [double]$e.KernelModeTime) / 10000000.0
        $prev = $loadProgress[$e.ProcessId]
        $readingNow = $false
        $burningNow = $false
        if ($prev) {
          $readingNow = $readBytes -gt [double]$prev.read
          $burningNow = $cpuS -gt ([double]$prev.cpu + 0.25)
        }
        $loadProgress[$e.ProcessId] = @{ read = $readBytes; cpu = $cpuS }
        if ($loadProgress.Count -gt 24) {
          $loadProgress.Clear()
          $loadProgress[$e.ProcessId] = @{ read = $readBytes; cpu = $cpuS }
        }

        # A LISTENING ENGINE IS SERVING. The port opens only after the model is
        # loaded AND the engine has announced READY, so this is the engine's own
        # statement that it works. It is never killed for tightness.
        $serving = @(Get-NetTCPConnection -LocalPort $EnginePort -State Listen -ErrorAction SilentlyContinue).Count -gt 0

        $hung = ($ageS -gt $HardLoadCeilingSeconds)
        $working = $readingNow -or $burningNow -or ($ageS -le $LoadGraceSeconds)
        $patient = (-not $commitDanger) -and (-not $emergency) -and (-not $hung) -and ($serving -or $working)

        if ($patient) {
          Note ("WORKING, LEFT ALIVE: available {0} MB (free {1} MB), commit {2}%, vram free {3} MiB, engine age {4}s, read {5:N0} MB, cpu {6:N1}s, reading={7} burning={8} serving={9}" -f $availMB, $freeMB, $commitPct, $vramFree, $ageS, ($readBytes / 1MB), $cpuS, $readingNow, $burningNow, $serving)
        } else {
          $reason = if ($commitDanger) { 'commit near the pagefile limit' } elseif ($emergency) { "available below $EmergencyMB MB" } elseif ($hung) { "load exceeded $HardLoadCeilingSeconds s" } else { 'tight, not serving, and not working' }
          Stop-Process -Id $e.ProcessId -Force -ErrorAction SilentlyContinue
          Note ("PROTECTED THE MACHINE ({0}): available {1} MB (free {2} MB), commit {3}%, vram free {4} MiB, engine age {5}s, read {6:N0} MB, cpu {7:N1}s, serving={8} - stopped engine {9}" -f $reason, $availMB, $freeMB, $commitPct, $vramFree, $ageS, ($readBytes / 1MB), $cpuS, $serving, $e.ProcessId)
          $killLog += (Get-Date)
          $loadProgress.Remove($e.ProcessId)
        }
      } else {
        Note ("LOW (available {0} MB, free {1} MB, commit {2}%, vram free {3} MiB) but no engine to stop" -f $availMB, $freeMB, $commitPct, $vramFree)
      }

      # ESCALATE: repeated kills in a short window mean the supervisor is
      # respawning into the storm. Park the brain instead of restarting it.
      $cutoff = (Get-Date).AddSeconds(-$EscalateWindowSeconds)
      $recent = @($killLog | Where-Object { $_ -gt $cutoff })
      if ($recent.Count -ge $EscalateAfter) {
        if (Invoke-Hold) {
          Note ("HELD THE BRAIN: {0} engine kills in {1}s - the engine is parked so it cannot be restarted into a thrashing disk. Release it with POST /api/engine/release." -f $recent.Count, $EscalateWindowSeconds)
        }
        $killLog = @()
      }
    }
  } catch {
    # never let the watchdog itself become the problem
  }
}
