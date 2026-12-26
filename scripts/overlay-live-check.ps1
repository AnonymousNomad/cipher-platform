$ErrorActionPreference='Continue'
$sig='E:\CipherHome\state\computer-use-overlay.signal'
$pf='E:\CipherHome\state\computer-use-overlay.pid'
[IO.File]::WriteAllText($sig, [string][DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds())
if(Test-Path $pf){ Remove-Item $pf -Force }
$args=@('-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File','E:\pc-manager\src\capabilities\ps\computer-overlay.ps1','-Signal',$sig,'-PidFile',$pf)
$p=Start-Process -FilePath 'powershell.exe' -ArgumentList $args -PassThru -WindowStyle Hidden
Start-Sleep -Milliseconds 900
$proc=Get-Process -Id $p.Id -ErrorAction SilentlyContinue
'alive=' + ($proc -ne $null)
if($proc){ 'mainWindowHandle=' + $proc.MainWindowHandle; 'title=' + $proc.MainWindowTitle }
& 'E:\cipher-platform\scripts\cu-live-frames.ps1' -OutDir 'E:\cipher-platform\evidence\flash-live' -Count 1 -IntervalMs 50 | Out-Null
'CAPTURED'
Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue