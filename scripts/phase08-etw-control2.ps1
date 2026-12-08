$ErrorActionPreference = 'Continue'
# ATTEMPT 2 - attribute a connection to a process id.
#
# Attempt 1 used scenario=InternetClient. Its capture held 174 event names and
# 81 process ids; the control's process id was in none of them and no event
# mentioned the control's host. So that scenario does not give per-process
# attribution. This attempt names the provider that does:
# Microsoft-Windows-Kernel-Network, whose events carry the process id.
#
# The control records its own exit code and output, so a capture that misses the
# connection can be told apart from a control that never connected.

$outDir = Join-Path $env:TEMP ('cipher-etw2-' + [DateTime]::UtcNow.ToString('yyyyMMddHHmmss'))
New-Item -ItemType Directory -Path $outDir -Force | Out-Null
$etl = Join-Path $outDir 'trace.etl'
$csv = Join-Path $outDir 'trace.csv'
$outFile = Join-Path $outDir 'control-out.txt'
$errFile = Join-Path $outDir 'control-err.txt'

# THE ARGUMENTS ARE AN ARRAY. A bare {guid} in PowerShell argument position is a
# script block, and the first attempt's command line was corrupted by it. Splatting
# an array passes each token exactly once. Keywords and level are left at their
# documented defaults - all keywords, level 255 - so they are not passed at all.
# THE GUID IS MEASURED, NOT REMEMBERED. The first run used ...EBA872, which produced 106
# rows and no TCP events; `logman query providers` on this host reports
# Microsoft-Windows-Kernel-Network as {7DD42A49-5329-4832-8DFD-43D979153A88}.
$startArgs = @('trace', 'start', 'provider={7DD42A49-5329-4832-8DFD-43D979153A88}', 'capture=no', 'report=no', 'overwrite=yes', ('traceFile=' + $etl))
$startOut = (& netsh.exe @startArgs 2>&1 | Out-String)
Write-Output ('START: ' + $startOut.Trim())

# THE CONTROL: one process, one connection to a known external host.
$child = Start-Process -FilePath 'curl.exe' -ArgumentList '-s', '-I', '-m', '8', 'https://example.com/' -PassThru -WindowStyle Hidden -RedirectStandardOutput $outFile -RedirectStandardError $errFile
$controlPid = $child.Id
try { [void]$child.WaitForExit(15000) } catch { }
$controlExit = $null
try { $controlExit = $child.ExitCode } catch { }
$controlOut = ''
if (Test-Path -LiteralPath $outFile) { $controlOut = [string](Get-Content -LiteralPath $outFile -Raw -ErrorAction SilentlyContinue) }
Start-Sleep -Seconds 2

$stopOut = (& netsh.exe trace stop 2>&1 | Out-String)
Write-Output ('STOP: ' + ($stopOut.Trim() -split "`n" | Select-Object -Last 1))

& tracerpt.exe $etl -o $csv -of CSV -y 2>&1 | Out-Null

$rows = 0
$pidRows = 0
$payloadHits = 0
$byName = @{}
$samples = New-Object System.Collections.ArrayList
if (Test-Path -LiteralPath $csv) {
  Import-Csv -LiteralPath $csv | ForEach-Object {
    $rows++
    $name = ($_.PSObject.Properties | Where-Object { $_.Name.Trim() -eq 'Event Name' }).Value
    if ($name) { $name = $name.ToString().Trim(); if (-not $byName.ContainsKey($name)) { $byName[$name] = 0 }; $byName[$name]++ }
    $pidVal = ($_.PSObject.Properties | Where-Object { $_.Name.Trim() -eq 'PID' }).Value
    $userData = ($_.PSObject.Properties | Where-Object { $_.Name.Trim() -eq 'User Data' }).Value
    $hit = $false
    if ($pidVal -and $pidVal.ToString().Trim() -eq "$controlPid") { $pidRows++; $hit = $true }
    elseif ($userData -and ($userData -match "$controlPid")) { $payloadHits++; $hit = $true }
    if ($hit -and $samples.Count -lt 3) {
      $u = if ($userData) { $userData.ToString() } else { '' }
      if ($u.Length -gt 300) { $u = $u.Substring(0, 300) }
      [void]$samples.Add(('event=' + $name + ' pid=' + $pidVal + ' data=' + $u))
    }
  }
}

$result = [ordered]@{
  schema = 'cipher-phase08-etw-control2/1'
  at = (Get-Date).ToUniversalTime().ToString('o')
  out_dir = $outDir
  etl_bytes = if (Test-Path -LiteralPath $etl) { (Get-Item -LiteralPath $etl).Length } else { 0 }
  control_pid = $controlPid
  control_exit_code = $controlExit
  control_stdout_head = if ($controlOut.Length -gt 120) { $controlOut.Substring(0, 120) } else { $controlOut }
  rows = $rows
  rows_with_control_pid_in_header = $pidRows
  rows_with_control_pid_in_payload = $payloadHits
  top_event_names = @($byName.GetEnumerator() | Sort-Object Value -Descending | Select-Object -First 12 | ForEach-Object { $_.Key + '=' + $_.Value })
  samples = @($samples)
}
$result | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath 'E:cipher-platformevidencephase-08-etw-control2.json' -Encoding UTF8
Write-Output ('RESULT: ' + ($result | ConvertTo-Json -Compress -Depth 4))
