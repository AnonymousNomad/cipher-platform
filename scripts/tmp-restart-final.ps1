$ErrorActionPreference='SilentlyContinue'
Set-Location 'E:\pc-manager'
& 'E:/nodejs/node-v26.4.0-win-x64/node.exe' src/main.mjs --stop 2>&1 | Select-Object -Last 1
Start-Sleep -Seconds 4
$p = Start-Process -FilePath 'cmd.exe' -ArgumentList '/c','E:\pc-manager\scripts\cipher-service.cmd' -WindowStyle Hidden -PassThru
for ($i=0; $i -lt 40; $i++) { Start-Sleep -Seconds 2; try { $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec 3 -Uri 'http://127.0.0.1:8741/health'; if ($r.StatusCode -eq 200) { 'health: ' + $r.Content; break } } catch {} }
$tok = (Get-Content 'E:\CipherHome\state\http-auth\operator.token' -Raw).Trim()
$s = Invoke-WebRequest -UseBasicParsing -Method POST -Uri 'http://127.0.0.1:8741/api/session/start' -Headers @{ Authorization = 'Bearer ' + $tok; 'Content-Type' = 'application/json' } -Body '{}' -TimeoutSec 8
$cookie = ($s.Headers['Set-Cookie'] -join '; ').Split(';')[0]
for ($i=0; $i -lt 60; $i++) { Start-Sleep -Seconds 3; $e = (Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:8741/api/engine' -Headers @{ Cookie = $cookie } -TimeoutSec 8).Content | ConvertFrom-Json; if ($e.ready -eq $true) { 'engine ready certified=' + $e.certified + ' model=' + $e.system.engine.model + ' build=' + $e.system.engine.build_id; break } }
$m = (Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:8741/api/models' -Headers @{ Cookie = $cookie } -TimeoutSec 8).Content | ConvertFrom-Json
'active=' + $m.active_tier + ' tiers=' + (($m.tiers | ForEach-Object { $_.id + ':' + $_.verification + ':' + $_.battery }) -join ' | ')
Get-Content 'E:\CipherHome\state\tui-selection.json' -ErrorAction SilentlyContinue
Get-Process -Name covert-engine -ErrorAction SilentlyContinue | Select-Object Id,@{n='MB';e={[int]($_.WorkingSet64/1MB)}} | Format-Table -AutoSize | Out-String
'RAMfree_MiB=' + [int]((Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory/1024)
& 'C:/Windows/System32/nvidia-smi.exe' --query-gpu=memory.used,memory.free --format=csv,noheader
git -C 'E:\pc-manager' status --porcelain