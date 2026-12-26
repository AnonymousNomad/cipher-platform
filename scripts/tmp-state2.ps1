$ErrorActionPreference='SilentlyContinue'
Get-Process -Name covert-engine,python -ErrorAction SilentlyContinue | Select-Object Id,ProcessName,@{n='MB';e={[int]($_.WorkingSet64/1MB)}} | Format-Table -AutoSize | Out-String
'FreeRAM_MiB=' + [int]((Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory/1024)
& 'C:/Windows/System32/nvidia-smi.exe' --query-gpu=memory.used,memory.free --format=csv,noheader
Get-PSDrive C,E,L | Select-Object Name,@{n='FreeGB';e={[math]::Round($_.Free/1GB,2)}} | Format-Table -AutoSize | Out-String
Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue | Where-Object { $_.LocalPort -in 8741,8788,8796,8188 } | Select-Object LocalPort,OwningProcess | Format-Table -AutoSize | Out-String
git -C 'E:\pc-manager' status --porcelain