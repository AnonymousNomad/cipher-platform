$ErrorActionPreference = 'Continue'
$smoke = 'E:\llama-bench\b12969-ffi-smoke'
if (-not (Test-Path $smoke)) { New-Item -ItemType Directory -Path $smoke | Out-Null; Copy-Item 'E:\covert-engine-r7\covert-engine.exe' $smoke; Copy-Item 'E:\llama-bench\b12969-vulkan\*.dll' $smoke }
$args = @('serve','--bind','127.0.0.1','--port','8799','--model','E:\models\lfm3-omni-2b\LFM3-Omni-2B-Q4_K_M.gguf','--ctx','2048','--threads','4','--batch','256','--ubatch','128','--device','cpu','--llama-dll',"$smoke\llama.dll",'--token-file',"$env:LOCALAPPDATA\covert-engine\token")
$p = Start-Process -FilePath "$smoke\covert-engine.exe" -ArgumentList $args -RedirectStandardOutput "$smoke\smoke-stdout.txt" -RedirectStandardError "$smoke\smoke-stderr.txt" -PassThru -WindowStyle Hidden
$bound = $false; $sw = [System.Diagnostics.Stopwatch]::StartNew()
while ($sw.ElapsedMilliseconds -lt 60000 -and -not $bound) {
  Start-Sleep -Milliseconds 700
  try { $c = New-Object System.Net.Sockets.TcpClient; $ar = $c.BeginConnect('127.0.0.1', 8799, $null, $null); if ($ar.AsyncWaitHandle.WaitOne(500) -and $c.Connected) { $bound = $true }; $c.Close() } catch {}
  if ($p.HasExited) { break }
}
$elapsed = [math]::Round($sw.ElapsedMilliseconds / 1000.0, 1)
$health = 'NOT_PROBED'; if ($bound) { try { $h = Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:8799/health' -TimeoutSec 5; $health = "HTTP_$($h.StatusCode) $($h.Content)" } catch { $health = "PROBE_ERR $($_.Exception.Message)" } }
Start-Sleep -Milliseconds 500
$exited = $p.HasExited; $exitCode = if ($exited) { $p.ExitCode } else { $null }
if (-not $exited) { Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue }
Start-Sleep -Milliseconds 800
$left = @(Get-Process covert-engine -ErrorAction SilentlyContinue | Where-Object { $_.Id -ne 14404 }).Count
if ($left -gt 0) { Get-Process covert-engine -ErrorAction SilentlyContinue | Where-Object { $_.Id -ne 14404 } | Stop-Process -Force }
$err = if (Test-Path "$smoke\smoke-stderr.txt") { (Get-Content "$smoke\smoke-stderr.txt" -Tail 12) -join ' | ' } else { '' }
$out = if (Test-Path "$smoke\smoke-stdout.txt") { (Get-Content "$smoke\smoke-stdout.txt" -Tail 12) -join ' | ' } else { '' }
$res = [ordered]@{ smoke = 'engine-b12969-ffi'; wrapper = 'E:/covert-engine-r7/covert-engine.exe (same binary as certified r7)'; llama_dll = 'b12969 74e7f4465 vulkan-x64'; model = 'LFM3-Omni-2B-Q4_K_M.gguf cpu-only'; port = 8799; bound = $bound; seconds = $elapsed; exited_during_wait = $exited; exit_code = $exitCode; health_probe = $health; resident_engine_pid_14404_alive = [bool](Get-Process -Id 14404 -ErrorAction SilentlyContinue); stderr_tail = $err; stdout_tail = $out; t = (Get-Date).ToUniversalTime().ToString('o') }
$res | ConvertTo-Json -Compress | Set-Content -LiteralPath "$smoke\smoke-result.json" -Encoding UTF8
$res | ConvertTo-Json