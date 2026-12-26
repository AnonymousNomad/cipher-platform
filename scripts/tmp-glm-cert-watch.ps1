Get-Content 'E:/cipher-platform/evidence/glm-certify-20261223.log' -Tail 8 -ErrorAction SilentlyContinue
Get-Process -Name covert-engine -ErrorAction SilentlyContinue | Select-Object Id,@{n='MB';e={[int]($_.WorkingSet64/1MB)}} | Format-Table -AutoSize | Out-String
'FreeRAM: ' + [int]((Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory/1024) + ' MiB'
& 'C:/Windows/System32/nvidia-smi.exe' --query-gpu=memory.used,memory.free --format=csv,noheader