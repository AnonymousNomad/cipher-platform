$ErrorActionPreference='SilentlyContinue'
Set-Location 'E:\pc-manager'
& 'E:/nodejs/node-v26.4.0-win-x64/node.exe' src/main.mjs --stop 2>&1 | Select-Object -Last 1
Start-Sleep -Seconds 4
$p = Start-Process -FilePath 'cmd.exe' -ArgumentList '/c','E:\pc-manager\scripts\cipher-service.cmd' -WindowStyle Hidden -PassThru
for ($i=0; $i -lt 40; $i++) { Start-Sleep -Seconds 2; try { $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec 3 -Uri 'http://127.0.0.1:8741/health'; if ($r.StatusCode -eq 200) { 'health: ' + $r.Content; break } } catch {} }