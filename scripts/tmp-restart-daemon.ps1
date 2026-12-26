$ErrorActionPreference='Continue'
Set-Location 'E:\pc-manager'
& 'E:/nodejs/node-v26.4.0-win-x64/node.exe' src/main.mjs --stop 2>&1 | Select-Object -Last 3
Start-Sleep -Seconds 4
'port after stop: ' + (Test-NetConnection -ComputerName 127.0.0.1 -Port 8741 -WarningAction SilentlyContinue).TcpTestSucceeded
Get-Process -Name covert-engine -ErrorAction SilentlyContinue | Select-Object Id | Format-Table -AutoSize | Out-String
$p = Start-Process -FilePath 'cmd.exe' -ArgumentList '/c','E:\pc-manager\scripts\cipher-service.cmd' -WindowStyle Hidden -PassThru
'launcher pid ' + $p.Id
for ($i=0; $i -lt 40; $i++) { Start-Sleep -Seconds 2; try { $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec 3 -Uri 'http://127.0.0.1:8741/health'; if ($r.StatusCode -eq 200) { 'health 200 at try ' + $i; break } } catch {} }
$tok = (Get-Content 'E:\CipherHome\state\http-auth\operator.token' -Raw).Trim()
$s = Invoke-WebRequest -UseBasicParsing -Method POST -Uri 'http://127.0.0.1:8741/api/session/start' -Headers @{ Authorization = 'Bearer ' + $tok; 'Content-Type' = 'application/json' } -Body '{}' -TimeoutSec 8
$cookie = ($s.Headers['Set-Cookie'] -join '; ').Split(';')[0]
for ($i=0; $i -lt 60; $i++) { Start-Sleep -Seconds 3; $e = (Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:8741/api/engine' -Headers @{ Cookie = $cookie } -TimeoutSec 8).Content | ConvertFrom-Json; if ($e.ready -eq $true) { 'engine ready at try ' + $i + ' certified=' + $e.certified + ' model=' + $e.system.engine.model; break } else { if ($i % 5 -eq 0) { 'waiting ' + $i + ' reason=' + $e.reason } } }
$m = (Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:8741/api/models' -Headers @{ Cookie = $cookie } -TimeoutSec 8).Content | ConvertFrom-Json
'tiers: ' + (($m.tiers | ForEach-Object { $_.id + ':' + $_.ready }) -join ', ') + ' | active=' + $m.active_tier + ' live=' + $m.live_tier