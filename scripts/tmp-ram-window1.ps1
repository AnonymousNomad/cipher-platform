$ErrorActionPreference='SilentlyContinue'
'--- stop daemon ---'
Set-Location 'E:\pc-manager'
& 'E:/nodejs/node-v26.4.0-win-x64/node.exe' src/main.mjs --stop 2>&1 | Select-Object -Last 2
Start-Sleep -Seconds 4
'--- processes to close ---'
Get-Process -Name opencode,opencode-cli,agy -ErrorAction SilentlyContinue | Select-Object Id,ProcessName,@{n='MB';e={[int]($_.WorkingSet64/1MB)}} | Format-Table -AutoSize | Out-String
'--- closing opencode ---'
Get-Process -Name opencode,opencode-cli -ErrorAction SilentlyContinue | ForEach-Object { try { $_.CloseMainWindow() | Out-Null } catch {} }
Start-Sleep -Seconds 2
Get-Process -Name opencode,opencode-cli -ErrorAction SilentlyContinue | ForEach-Object { try { Stop-Process -Id $_.Id -Force -ErrorAction SilentlyContinue } catch {} }
Start-Sleep -Seconds 2
'opencode left: ' + (Get-Process -Name opencode,opencode-cli -ErrorAction SilentlyContinue | Measure-Object).Count
'FreeRAM after stop/close: ' + [int]((Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory/1024) + ' MiB'
& 'C:/Windows/System32/nvidia-smi.exe' --query-gpu=memory.used,memory.free --format=csv,noheader
'--- leftover engine ---'
Get-Process -Name covert-engine -ErrorAction SilentlyContinue | Select-Object Id | Format-Table -AutoSize | Out-String