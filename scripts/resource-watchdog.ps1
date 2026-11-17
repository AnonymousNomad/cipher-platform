# CIPHER RESOURCE WATCHDOG
#
# The operator's laptop comes first. Model work - a comparison run, a long
# generation, a 12B on a 16 GB box - must never be allowed to squeeze the
# machine until Windows starts terminating processes. That is not a
# hypothetical: it is exactly how the E1 research job was lost on 2026-11-16.
#
# WHAT IT DOES
#   - watches free RAM and free VRAM
#   - if free RAM falls under the floor, it stops the NEWEST engine process
#     (the one doing the heavy work) and records why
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
# FLOOR
#   2000 MB of free RAM. Below that, the machine is at risk and the work
#   stops. Raise it with -FloorMB if you want to be more conservative.

param(
  [int]$FloorMB = 2000,
  [int]$VramFloorMiB = 150,
  [int]$CriticalMB = 800,
  [string]$Api = 'http://127.0.0.1:8741',
  [string]$OperatorTokenFile = 'E:\CipherHome\state\http-auth\operator.token',
  [int]$EscalateAfter = 3,
  [int]$EscalateWindowSeconds = 900
)

$log = 'C:\Users\Grey_\AppData\Local\Temp\opencode\watchdog.log'
$killLog = @()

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

Note ("watchdog started (ram floor {0} MB, critical {1} MB, vram floor {2} MiB)" -f $FloorMB, $CriticalMB, $VramFloorMiB)

while ($true) {
  Start-Sleep -Seconds 6
  try {
    $os = Get-CimInstance Win32_OperatingSystem -ErrorAction Stop
    $freeMB = [math]::Round($os.FreePhysicalMemory / 1KB, 0)

    $vramFree = 99999
    try {
      $line = (& nvidia-smi --query-gpu=memory.free --format=csv,noheader,nounits 2>$null | Select-Object -First 1)
      if ($line) { $vramFree = [int]$line }
    } catch { /* no nvidia-smi: RAM alone decides */ }

    $critical = $freeMB -lt $CriticalMB
    if ($freeMB -lt $FloorMB -or $vramFree -lt $VramFloorMiB -or $critical) {
      $eng = @(Get-CimInstance Win32_Process -Filter "Name='covert-engine-lfm3.exe'" -ErrorAction SilentlyContinue |
        Sort-Object CreationDate -Descending | Select-Object -First 1)
      if ($eng.Count -gt 0) {
        # An engine that is still LOADING has a low working set by definition -
        # killing it mid-load would restart the load forever and never help.
        $ageS = ((Get-Date) - $eng[0].CreationDate).TotalSeconds
        if ($eng.Count -gt 0 -and ($critical -or $ageS -gt 150)) {
          Stop-Process -Id $eng[0].ProcessId -Force -ErrorAction SilentlyContinue
          Note ("PROTECTED THE MACHINE: ram free {0} MB, vram free {1} MiB - stopped engine {2}" -f $freeMB, $vramFree, $eng[0].ProcessId)
          $killLog += (Get-Date)
        }
      } else {
        Note ("LOW (ram {0} MB, vram {1} MiB) but no engine to stop" -f $freeMB, $vramFree)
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
