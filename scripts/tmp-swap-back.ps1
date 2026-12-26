$ErrorActionPreference='Continue'
$tok = (Get-Content 'E:\CipherHome\state\http-auth\operator.token' -Raw).Trim()
$s = Invoke-WebRequest -UseBasicParsing -Method POST -Uri 'http://127.0.0.1:8741/api/session/start' -Headers @{ Authorization = 'Bearer ' + $tok; 'Content-Type' = 'application/json' } -Body '{}' -TimeoutSec 8
$cookie = ($s.Headers['Set-Cookie'] -join '; ').Split(';')[0]
$csrf = ($s.Content | ConvertFrom-Json).csrf
$body = '{"tier_id":"cipher-omni","actor":"operator"}'
$sw = Invoke-WebRequest -UseBasicParsing -Method POST -Uri 'http://127.0.0.1:8741/api/models/swap' -Headers @{ Cookie = $cookie; 'X-Cipher-CSRF' = $csrf; 'Content-Type' = 'application/json' } -Body $body -TimeoutSec 60
'swap status ' + $sw.StatusCode + ' ' + $sw.Content.Substring(0, [Math]::Min(260, $sw.Content.Length))
for ($i=0; $i -lt 60; $i++) { Start-Sleep -Seconds 3; $e = (Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:8741/api/engine' -Headers @{ Cookie = $cookie } -TimeoutSec 8).Content | ConvertFrom-Json; if ($e.ready -eq $true -and $e.system.engine.model -like 'LFM3*') { 'ready on ' + $e.system.engine.model + ' certified=' + $e.certified + ' at try ' + $i; break } elseif ($i % 5 -eq 0) { 'waiting ' + $i + ' ready=' + $e.ready + ' reason=' + $e.reason + ' model=' + $e.system.engine.model } }
$m = (Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:8741/api/models' -Headers @{ Cookie = $cookie } -TimeoutSec 8).Content | ConvertFrom-Json
'active=' + $m.active_tier + ' live=' + $m.live_tier + ' tiers=' + (($m.tiers | ForEach-Object { $_.id + ':' + $_.verification + ':' + $_.battery }) -join ' | ')
Start-Sleep -Seconds 2
Get-Process -Name covert-engine -ErrorAction SilentlyContinue | Select-Object Id,@{n='MB';e={[int]($_.WorkingSet64/1MB)}} | Format-Table -AutoSize | Out-String
& 'C:/Windows/System32/nvidia-smi.exe' --query-gpu=memory.used,memory.free --format=csv,noheader
'RAMfree_MiB=' + [int]((Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory/1024)