$ErrorActionPreference='SilentlyContinue'
'== comfy/3d dirs =='
Get-ChildItem E:\,L:\,C:\Users\Grey_ -Directory -ErrorAction SilentlyContinue | Where-Object { $_.Name -match 'comfy|stable|trellis|hunyuan|blender|forge|a1111|python' } | Select-Object FullName | Format-Table -AutoSize | Out-String
'== python =='
Get-Command python,python3,py -ErrorAction SilentlyContinue | Select-Object Name,Source | Format-Table -AutoSize | Out-String
'== models dirs =='
Get-ChildItem E:\models -Directory -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Name
'== z-image =='
Get-ChildItem E:\models\z-image-turbo -ErrorAction SilentlyContinue | Select-Object Name,@{n='GB';e={[math]::Round($_.Length/1GB,2)}} | Format-Table -AutoSize | Out-String
'== gpu driver/cuda =='
& 'C:\Windows\System32\nvidia-smi.exe' --query-gpu=name,memory.total,driver_version --format=csv,noheader
'== disk =='
Get-PSDrive C,E,L | Select-Object Name,@{n='FreeGB';e={[math]::Round($_.Free/1GB,2)}} | Format-Table -AutoSize | Out-String