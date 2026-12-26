param([string]$Signal='E:\CipherHome\state\computer-use-overlay.signal', [string]$PidFile='E:\CipherHome\state\computer-use-overlay.pid')
$ErrorActionPreference='Continue'
[IO.File]::WriteAllText($Signal, [string][DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds())
if(Test-Path $PidFile){ Remove-Item $PidFile -Force }
$args = @('-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-WindowStyle','Hidden','-File','E:\pc-manager\src\capabilities\ps\computer-overlay.ps1','-Signal',$Signal,'-PidFile',$PidFile)
$p = Start-Process -FilePath 'powershell.exe' -ArgumentList $args -PassThru -WindowStyle Hidden
Start-Sleep -Seconds 4
'spawned_pid=' + $p.Id
'has_exited=' + $p.HasExited
if($p.HasExited){ 'exit_code=' + $p.ExitCode }
$pf = Get-Content $PidFile -Raw -ErrorAction SilentlyContinue
'pidfile=' + $pf
if($pf){ $alive = @(Get-Process -Id ([int]$pf.Trim()) -ErrorAction SilentlyContinue).Count; 'host_alive=' + $alive }