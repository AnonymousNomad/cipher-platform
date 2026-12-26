$f = 'E:/cipher-platform/evidence/r8b-glm-ngl23-ctx2048.log'
if (Test-Path $f) { Get-Content $f -Tail 6 } else { 'no log' }
Get-Process -Name covert-engine -ErrorAction SilentlyContinue | Select-Object Id,@{n='MB';e={[int]($_.WorkingSet64/1MB)}} | Format-Table -AutoSize | Out-String
'FreeRAM: ' + [int]((Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory/1024) + ' MiB'
& 'C:/Windows/System32/nvidia-smi.exe' --query-gpu=memory.used,memory.free --format=csv,noheader