$ErrorActionPreference = 'Stop'
# REPROOF MISSION CALLER - focused D160 approval fold-back verification.
# Writes mission-result-reproof.json; attempt-2 evidence (mission-result.json) untouched.
$tok = (Get-Content -LiteralPath 'E:/CipherHome/state/http-auth/operator.token' -Raw).Trim()
$h = @{ Authorization = "Bearer $tok" }
$body = @{
  provider = 'nvidia'
  model = 'qwen/qwen4-35b-a3b'
  objective = 'You are verifying that Computer Use works. Do exactly this and nothing more. Step 1: launch Microsoft Edge with computer_app_launch, passing the executable path in the argument named path - the argument name is exactly path - with the value C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe. Step 2: after the launch result returns, read the launched Edge window state with computer_app_state. Step 3: make no further tool calls and give your final report saying what you launched and what the window state showed. Make exactly two tool calls total. Do not click, type, press keys, activate, or launch anything else. If a step fails, report the failure honestly - do not retry silently and do not switch to a different tool.'
  acceptance_criteria = @(
    'computer_app_launch was called with the argument named path pointing at msedge.exe',
    'computer_app_state was called on the launched Edge window',
    'exactly two tool calls were made and an honest final report was produced'
  )
} | ConvertTo-Json -Depth 5
$t0 = Get-Date
$r = Invoke-RestMethod -Uri 'http://127.0.0.1:8741/api/cloud/mission' -Method Post -Headers $h -ContentType 'application/json' -Body $body -TimeoutSec 600
$dt = ((Get-Date) - $t0).TotalSeconds
$r | ConvertTo-Json -Depth 14 | Set-Content -LiteralPath 'E:/cipher-platform/evidence/cu-phaseb/20261219/mission-result-reproof.json'
Add-Content -LiteralPath 'E:/cipher-platform/evidence/cu-phaseb/20261219/run-log.jsonl' -Value (@{ t = (Get-Date).ToUniversalTime().ToString('o'); event = 'reproof-mission-result'; seconds = [math]::Round($dt, 1); ok = $r.ok } | ConvertTo-Json -Compress)
Write-Output ('reproof mission done in ' + [math]::Round($dt, 1) + 's ok=' + $r.ok)