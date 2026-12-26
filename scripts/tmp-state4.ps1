$ErrorActionPreference='SilentlyContinue'
$tmp = $env:TEMP
'TEMP=' + $tmp
Get-ChildItem $tmp -Directory | Sort-Object LastWriteTime -Descending | Select-Object -First 12 Name,LastWriteTime | Format-Table -AutoSize | Out-String
'pip-* dirs:'
Get-ChildItem $tmp -Directory -Filter 'pip-*' | ForEach-Object { $s = (Get-ChildItem $_.FullName -Recurse -File -ErrorAction SilentlyContinue | Measure-Object Length -Sum).Sum; [pscustomobject]@{ Name=$_.Name; MB=[int]($s/1MB) } } | Format-Table -AutoSize | Out-String
'pip cache:'
& 'E:/Python311/python.exe' -m pip cache info 2>&1 | Select-Object -First 8
'E:/asset3d:'
Get-ChildItem 'E:/asset3d' -Force | Select-Object Name,LastWriteTime | Format-Table -AutoSize | Out-String
Get-ChildItem 'E:/asset3d/venv/Lib/site-packages' -Name | Select-Object -First 30