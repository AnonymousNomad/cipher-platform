$ErrorActionPreference='SilentlyContinue'
'== procs =='
Get-Process -Name covert-engine,node,opencode -ErrorAction SilentlyContinue | Select-Object Id,ProcessName,@{n='WS_MB';e={[int]($_.WorkingSet64/1MB)}} | Format-Table -AutoSize | Out-String
'== listeners =='
Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue | Where-Object { $_.LocalPort -in 8741,8788,8796 } | Select-Object LocalAddress,LocalPort,OwningProcess | Format-Table -AutoSize | Out-String
'== evidence =='
Get-ChildItem 'E:\cipher-platform\evidence' -Filter 'r8b-*' -ErrorAction SilentlyContinue | Select-Object Name,Length,LastWriteTime | Format-Table -AutoSize | Out-String
'== mem =='
'FreeRAM_MiB=' + [int]((Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory/1024)
& 'C:\Windows\System32\nvidia-smi.exe' --query-gpu=memory.used,memory.free --format=csv,noheader
'== disks =='
Get-PSDrive C,E,L | Select-Object Name,@{n='FreeGB';e={[math]::Round($_.Free/1GB,2)}} | Format-Table -AutoSize | Out-String
'== git pc-manager =='
git -C 'E:\pc-manager' status --porcelain
git -C 'E:\pc-manager' log --oneline -2
'== git engine src =='
git -C 'E:\covert-engine-r7-src' status --porcelain
git -C 'E:\covert-engine-r7-src' log --oneline -2