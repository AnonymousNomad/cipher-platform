$ErrorActionPreference='SilentlyContinue'
Get-Process -Name python,node,covert-engine -ErrorAction SilentlyContinue | Select-Object Id,ProcessName,@{n='MB';e={[int]($_.WorkingSet64/1MB)}},StartTime | Sort-Object StartTime -Descending | Select-Object -First 12 | Format-Table -AutoSize | Out-String -Width 160
'RAMfree=' + [int]((Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory/1024)
& 'C:/Windows/System32/nvidia-smi.exe' --query-gpu=memory.used,memory.free --format=csv,noheader
'torch_installed=' + (Test-Path 'E:/asset3d/venv/Lib/site-packages/torch/__init__.py')
'E_freeGB=' + [math]::Round((Get-PSDrive E).Free/1GB,2)
'C_freeGB=' + [math]::Round((Get-PSDrive C).Free/1GB,2)
'torch_files=' + (Get-ChildItem 'E:/asset3d/venv/Lib/site-packages' -Name -ErrorAction SilentlyContinue | Where-Object { $_ -match 'torch|nvidia' } | Measure-Object).Count
if (Test-Path 'E:/asset3d/venv/Lib/site-packages') { Get-ChildItem 'E:/asset3d/venv/Lib/site-packages' -Name | Where-Object { $_ -match 'torch|nvidia' } | Select-Object -First 20 }
git -C 'E:\pc-manager' status --porcelain