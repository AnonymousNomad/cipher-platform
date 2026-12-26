$ErrorActionPreference='Stop'
$dir='E:\CipherHome\workspace\cira-cu-task'
New-Item -ItemType Directory -Force -Path $dir | Out-Null
$f=Join-Path $dir 'TARGET-CLICK-ME.txt'
Set-Content -LiteralPath $f -Value 'CIPHER-CU-TARGET-4417' -Encoding utf8
Start-Process notepad.exe -ArgumentList $f
Start-Sleep -Seconds 3
'OPENED ' + $f