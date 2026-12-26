$ErrorActionPreference='SilentlyContinue'
Set-Location 'E:\pc-manager'
$p = Start-Process -FilePath 'cmd.exe' -ArgumentList '/c','E:\pc-manager\scripts\cipher-service.cmd' -WindowStyle Hidden -PassThru
for ($i=0; $i -lt 40; $i++) { Start-Sleep -Seconds 2; try { $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec 3 -Uri 'http://127.0.0.1:8741/health'; if ($r.StatusCode -eq 200) { 'health: ' + $r.Content; break } } catch {} }
$tok = (Get-Content 'E:\CipherHome\state\http-auth\operator.token' -Raw).Trim()
$s = Invoke-WebRequest -UseBasicParsing -Method POST -Uri 'http://127.0.0.1:8741/api/session/start' -Headers @{ Authorization = 'Bearer ' + $tok; 'Content-Type' = 'application/json' } -Body '{}' -TimeoutSec 8
$cookie = ($s.Headers['Set-Cookie'] -join '; ').Split(';')[0]
for ($i=0; $i -lt 60; $i++) { Start-Sleep -Seconds 3; $e = (Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:8741/api/engine' -Headers @{ Cookie = $cookie } -TimeoutSec 8).Content | ConvertFrom-Json; if ($e.ready -eq $true) { 'engine ready certified=' + $e.certified + ' model=' + $e.system.engine.model; break } }
$m = (Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:8741/api/models' -Headers @{ Cookie = $cookie } -TimeoutSec 8).Content | ConvertFrom-Json
'active=' + $m.active_tier + ' tiers=' + (($m.tiers | ForEach-Object { $_.id + ':' + $_.ready + ':' + $_.verification }) -join ' | ')
'FreeRAM: ' + [int]((Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory/1024) + ' MiB'
& 'E:/nodejs/node-v26.4.0-win-x64/node.exe' -e "console.log('node freemem MiB', Math.round(require('os').freemem()/1048576))"
& 'C:/Windows/System32/nvidia-smi.exe' --query-gpu=memory.used,memory.free --format=csv,noheader