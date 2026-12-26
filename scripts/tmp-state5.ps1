$ErrorActionPreference='SilentlyContinue'
'--- last decision ids ---'
(Select-String -Path 'E:/cipher-platform/decisions/DECISION_LOG.md' -Pattern '^## D[0-9]+' | Select-Object -Last 4).Line
'--- processes ---'
Get-Process -Name covert-engine,python,node -ErrorAction SilentlyContinue | Select-Object Id,ProcessName,@{n='MB';e={[int]($_.WorkingSet64/1MB)}} | Format-Table -AutoSize | Out-String
'RAMfree_MiB=' + [int]((Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory/1024)
& 'C:/Windows/System32/nvidia-smi.exe' --query-gpu=memory.used,memory.free --format=csv,noheader
Get-PSDrive C,E,L | Select-Object Name,@{n='FreeGB';e={[math]::Round($_.Free/1GB,2)}} | Format-Table -AutoSize | Out-String
'--- health ---'
try { (Invoke-WebRequest -UseBasicParsing -TimeoutSec 4 -Uri 'http://127.0.0.1:8741/health').Content } catch { 'health err ' + $_.Exception.Message }
'--- git ---'
git -C 'E:\pc-manager' status --porcelain
git -C 'E:\pc-manager' log --oneline -3
git -C 'E:\pc-manager' ls-remote --heads origin feature/plum-circuit-r5-hands