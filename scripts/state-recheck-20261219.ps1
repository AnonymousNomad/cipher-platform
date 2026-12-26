$ErrorActionPreference='Continue'
Write-Output ("TIME_UTC=" + (Get-Date).ToUniversalTime().ToString('yyyy-MM-dd HH:mm:ss'))
try { $h = Invoke-RestMethod -Uri 'http://127.0.0.1:8741/api/health' -TimeoutSec 5; $hj = $h | ConvertTo-Json -Compress -Depth 5; Write-Output ("HEALTH=" + $hj.Substring(0,[Math]::Min(700,$hj.Length))) } catch { Write-Output ("HEALTH_ERR=" + $_.Exception.Message) }
Write-Output ("EDGE_COUNT=" + @(Get-Process msedge -ErrorAction SilentlyContinue).Count)
$dp = Get-Process -Id 20700 -ErrorAction SilentlyContinue
if ($dp) { Write-Output ("DAEMON_20700=alive start=" + $dp.StartTime.ToString('o')) } else { Write-Output "DAEMON_20700=absent" }
Write-Output ("NODE_PIDS=" + ((@(Get-Process node -ErrorAction SilentlyContinue | ForEach-Object { $_.Id })) -join ','))
try { Write-Output ("SESSION=" + (Get-Content -LiteralPath 'E:/CipherHome/state/computer-use-session.json' -Raw)) } catch { Write-Output "SESSION_ERR" }
Write-Output ("STATE_FILES=" + ((@(Get-ChildItem -LiteralPath 'E:/CipherHome/state' -ErrorAction SilentlyContinue | Where-Object { $_.Name -match 'overlay|cursor|computer' } | ForEach-Object { $_.Name + ':' + $_.Length })) -join ','))
$tok = (Get-Content -LiteralPath 'E:/CipherHome/state/http-auth/operator.token' -Raw).Trim()
$hh = @{ Authorization = "Bearer $tok" }
try { $p = Invoke-RestMethod -Uri 'http://127.0.0.1:8741/api/pending' -Headers $hh -TimeoutSec 5; $pj = ($p | ConvertTo-Json -Compress -Depth 6); Write-Output ("PENDING=" + $pj.Substring(0,[Math]::Min(400,$pj.Length))) } catch { Write-Output ("PENDING_ERR=" + $_.Exception.Message) }
Set-Location 'E:/pc-manager'
Write-Output ("GIT_HEAD=" + ((git rev-parse --short HEAD 2>&1) | Out-String).Trim())
Write-Output ("GIT_DIRTY_COUNT=" + (@(git status --porcelain 2>&1)).Count)
Write-Output ("EVIDENCE=" + ((@(Get-ChildItem -LiteralPath 'E:/cipher-platform/evidence/cu-phaseb/20261219' -ErrorAction SilentlyContinue | ForEach-Object { $_.Name })) -join ','))
Write-Output ("C2_FRAMES=" + (@(Get-ChildItem -LiteralPath 'E:/cipher-platform/evidence/cu-phaseb/20261219/continuous2' -Filter '*.png' -ErrorAction SilentlyContinue)).Count)