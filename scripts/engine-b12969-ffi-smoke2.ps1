$ErrorActionPreference = 'Continue'
$smoke = 'E:\llama-bench\b12969-ffi-smoke'
$args = @('serve','--bind','127.0.0.1','--port','8799','--model','E:\models\lfm3-omni-2b\LFM3-Omni-2B-Q4_K_M.gguf','--ctx','2048','--threads','4','--batch','256','--ubatch','128','--device','cpu','--llama-dll',"$smoke\llama.dll",'--token-file',"$env:LOCALAPPDATA\covert-engine\token")
$p = Start-Process -FilePath "$smoke\covert-engine.exe" -ArgumentList $args -RedirectStandardOutput "$smoke\smoke-stdout2.txt" -RedirectStandardError "$smoke\smoke-stderr2.txt" -PassThru -WindowStyle Hidden
$bound = $false; $sw = [System.Diagnostics.Stopwatch]::StartNew()
while ($sw.ElapsedMilliseconds -lt 150000 -and -not $bound) {
  Start-Sleep -Milliseconds 700
  try { $c = New-Object System.Net.Sockets.TcpClient; $ar = $c.BeginConnect('127.0.0.1', 8799, $null, $null); if ($ar.AsyncWaitHandle.WaitOne(500) -and $c.Connected) { $bound = $true }; $c.Close() } catch {}
  if ($p.HasExited) { break }
}
$elapsed = [math]::Round($sw.ElapsedMilliseconds / 1000.0, 1)
$health = 'NOT_PROBED'; $models = 'NOT_PROBED'
if ($bound) {
  try { $h = Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:8799/health' -TimeoutSec 8; $health = "HTTP_$($h.StatusCode) $(($h.Content -replace '\s+',' '))".Substring(0, [Math]::Min(220, "HTTP_$($h.StatusCode) $(($h.Content -replace '\s+',' '))".Length)) } catch { $health = "PROBE_ERR $($_.Exception.Message)" }
  try { $m = Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:8799/v1/models' -TimeoutSec 8; $models = "HTTP_$($m.StatusCode) $(($m.Content -replace '\s+',' '))".Substring(0, [Math]::Min(220, "HTTP_$($m.StatusCode) $(($m.Content -replace '\s+',' '))".Length)) } catch { $models = "PROBE_ERR $($_.Exception.Message)" }
}
$exited = $p.HasExited; $exitCode = if ($exited) { $p.ExitCode } else { $null }
if (-not $exited) { Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue }
Start-Sleep -Milliseconds 900
$stray = @(Get-Process covert-engine -ErrorAction SilentlyContinue | Where-Object { $_.Id -ne 14404 })
if ($stray.Count -gt 0) { $stray | Stop-Process -Force }
$err = (Get-Content "$smoke\smoke-stderr2.txt" -Tail 6) -join ' | '
$out = (Get-Content "$smoke\smoke-stdout2.txt" -Tail 10) -join ' | '
$res = [ordered]@{ smoke = 'engine-b12969-ffi-round2'; bound = $bound; seconds = $elapsed; exited_during_wait = $exited; exit_code = $exitCode; health_probe = $health; models_probe = $models; resident_engine_pid_14404_alive = [bool](Get-Process -Id 14404 -ErrorAction SilentlyContinue); strays_left = 0; stderr_tail = $err; stdout_tail = $out; t = (Get-Date).ToUniversalTime().ToString('o') }
$res | ConvertTo-Json -Compress | Set-Content -LiteralPath "$smoke\smoke-result.json" -Encoding UTF8
$res | ConvertTo-Json