$ErrorActionPreference='SilentlyContinue'
'--- certify log ---'
Get-Content 'E:/cipher-platform/evidence/bolt-certify-20261222.log' -Tail 10
'--- processes ---'
Get-Process -Name covert-engine -ErrorAction SilentlyContinue | Select-Object Id,@{n='MB';e={[int]($_.WorkingSet64/1MB)}} | Format-Table -AutoSize | Out-String
Get-Process -Name node -ErrorAction SilentlyContinue | Where-Object { $_.WorkingSet64 -gt 40MB } | Select-Object Id,@{n='MB';e={[int]($_.WorkingSet64/1MB)}} | Format-Table -AutoSize | Out-String
'RAMfree=' + [int]((Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory/1024)
& 'C:/Windows/System32/nvidia-smi.exe' --query-gpu=memory.used,memory.free --format=csv,noheader
'--- engine log tail ---'
Get-Content 'E:/CipherHome/state/engine.log' -Tail 6