$ErrorActionPreference='SilentlyContinue'
try { (Invoke-WebRequest -UseBasicParsing -TimeoutSec 5 -Uri 'http://127.0.0.1:8741/health').Content } catch { 'health err' }
$tok = (Get-Content 'E:\CipherHome\state\http-auth\operator.token' -Raw).Trim()
$s = Invoke-WebRequest -UseBasicParsing -Method POST -Uri 'http://127.0.0.1:8741/api/session/start' -Headers @{ Authorization = 'Bearer ' + $tok; 'Content-Type' = 'application/json' } -Body '{}' -TimeoutSec 8
$cookie = ($s.Headers['Set-Cookie'] -join '; ').Split(';')[0]
$e = (Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:8741/api/engine' -Headers @{ Cookie = $cookie } -TimeoutSec 8).Content | ConvertFrom-Json
'engine ready=' + $e.ready + ' certified=' + $e.certified + ' arch=' + $e.system.engine.arch_family + ' model=' + $e.system.engine.model + ' build=' + $e.system.engine.build_id
$a = (Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:8741/api/assets3d/state' -Headers @{ Cookie = $cookie } -TimeoutSec 30).Content | ConvertFrom-Json
'assets3d ready=' + $a.ready + ' gpu=' + $a.components.gpu.name
'--- procs ---'
Get-Process -Name covert-engine,python -ErrorAction SilentlyContinue | Select-Object Id,ProcessName,@{n='MB';e={[int]($_.WorkingSet64/1MB)}} | Format-Table -AutoSize | Out-String
'--- git ---'
git -C 'E:\pc-manager' status --porcelain
'HEAD=' + (git -C 'E:\pc-manager' rev-parse HEAD)
'remote=' + (git -C 'E:\pc-manager' ls-remote --heads origin feature/plum-circuit-r5-hands)
