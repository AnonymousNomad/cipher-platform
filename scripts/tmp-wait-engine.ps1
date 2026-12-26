$ErrorActionPreference='SilentlyContinue'
# wait for the engine to load and the certified gate to pass
for ($i=0; $i -lt 40; $i++) {
  Start-Sleep -Seconds 3
  try {
    $tok = Get-Content 'E:\CipherHome\state\http-auth\operator.token' -Raw -ErrorAction SilentlyContinue
    $sess = Invoke-WebRequest -UseBasicParsing -Method POST -Uri 'http://127.0.0.1:8741/api/session/start' -Headers @{ Authorization = 'Bearer ' + $tok.Trim(); 'Content-Type' = 'application/json' } -Body '{}' -TimeoutSec 8
    $cookie = ($sess.Headers['Set-Cookie'] -join '; ').Split(';')[0]
    $j = $sess.Content | ConvertFrom-Json
    $eng = Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:8741/api/engine' -Headers @{ Cookie = $cookie } -TimeoutSec 8
    $e = $eng.Content | ConvertFrom-Json
    $ready = $e.ready; $reason = $e.reason; $built = $e.system.engine.build_id; $arch = $e.system.engine.arch_family; $mod = $e.system.engine.model; $cert = $e.certified; $load = $e.system.engine.load_ms
    'try ' + $i + ' ready=' + $ready + ' certified=' + $cert + ' reason=' + $reason + ' arch=' + $arch + ' model=' + $mod + ' build=' + $built + ' load_ms=' + $load
    if ($ready -eq $true) { break }
  } catch { 'err try ' + $i + ' ' + $_.Exception.Message }
}
'--- processes ---'
Get-Process -Name covert-engine -ErrorAction SilentlyContinue | Select-Object Id,@{n='MB';e={[int]($_.WorkingSet64/1MB)}},Path | Format-Table -AutoSize | Out-String
& 'C:/Windows/System32/nvidia-smi.exe' --query-gpu=memory.used,memory.free --format=csv,noheader
'--- engine log tail ---'
Get-Content 'E:\CipherHome\state\engine.log' -Tail 16 -ErrorAction SilentlyContinue