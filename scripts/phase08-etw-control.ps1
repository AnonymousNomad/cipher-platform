$ErrorActionPreference = 'Continue'
# CAN A CAPTURE ATTRIBUTE A CONNECTION TO A PROCESS ON THIS HOST?
#
# The phase's second gate half needs a full mission under capture with zero
# external connections. A machine-wide capture cannot show that while this agent
# is itself making model calls, so the method has to attribute connections to a
# process tree. This script tests the INSTRUMENT, not the mission: it starts a
# capture, makes one known connection from one known process id, stops the
# capture, converts it, and reports whether that process id can be found in the
# events and what the event carries.
#
# Nothing is left running: the trace is stopped in the same run.

$outDir = Join-Path $env:TEMP ('cipher-etw-' + [DateTime]::UtcNow.ToString('yyyyMMddHHmmss'))
New-Item -ItemType Directory -Path $outDir -Force | Out-Null
$etl = Join-Path $outDir 'trace.etl'
$csv = Join-Path $outDir 'trace.csv'

$startOut = (& netsh.exe trace start scenario=InternetClient capture=yes report=no overwrite=yes tracefile="$etl" 2>&1 | Out-String)
Write-Output ('START: ' + $startOut.Trim())

# THE CONTROL: one process, one connection to a known external host.
$child = Start-Process -FilePath 'curl.exe' -ArgumentList '-s', '-o', 'NUL', '-m', '8', 'https://example.com/' -PassThru -WindowStyle Hidden
$controlPid = $child.Id
Start-Sleep -Seconds 6
try { [void]$child.WaitForExit(5000) } catch { }

$stopOut = (& netsh.exe trace stop 2>&1 | Out-String)
Write-Output ('STOP: ' + $stopOut.Trim())

$trOut = (& tracerpt.exe $etl -o $csv -of CSV -lr -y 2>&1 | Out-String)
Write-Output ('TRACERPT: ' + $trOut.Trim())

$header = ''
$rows = 0
$controlRows = 0
$sample = @()
if (Test-Path -LiteralPath $csv) {
  $header = (Get-Content -LiteralPath $csv -TotalCount 1)
  Write-Output ('HEADER: ' + $header)
  $pidColumn = 'Process ID'
  $data = Import-Csv -LiteralPath $csv
  $rows = @($data).Count
  $controlRows = @($data | Where-Object { $_.'Process ID' -eq $controlPid }).Count
  $sample = @($data | Where-Object { $_.'Process ID' -eq $controlPid } | Select-Object -First 3)
} else {
  Write-Output 'NO CSV WRITTEN'
}

$result = [ordered]@{
  schema = 'cipher-phase08-etw-control/1'
  at = (Get-Date).ToUniversalTime().ToString('o')
  out_dir = $outDir
  etl_bytes = if (Test-Path -LiteralPath $etl) { (Get-Item -LiteralPath $etl).Length } else { 0 }
  csv_bytes = if (Test-Path -LiteralPath $csv) { (Get-Item -LiteralPath $csv).Length } else { 0 }
  control_pid = $controlPid
  rows = $rows
  control_rows = $controlRows
  header = $header
  sample = @($sample | ForEach-Object { $_ | ConvertTo-Json -Compress -Depth 3 })
}
$result | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath 'E:cipher-platformevidencephase-08-etw-control.json' -Encoding UTF8
Write-Output ('RESULT: ' + ($result | ConvertTo-Json -Compress -Depth 4))
