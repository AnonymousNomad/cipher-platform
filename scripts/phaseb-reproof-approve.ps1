# REPROOF APPROVER - focused: approve ONLY computer_app_launch(msedge.exe), deny the rest.
# Checks mission-result-reproof.json; attempt-2 evidence untouched.
param([int]$Seconds = 420)
$ErrorActionPreference = 'Continue'
$tok = (Get-Content -LiteralPath 'E:/CipherHome/state/http-auth/operator.token' -Raw).Trim()
$h = @{ Authorization = "Bearer $tok" }
$dir = 'E:/cipher-platform/evidence/cu-phaseb/20261219'
$log = Join-Path $dir 'run-log.jsonl'
$ledger = 'E:/CipherHome/state/pending.jsonl'
$resultFile = Join-Path $dir 'mission-result-reproof.json'
function LogEvent($obj) { Add-Content -LiteralPath $log -Value ($obj | ConvertTo-Json -Compress -Depth 10) }
function NowIso { (Get-Date).ToUniversalTime().ToString('o') }
function LedgerArgs($id) {
  try {
    $lines = Get-Content -LiteralPath $ledger -ErrorAction Stop
    $rec = $null
    foreach ($ln in $lines) {
      if (-not $ln.Trim()) { continue }
      try { $o = $ln | ConvertFrom-Json } catch { continue }
      if ([string]$o.id -eq $id) { $rec = $o }
    }
    if ($rec) { return $rec.args }
  } catch { }
  return $null
}
$cycleEnd = (Get-Date).AddSeconds($Seconds)
while ((Get-Date) -lt $cycleEnd) {
  if (Test-Path -LiteralPath $resultFile) { Write-Output 'REPROOF RESULT FILE PRESENT'; break }
  $resp = $null
  try { $resp = Invoke-RestMethod -Uri 'http://127.0.0.1:8741/api/pending' -Headers $h -TimeoutSec 5 } catch { Start-Sleep -Seconds 4; continue }
  $items = @($resp.pending)
  if ($items.Count -eq 0) { Start-Sleep -Seconds 4; continue }
  foreach ($it in $items) {
    $id = [string]$it.id
    $cap = [string]$it.capability
    $tier = ''
    if ($it.context -and $it.context.tier) { $tier = [string]$it.context.tier }
    $pargs = LedgerArgs $id
    $decision = $null; $reason = ''
    if ($null -eq $pargs) {
      $reason = 'NO LEDGER ARGS for ' + $id
    } elseif ($cap -eq 'computer_app_launch' -and ([string]$pargs.path -match 'msedge\.exe')) {
      $decision = 'approved'; $reason = 'reproof allowlist: Edge launch, path ' + [string]$pargs.path
    } else {
      $reason = 'REPROOF not-allowlisted capability=' + $cap
    }
    if ($decision -eq 'approved') {
      try {
        $null = Invoke-RestMethod -Uri 'http://127.0.0.1:8741/api/pending/decide' -Method Post -Headers $h -ContentType 'application/json' -Body (@{ id = $id; decision = $decision; by = 'operator' } | ConvertTo-Json) -TimeoutSec 10
        $execRoute = 'http://127.0.0.1:8741/api/pending/execute'
        if ($tier) { $execRoute = 'http://127.0.0.1:8741/api/harness/pending/execute' }
        $ex = Invoke-RestMethod -Uri $execRoute -Method Post -Headers $h -ContentType 'application/json' -Body (@{ id = $id } | ConvertTo-Json) -TimeoutSec 120
        $ts = (Get-Date).ToString('HHmmssfff')
        $snap = Join-Path $dir ('reproof_snap_' + $cap + '_' + $ts + '.png')
        try { & powershell.exe -NoProfile -ExecutionPolicy Bypass -File 'E:/cipher-platform/scripts/cu-snapshot.ps1' -OutPath $snap | Out-Null } catch { $snap = 'SNAPSHOT_FAILED' }
        LogEvent @{ t = (NowIso); event = 'reproof-approval-executed'; id = $id; capability = $cap; args = $pargs; tier = $tier; reason = $reason; execute_route = $execRoute; snapshot = $snap; execute_response = $ex }
      } catch {
        LogEvent @{ t = (NowIso); event = 'reproof-approval-error'; id = $id; capability = $cap; error = $_.Exception.Message }
      }
    } else {
      try {
        $null = Invoke-RestMethod -Uri 'http://127.0.0.1:8741/api/pending/decide' -Method Post -Headers $h -ContentType 'application/json' -Body (@{ id = $id; decision = 'denied'; by = 'operator'; reason = ('REPROOF allowlist: ' + $reason) } | ConvertTo-Json) -TimeoutSec 10
        LogEvent @{ t = (NowIso); event = 'reproof-denied'; id = $id; capability = $cap; args = $pargs; reason = $reason }
      } catch {
        LogEvent @{ t = (NowIso); event = 'reproof-deny-error'; id = $id; capability = $cap; error = $_.Exception.Message }
      }
    }
  }
}
Write-Output 'reproof approve-cycle done'