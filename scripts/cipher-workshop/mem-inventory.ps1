# Memory inventory: who is holding physical RAM.
$ErrorActionPreference = 'SilentlyContinue'

$os = Get-CimInstance Win32_OperatingSystem
$totalGB = [math]::Round($os.TotalVisibleMemorySize / 1MB, 2)
$freeGB = [math]::Round($os.FreePhysicalMemory / 1MB, 2)
$committedGB = [math]::Round(((Get-Counter '\Memory\Committed Bytes' -ErrorAction SilentlyContinue).CounterSamples[0].CookedValue) / 1GB, 2)
$cachedGB = [math]::Round(((Get-Counter '\Memory\Cache Bytes' -ErrorAction SilentlyContinue).CounterSamples[0].CookedValue) / 1GB, 2)

Write-Output "SYSTEM RAM"
Write-Output ("  total      : {0} GB" -f $totalGB)
Write-Output ("  available  : {0} GB" -f $freeGB)
Write-Output ("  committed  : {0} GB" -f $committedGB)
Write-Output ("  cached     : {0} GB" -f $cachedGB)
Write-Output ""

Write-Output "TOP MEMORY CONSUMERS (by process name, aggregated)"
$procs = Get-CimInstance Win32_Process | Where-Object { $_.WorkingSetSize -gt 0 }
$agg = @{}
foreach ($p in $procs) {
    $k = $p.Name
    if (-not $agg.ContainsKey($k)) { $agg[$k] = [pscustomobject]@{ Name = $k; MB = 0; Count = 0; Pids = @() } }
    $agg[$k].MB += $p.WorkingSetSize / 1MB
    $agg[$k].Count += 1
    $agg[$k].Pids += $p.ProcessId
}
$agg.Values | Sort-Object MB -Descending | Select-Object -First 20 | ForEach-Object {
    Write-Output ("  {0,-26} {1,7:N0} MB  x{2}" -f $_.Name, $_.MB, $_.Count)
}
Write-Output ""

Write-Output "SINGLE BIGGEST PROCESSES"
Get-CimInstance Win32_Process | Sort-Object WorkingSetSize -Descending | Select-Object -First 14 | ForEach-Object {
    $cmd = if ($_.CommandLine) { $_.CommandLine.Substring(0, [Math]::Min(90, $_.CommandLine.Length)) } else { '' }
    Write-Output ("  pid={0,-7} {1,-22} {2,6:N0} MB  {3}" -f $_.ProcessId, $_.Name, ($_.WorkingSetSize / 1MB), $cmd)
}
Write-Output ""

Write-Output "DEVELOPMENT / AGENT RUNTIMES (candidates for release)"
$patterns = 'node|java|javaw|gradle|python|pythonw|codex|openclaw|opencode|claude|Cursor|Code|idea|dart|d8|adb|qemu|emulator'
Get-CimInstance Win32_Process | Where-Object { $_.Name -match $patterns } |
    Sort-Object WorkingSetSize -Descending | Select-Object -First 24 | ForEach-Object {
        $cmd = if ($_.CommandLine) { $_.CommandLine.Substring(0, [Math]::Min(80, $_.CommandLine.Length)) } else { '' }
        Write-Output ("  pid={0,-7} {1,-20} {2,6:N0} MB  {3}" -f $_.ProcessId, $_.Name, ($_.WorkingSetSize / 1MB), $cmd)
    }
