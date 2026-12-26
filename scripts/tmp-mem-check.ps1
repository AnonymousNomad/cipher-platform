$ErrorActionPreference='SilentlyContinue'
'--- top RAM processes ---'
Get-Process | Sort-Object WorkingSet64 -Descending | Select-Object -First 14 Id,ProcessName,@{n='WS_MB';e={[int]($_.WorkingSet64/1MB)}},@{n='Priv_MB';e={[int]($_.PrivateMemorySize64/1MB)}} | Format-Table -AutoSize | Out-String
$os = Get-CimInstance Win32_OperatingSystem
'TotalVisible=' + [int]($os.TotalVisibleMemorySize/1024) + ' MiB; FreePhysical=' + [int]($os.FreePhysicalMemory/1024) + ' MiB'
'--- supervisors ---'
Get-Content 'E:/CipherHome/state/engine.log' -Tail 4