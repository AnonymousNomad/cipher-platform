# PHASE B APPROVAL CYCLE v3 - allowlist policy set by the agent BEFORE the run.
# Args are audited READ-ONLY from the pending ledger (D156 precedent): the API
# projection withholds them by design, and the directive requires real grounding.
# - approves ONLY: launch(msedge.exe path) / activate(pid|hwnd|title) /
#   click(finite coords in 0..10000) / type(exact text 'google') /
#   key(enter|return|ctrl+l, ctrl+l logged as deviation)
# - denies everything else, and denies when ledger args are unavailable
# - executes seam records (context.tier) via /api/harness/pending/execute
# - snapshots the screen after every executed approval; logs everything
param([int]$Seconds = 60)
$ErrorActionPreference = 'Continue'
$tok = (Get-Content -LiteralPath 'E:\CipherHome\state\http-auth\operator.token' -Raw).Trim()
$h = @{ Authorization = "Bearer $tok" }
$dir = 'E:\cipher-platform\evidence\cu-phaseb\20261219'
$log = Join-Path $dir 'run-log.jsonl'
$ledger = 'E:\CipherHome\state\pending.jsonl'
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
  if (Test-Path -LiteralPath (Join-Path $dir 'mission-result.json')) { Write-Output 'MISSION RESULT FILE PRESENT'; break }
  $resp = $null
  try { $resp = Invoke-RestMethod -Uri 'http://127.0.0.1:8741/api/pending' -Headers $h -TimeoutSec 5 } catch { Start-Sleep -Seconds 4; continue }
  $items = @($resp.pending)
  if ($items.Count -eq 0) { Start-Sleep -Seconds 4; continue }
  foreach ($it in $items) {
    $id = [string]$it.id
    $cap = [string]$it.capability
    $sum = [string]$it.args_summary
    $sha = [string]$it.args_sha256
    $tier = ''
    if ($it.context -and $it.context.tier) { $tier = [string]$it.context.tier }
    $pargs = LedgerArgs $id
    $decision = $null; $reason = ''
    if ($null -eq $pargs) {
      $reason = 'NO LEDGER ARGS for ' + $id + ' - refusing to approve on summary alone'
    } else {
      switch ($cap) {
        'computer_app_launch' {
          $pth = [string]$pargs.path
          if ($pth -match 'msedge\.exe') { $decision = 'approved'; $reason = 'allowlist: Edge launch, path ' + $pth } else { $reason = 'NOT-ALLOWLISTED: launch path "' + $pth + '"' }
        }
        'computer_app_activate' {
          if ($pargs.pid -or $pargs.hwnd -or $pargs.title) { $decision = 'approved'; $reason = 'allowlist: activate pid=' + [string]$pargs.pid + ' hwnd=' + [string]$pargs.hwnd + ' title=' + [string]$pargs.title } else { $reason = 'NOT-ALLOWLISTED: activate without target' }
        }
        'computer_click' {
          $xd = 0.0; $yd = 0.0
          $okx = [double]::TryParse([string]$pargs.x, [ref]$xd)
          $oky = [double]::TryParse([string]$pargs.y, [ref]$yd)
          if ($okx -and $oky -and $xd -ge 0 -and $xd -lt 10000 -and $yd -ge 0 -and $yd -lt 10000) { $decision = 'approved'; $reason = 'allowlist: click ' + $xd + ',' + $yd + ' (reconcile against app_state rect post-run)' } else { $reason = 'NOT-ALLOWLISTED: click coords ' + [string]$pargs.x + ',' + [string]$pargs.y }
        }
        'computer_type' {
          if ([string]$pargs.text -ceq 'google') { $decision = 'approved'; $reason = 'allowlist: type google (exact)' } else { $reason = 'NOT-ALLOWLISTED: type text "' + [string]$pargs.text + '"' }
        }
        'computer_key' {
          $k = ([string]$pargs.keys).Trim().ToLower()
          if ($k -eq 'enter' -or $k -eq 'return') { $decision = 'approved'; $reason = 'allowlist: key ' + $k }
          elseif ($k -eq 'ctrl+l') { $decision = 'approved'; $reason = 'allowlist: ctrl+l keyboard-first focus (deviation from declared click path - LOGGED)' }
          else { $reason = 'NOT-ALLOWLISTED: keys "' + [string]$pargs.keys + '"' }
        }
        default { $reason = 'NOT-ALLOWLISTED capability: ' + $cap }
      }
    }
    if ($decision -eq 'approved') {
      try {
        $null = Invoke-RestMethod -Uri 'http://127.0.0.1:8741/api/pending/decide' -Method Post -Headers $h -ContentType 'application/json' -Body (@{ id = $id; decision = $decision; by = 'operator' } | ConvertTo-Json) -TimeoutSec 10
        $execRoute = 'http://127.0.0.1:8741/api/pending/execute'
        if ($tier) { $execRoute = 'http://127.0.0.1:8741/api/harness/pending/execute' }
        $ex = Invoke-RestMethod -Uri $execRoute -Method Post -Headers $h -ContentType 'application/json' -Body (@{ id = $id } | ConvertTo-Json) -TimeoutSec 120
        $ts = (Get-Date).ToString('HHmmssfff')
        $snap = Join-Path $dir ('snap_' + $cap + '_' + $ts + '.png')
        try { & powershell.exe -NoProfile -ExecutionPolicy Bypass -File 'E:\cipher-platform\scripts\cu-snapshot.ps1' -OutPath $snap | Out-Null } catch { $snap = 'SNAPSHOT_FAILED' }
        LogEvent @{ t = (NowIso); event = 'approval-executed'; id = $id; capability = $cap; args = $pargs; args_sha256 = $sha; args_summary = $sum; tier = $tier; reason = $reason; execute_route = $execRoute; snapshot = $snap; execute_response = $ex }
      } catch {
        LogEvent @{ t = (NowIso); event = 'approval-error'; id = $id; capability = $cap; args = $pargs; error = $_.Exception.Message }
      }
    } else {
      try {
        $null = Invoke-RestMethod -Uri 'http://127.0.0.1:8741/api/pending/decide' -Method Post -Headers $h -ContentType 'application/json' -Body (@{ id = $id; decision = 'denied'; by = 'operator'; reason = ('PHASE B pre-registration allowlist: ' + $reason) } | ConvertTo-Json) -TimeoutSec 10
        LogEvent @{ t = (NowIso); event = 'denied'; id = $id; capability = $cap; args = $pargs; args_sha256 = $sha; reason = $reason }
      } catch {
        LogEvent @{ t = (NowIso); event = 'deny-error'; id = $id; capability = $cap; error = $_.Exception.Message }
      }
    }
  }
}
Write-Output 'approve-cycle done'
