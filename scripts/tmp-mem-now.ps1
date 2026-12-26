$ErrorActionPreference='SilentlyContinue'
$os = Get-CimInstance Win32_OperatingSystem
'FreePhysical_MiB=' + [int]($os.FreePhysicalMemory/1024) + ' Total_MiB=' + [int]($os.TotalVisibleMemorySize/1024)
& 'E:/nodejs/node-v26.4.0-win-x64/node.exe' -e "const os=require('os'); console.log('node freemem MiB', Math.round(os.freemem()/1048576), 'total', Math.round(os.totalmem()/1048576))"
& 'C:/Windows/System32/nvidia-smi.exe' --query-gpu=memory.used,memory.free --format=csv,noheader
Get-Process | Sort-Object PrivateMemorySize64 -Descending | Select-Object -First 12 Id,ProcessName,@{n='Priv_MB';e={[int]($_.PrivateMemorySize64/1MB)}} | Format-Table -AutoSize | Out-String