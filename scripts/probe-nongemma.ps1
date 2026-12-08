$ErrorActionPreference = 'Continue'
$exe = 'E:\covert-engine-r7\covert-engine.exe'
$tok = Join-Path $env:LOCALAPPDATA 'covert-engine\token'
$logdir = 'E:\cipher-platform\logs'
$argList = @('serve','--bind','127.0.0.1','--port','8790',
 '--model','E:\models\lfm2.5-1.2b-instruct\LFM2.5-1.2B-Instruct-Q8_0.gguf',
 '--ctx','2048','--threads','8','--batch','256','--ubatch','128',
 '--device','vulkan','--n-gpu-layers','99',
 '--llama-dll','E:\covert-engine-r7\llama.dll',
 '--token-file',$tok)
$sp = @{
  FilePath = $exe
  ArgumentList = $argList
  WorkingDirectory = 'E:\covert-engine-r7'
  RedirectStandardOutput = (Join-Path $logdir 'probe-ng-stdout.log')
  RedirectStandardError = (Join-Path $logdir 'probe-ng-stderr.log')
  PassThru = $true
  WindowStyle = 'Hidden'
}
$p = Start-Process @sp
Set-Content -LiteralPath (Join-Path $logdir 'probe-ng-pid.txt') -Value ('PID=' + $p.Id) -Encoding ascii
Write-Output ('STARTED pid=' + $p.Id)
$ok = $false
for($i=0; $i -lt 60; $i++){
  Start-Sleep -Seconds 2
  $p.Refresh()
  if($p.HasExited){ Write-Output ('PROCESS_EXITED code=' + $p.ExitCode); break }
  try {
    $h = Invoke-RestMethod -Uri 'http://127.0.0.1:8790/health' -TimeoutSec 5
    if($h){ $ok = $true; Write-Output ('HEALTH_OK ' + ($h | ConvertTo-Json -Compress)); break }
  } catch { }
}
if(-not $ok){ Write-Output 'HEALTH_NOT_REACHED' }
$p.Refresh()
Write-Output ('ALIVE=' + (-not $p.HasExited))
