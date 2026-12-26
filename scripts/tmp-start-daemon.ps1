$ErrorActionPreference='SilentlyContinue'
$p = Start-Process -FilePath 'cmd.exe' -ArgumentList '/c','E:\pc-manager\scripts\cipher-service.cmd' -WindowStyle Hidden -PassThru
'launcher pid=' + $p.Id
for ($i=0; $i -lt 30; $i++) { Start-Sleep -Seconds 2; try { $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec 3 -Uri 'http://127.0.0.1:8741/health'; if ($r.StatusCode -eq 200) { 'health 200 at try ' + $i; $r.Content; break } } catch {} }
Get-Content 'E:\CipherHome\state\cipher-service.log' -Tail 12 -ErrorAction SilentlyContinue
Get-Content 'E:\CipherHome\state\cipher-service.err.log' -Tail 8 -ErrorAction SilentlyContinue