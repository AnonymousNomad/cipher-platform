$ErrorActionPreference='Continue'
Write-Output ("TIME_UTC=" + (Get-Date).ToUniversalTime().ToString('yyyy-MM-dd HH:mm:ss'))
$tok = (Get-Content -LiteralPath 'E:\CipherHome\state\http-auth\operator.token' -Raw).Trim()
$h = @{ Authorization = "Bearer $tok" }
try { $hp = Invoke-RestMethod -Uri 'http://127.0.0.1:8741/api/health' -Headers $h -TimeoutSec 5; $hj = $hp | ConvertTo-Json -Compress -Depth 5; Write-Output ("HEALTH=" + $hj.Substring(0,[Math]::Min(700,$hj.Length))) } catch { Write-Output ("HEALTH_ERR=" + $_.Exception.Message) }
$dp = Get-Process -Id 20700 -ErrorAction SilentlyContinue
if ($dp) { Write-Output "DAEMON_20700=alive" } else { Write-Output "DAEMON_20700=absent" }
Write-Output ("EDGE_COUNT=" + @(Get-Process msedge -ErrorAction SilentlyContinue).Count)
$e = Get-PSDrive E -ErrorAction SilentlyContinue
if ($e) { Write-Output ("E_FREE_GB=" + [Math]::Round($e.Free/1GB,1)) }
$l = Get-PSDrive L -ErrorAction SilentlyContinue
if ($l) { Write-Output ("L_FREE_GB=" + [Math]::Round($l.Free/1GB,1)) }
Set-Location 'E:\pc-manager'
Write-Output ("GIT_HEAD=" + ((git rev-parse --short HEAD 2>&1) | Out-String).Trim())
Write-Output ("GIT_DIRTY_COUNT=" + (@(git status --porcelain 2>&1)).Count)
Write-Output ("MODEL_DIR=" + ((@(Get-ChildItem -LiteralPath 'E:\models\qwen4-35b-a3b' -ErrorAction SilentlyContinue | ForEach-Object { $_.Name + ':' + [Math]::Round($_.Length/1GB,2) + 'GB' })) -join ','))