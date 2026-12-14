param(
  [string]$Mode = 'wake',
  [string]$RunRecord = 'E:\cipher-platform\evidence\phase-09-wake-listener-wake.json',
  [string]$ReceiptPath = 'E:\cipher-platform\evidence\phase-09-requester-audit-run.json'
)
$ErrorActionPreference = 'Stop'
$receiptFile = $ReceiptPath
$runFile = 'E:\cipher-platform\scripts\phase09-wake-listener-run.mjs'
$analysisFile = $RunRecord -replace '\.json$', '-egress.json'
$receipt = [ordered]@{ schema = 'cipher-phase09-requester-audit-run/1'; mode = $Mode; run_record = $RunRecord; analysis_file = $analysisFile; started_at = (Get-Date).ToUniversalTime().ToString('o'); operator_approval = 'enable for one run, then restore'; preflight = $null; run_exit = $null; run_output_tail = $null; restore = $null }
$before = (& auditpol /get /subcategory:"Filtering Platform Connection" | Out-String)
$receipt.before = $before.Trim()
if ($before -notmatch 'No Auditing') { throw 'The current policy is not No Auditing; refusing to replace an unknown policy.' }
$runOutput = @()
$runExit = 1
$enabled = $false
try {
  $enableOut = (& auditpol /set /subcategory:"Filtering Platform Connection" /success:enable /failure:enable | Out-String)
  if ($LASTEXITCODE -ne 0) { throw ('auditpol enable failed: ' + $enableOut) }
  $enabled = $true
  $receipt.enable = $enableOut.Trim()
  $env:CIPHER_SECURITY_AUDIT = '1'

  # PREFLIGHT INSIDE THE SAME APPROVED RUN. Prove that a named external TCP
  # control produces the requester-bearing Security event before spending an
  # engine load on the LIVE measurement.
  $probeStart = (Get-Date).ToUniversalTime()
  $probeOut = Join-Path $env:TEMP ('cipher-5156-preflight-' + [DateTime]::UtcNow.ToString('yyyyMMddHHmmss') + '.txt')
  $probe = Start-Process -FilePath 'curl.exe' -ArgumentList @('-s','-I','-m','8','https://example.com/') -WindowStyle Hidden -RedirectStandardOutput $probeOut -PassThru -Wait
  $probePid = $probe.Id
  $found = @()
  for ($attempt = 0; $attempt -lt 8 -and $found.Count -eq 0; $attempt++) {
    Start-Sleep -Milliseconds 700
    $events = @(Get-WinEvent -FilterHashtable @{ LogName = 'Security'; Id = 5156; StartTime = $probeStart.ToLocalTime().AddSeconds(-1) } -ErrorAction SilentlyContinue)
    foreach ($e in $events) {
      try {
        [xml]$x = $e.ToXml()
        $pd = @($x.Event.EventData.Data | Where-Object { $_.Name -eq 'ProcessID' } | Select-Object -First 1)
        if ($pd.Count -gt 0) {
          $rawOwner = [string]$pd[0].'#text'
          $owner = $(if ($rawOwner -match '^0x') { [Convert]::ToInt32($rawOwner, 16) } else { [int]$rawOwner })
          if ($owner -eq $probePid) { $found += $e }
        }
      } catch { /* not this event */ }
    }
  }
  $receipt.preflight = [ordered]@{ pid = $probePid; exit_code = $probe.ExitCode; events_found = $found.Count; output_file = $probeOut; sample_message = $(if ($found.Count) { [string]$found[0].Message } else { $null }) }
  if ($found.Count -eq 0) { throw 'SECURITY_5156_PREFLIGHT_NOT_DETECTED' }

  $runOutput = @(& node $runFile $Mode $RunRecord 2>&1)
  $runExit = $LASTEXITCODE
} catch {
  $receipt.error = $_.Exception.Message
  $runExit = 1
} finally {
  $restoreOut = @()
  $restoreExit = $null
  if ($enabled) {
    $restoreOut = @(& auditpol /set /subcategory:"Filtering Platform Connection" /success:disable /failure:disable 2>&1)
    $restoreExit = $LASTEXITCODE
  }
  Remove-Item Env:CIPHER_SECURITY_AUDIT -ErrorAction SilentlyContinue
  $after = (& auditpol /get /subcategory:"Filtering Platform Connection" | Out-String)
  $receipt.restore = [ordered]@{ attempted = $enabled; exit_code = $restoreExit; output = ($restoreOut | Out-String).Trim(); after = $after.Trim(); no_auditing_confirmed = ($after -match 'No Auditing') }
}
$receipt.run_exit = $runExit
$receipt.run_output_tail = (($runOutput | Out-String) | Select-Object -Last 1)
if ($receipt.run_output_tail.Length -gt 2500) { $receipt.run_output_tail = $receipt.run_output_tail.Substring($receipt.run_output_tail.Length - 2500) }
$receipt.finished_at = (Get-Date).ToUniversalTime().ToString('o')
$receipt | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath $receiptFile -Encoding UTF8
$receipt | ConvertTo-Json -Depth 6 | Write-Output
if ($runExit -ne 0) { exit $runExit }
if (-not $receipt.restore.no_auditing_confirmed) { exit 3 }
exit 0
