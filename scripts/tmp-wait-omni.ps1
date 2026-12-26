$ErrorActionPreference='SilentlyContinue'
$tok = (Get-Content 'E:\CipherHome\state\http-auth\operator.token' -Raw).Trim()
for ($i=0; $i -lt 40; $i++) {
  Start-Sleep -Seconds 3
  try {
    $s = Invoke-WebRequest -UseBasicParsing -Method POST -Uri 'http://127.0.0.1:8741/api/session/start' -Headers @{ Authorization = 'Bearer ' + $tok; 'Content-Type' = 'application/json' } -Body '{}' -TimeoutSec 8
    $cookie = ($s.Headers['Set-Cookie'] -join '; ').Split(';')[0]
    $e = (Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:8741/api/engine' -Headers @{ Cookie = $cookie } -TimeoutSec 8).Content | ConvertFrom-Json
    if ($e.ready -eq $true -and $e.system.engine.model -like 'LFM3*') { 'READY on ' + $e.system.engine.model + ' certified=' + $e.certified + ' at try ' + $i; break }
  } catch {}
}
Set-Location 'E:\pc-manager'
& 'E:/nodejs/node-v26.4.0-win-x64/node.exe' src/tui/main.mjs --check --no-color 2>&1 | Select-Object -Last 2