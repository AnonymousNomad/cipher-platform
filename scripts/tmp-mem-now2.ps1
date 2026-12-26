$ErrorActionPreference='SilentlyContinue'
'FreeRAM: ' + [int]((Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory/1024) + ' MiB'
& 'E:/nodejs/node-v26.4.0-win-x64/node.exe' -e "console.log('node freemem MiB', Math.round(require('os').freemem()/1048576))"
& 'C:/Windows/System32/nvidia-smi.exe' --query-gpu=memory.used,memory.free --format=csv,noheader
Get-Process -Name covert-engine,opencode-cli -ErrorAction SilentlyContinue | Select-Object Id,ProcessName,@{n='MB';e={[int]($_.WorkingSet64/1MB)}} | Format-Table -AutoSize | Out-String
Get-Process -Name node -ErrorAction SilentlyContinue | Where-Object { $_.WorkingSet64 -gt 30MB } | Select-Object Id,@{n='MB';e={[int]($_.WorkingSet64/1MB)}} | Format-Table -AutoSize | Out-String