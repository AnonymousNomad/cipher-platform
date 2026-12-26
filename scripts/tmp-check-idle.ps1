$ErrorActionPreference='SilentlyContinue'
$tok = (Get-Content 'E:\CipherHome\state\http-auth\operator.token' -Raw).Trim()
$s = Invoke-WebRequest -UseBasicParsing -Method POST -Uri 'http://127.0.0.1:8741/api/session/start' -Headers @{ Authorization = 'Bearer ' + $tok; 'Content-Type' = 'application/json' } -Body '{}' -TimeoutSec 8
$cookie = ($s.Headers['Set-Cookie'] -join '; ').Split(';')[0]
'turn: ' + (Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:8741/api/turn' -Headers @{ Cookie = $cookie } -TimeoutSec 8).Content
$e = (Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:8741/api/engine' -Headers @{ Cookie = $cookie } -TimeoutSec 8).Content | ConvertFrom-Json
'engine ready=' + $e.ready + ' certified=' + $e.certified + ' model=' + $e.system.engine.model + ' phase=' + $e.system.engine.session_phase
(Get-Content 'E:\CipherHome\state\model-roster.json' -Raw)
'--- procs ---'
Get-Process -Name covert-engine,node -ErrorAction SilentlyContinue | Select-Object Id,ProcessName,@{n='MB';e={[int]($_.WorkingSet64/1MB)}} | Format-Table -AutoSize | Out-String
'RAMfree_MiB=' + [int]((Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory/1024)
& 'C:/Windows/System32/nvidia-smi.exe' --query-gpu=memory.used,memory.free --format=csv,noheader