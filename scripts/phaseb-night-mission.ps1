$ErrorActionPreference = 'Stop'
$tok = (Get-Content -LiteralPath 'E:/CipherHome/state/http-auth/operator.token' -Raw).Trim()
$h = @{ Authorization = "Bearer $tok" }
$dir = 'E:/cipher-platform/evidence/cu-phaseb/20261219'
$objective = 'Open Microsoft Edge. Activate its window. Read the window state. Click the centre of the address bar rectangle. Type google. Press enter. Verify the Google page loaded. One tool per step; never batch; ground every click in a rectangle you read from computer_app_state; if a step fails, report it - do not retry silently. computer_app_launch takes the executable path in the argument named path - use exactly that argument name; the value is C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe.'
$body = @{
  provider = 'nvidia'
  model = 'qwen/qwen4-35b-a3b'
  objective = $objective
  acceptance_criteria = @(
    'every click grounded in a rectangle read from computer_app_state',
    'Edge was launched, activated, and the Google navigation was verified via computer_verify_state',
    'the final report states exactly what was done and names any step that failed, honestly'
  )
} | ConvertTo-Json -Depth 5
$t0 = Get-Date
$ok = $true
try {
  $r = Invoke-RestMethod -Uri 'http://127.0.0.1:8741/api/cloud/mission' -Method Post -Headers $h -ContentType 'application/json' -Body $body -TimeoutSec 900
} catch {
  $ok = $false
  $r = @{ ok = $false; error = $_.Exception.Message }
}
$dt = ((Get-Date) - $t0).TotalSeconds
$r | ConvertTo-Json -Depth 14 | Set-Content -LiteralPath (Join-Path $dir 'mission-result-nightshift.json')
Add-Content -LiteralPath (Join-Path $dir 'run-log.jsonl') -Value (@{ t = (Get-Date).ToUniversalTime().ToString('o'); event = 'night-mission-result'; seconds = [math]::Round($dt,1); ok = $r.ok } | ConvertTo-Json -Compress)
Write-Output ('NIGHT_MISSION_DONE seconds=' + [math]::Round($dt,1) + ' ok=' + $r.ok)
