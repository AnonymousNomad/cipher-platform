$ErrorActionPreference='Continue'
$sig='E:\CipherHome\state\computer-use-overlay.signal'
$pf='E:\CipherHome\state\computer-use-overlay.pid'
[IO.File]::WriteAllText($sig, [string][DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds())
if(Test-Path $pf){ Remove-Item $pf -Force }
$args=@('-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File','E:\pc-manager\src\capabilities\ps\computer-overlay.ps1','-Signal',$sig,'-PidFile',$pf)
$out='E:\cipher-platform\evidence\overlay-host-out.txt'
$err='E:\cipher-platform\evidence\overlay-host-err.txt'
$p=Start-Process -FilePath 'powershell.exe' -ArgumentList $args -PassThru -WindowStyle Hidden -RedirectStandardOutput $out -RedirectStandardError $err
for($i=0;$i -lt 12;$i++){ Start-Sleep -Milliseconds 250; $p.Refresh(); if($p.HasExited){ break } }
'exited=' + $p.HasExited
if($p.HasExited){ 'exit_code=' + $p.ExitCode }
'STDOUT:'; if(Test-Path $out){ (Get-Content $out -Raw) }
'STDERR:'; if(Test-Path $err){ (Get-Content $err -Raw) }