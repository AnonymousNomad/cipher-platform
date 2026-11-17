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
# FLOOR
#   2000 MB of free RAM. Below that, the machine is at risk and the work
#   stops. Raise it with -FloorMB if you want to be more conservative.

param(
  [int]$FloorMB = 2000,
  [int]$VramFloorMiB = 700
)

$log = 'C:\Users\Grey_\AppData\Local\Temp\opencode\watchdog.log'
function Note($m) {
  $line = ('{0} {1}' -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $m)
  Add-Content -Path $log -Value $line -ErrorAction SilentlyContinue
}

Note ("watchdog started (ram floor {0} MB, vram floor {1} MiB)" -f $FloorMB, $VramFloorMiB)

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

    if ($freeMB -lt $FloorMB -or $vramFree -lt $VramFloorMiB) {
      $eng = @(Get-CimInstance Win32_Process -Filter "Name='covert-engine-lfm3.exe'" -ErrorAction SilentlyContinue |
        Sort-Object CreationDate -Descending | Select-Object -First 1)
      # An engine that is still LOADING has a low working set by definition -
        Stop-Process -Id $eng[0].ProcessId -Force -ErrorAction SilentlyContinue
        Note ("PROTECTED THE MACHINE: ram free {0} MB, vram free {1} MiB - stopped engine {2}" -f $freeMB, $vramFree, $eng[0].ProcessId)
      } else {
        Note ("LOW (ram {0} MB, vram {1} MiB) but no engine to stop" -f $freeMB, $vramFree)
      }
    }
  } catch {
    # never let the watchdog itself become the problem
  }
}
