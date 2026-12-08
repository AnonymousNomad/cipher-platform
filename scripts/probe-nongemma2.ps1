$ErrorActionPreference = 'Continue'
$exe = 'E:\covert-engine-r7\covert-engine.exe'
$tok = Join-Path $env:LOCALAPPDATA 'covert-engine\token'
$logdir = 'E:\cipher-platform\logs'
$argList = @('serve','--bind','127.0.0.1','--port','8791',
 '--model','E:\models\lfm3-omni-2b\LFM3-Omni-2B-Q4_K_M.gguf',
 '--ctx','2048','--threads','8','--batch','256','--ubatch','128',
 '--device','cpu','--n-gpu-layers','0',
 '--llama-dll','E:\covert-engine-r7\llama.dll',
 '--token-file',$tok)
$sp = @{
  FilePath = $exe
  ArgumentList = $argList
  WorkingDirectory = 'E:\covert-engine-r7'
  RedirectStandardOutput = (Join-Path $logdir 'probe-ng2-stdout.log')
  RedirectStandardError = (Join-Path $logdir 'probe-ng2-stderr.log')
  PassThru = $true
  WindowStyle = 'Hidden'
}
$p = Start-Process @sp
Set-Content -LiteralPath (Join-Path $logdir 'probe-ng2-pid.txt') -Value ('PID=' + $p.Id) -Encoding ascii
Write-Output ('STARTED pid=' + $p.Id)
$ok = $false
for($i=0; $i -lt 90; $i++){
  Start-Sleep -Seconds 2
  $p.Refresh()
  if($p.HasExited){ Write-Output ('PROCESS_EXITED code=' + $p.ExitCode); break }
  try {
    $h = Invoke-RestMethod -Uri 'http://127.0.0.1:8791/health' -TimeoutSec 5
    if($h){ $ok = $true; Write-Output ('HEALTH_OK ' + ($h | ConvertTo-Json -Compress)); break }
  } catch { }
}
if(-not $ok){ Write-Output 'HEALTH_NOT_REACHED' }
$p.Refresh()
Write-Output ('ALIVE=' + (-not $p.HasExited))
