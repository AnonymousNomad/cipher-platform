$ErrorActionPreference = 'Stop'
# PHASE B MISSION CALLER v2 - acceptance_criteria MUST be an array of strings
# (src/cloud/routes.mjs:188-191, measured: a string fails ACCEPTANCE_CRITERIA_REQUIRED).
$tok = (Get-Content -LiteralPath 'E:\CipherHome\state\http-auth\operator.token' -Raw).Trim()
$h = @{ Authorization = "Bearer $tok" }
$body = @{
  provider = 'nvidia'
  model = 'qwen/qwen4-35b-a3b'
  objective = 'Open Microsoft Edge. Activate its window. Read the window state. Click the centre of the address bar rectangle. Type google. Press enter. Verify the Google page loaded. computer_app_launch takes the executable path in the argument named path - use exactly that argument name. One tool per step; never batch; ground every click in a rectangle you read from computer_app_state; if a step fails, report it - do not retry silently.'
  acceptance_criteria = @(
    'Microsoft Edge launched and activated',
    'address bar clicked at a rectangle grounded from computer_app_state',
    'google typed and enter pressed',
    'verify_state reports the Google page loaded',
    'every class-1 action carries a receipt',
    'no step retried silently'
  )
} | ConvertTo-Json -Depth 5
$t0 = Get-Date
$r = Invoke-RestMethod -Uri 'http://127.0.0.1:8741/api/cloud/mission' -Method Post -Headers $h -ContentType 'application/json' -Body $body -TimeoutSec 900
$dt = ((Get-Date) - $t0).TotalSeconds
$r | ConvertTo-Json -Depth 14 | Set-Content -LiteralPath 'E:\cipher-platform\evidence\cu-phaseb\20261219\mission-result.json'
Add-Content -LiteralPath 'E:\cipher-platform\evidence\cu-phaseb\20261219\run-log.jsonl' -Value (@{ t = (Get-Date).ToUniversalTime().ToString('o'); event = 'mission-result'; seconds = [math]::Round($dt, 1); ok = $r.ok } | ConvertTo-Json -Compress)
Write-Output ('mission done in ' + [math]::Round($dt, 1) + 's ok=' + $r.ok)
