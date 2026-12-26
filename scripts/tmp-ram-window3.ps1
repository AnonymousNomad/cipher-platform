$ErrorActionPreference='SilentlyContinue'
Set-Location 'E:\pc-manager'
& 'E:/nodejs/node-v26.4.0-win-x64/node.exe' src/main.mjs --stop 2>&1 | Select-Object -Last 1
Start-Sleep -Seconds 4
Add-Type -Namespace TWin -Name Ps -MemberDefinition '[DllImport("psapi.dll", SetLastError=true)] public static extern bool EmptyWorkingSet(IntPtr hProcess);'
$skip = @('MiniMax Code','msedgewebview2','MsMpEng','dwm','csrss','wininit','winlogon','services','lsass','smss','Registry','MemCompression','System','Idle','Secure System','svchost','spoolsv','fontdrvhost','conhost','TextInputHost')
Get-Process | Where-Object { $_.WorkingSet64 -gt 15MB -and $skip -notcontains $_.ProcessName -and $_.Id -ne $PID -and $_.Handle -ne $null } | ForEach-Object { try { [void][TWin.Ps]::EmptyWorkingSet($_.Handle) } catch {} }
Start-Sleep -Seconds 3
$os = Get-CimInstance Win32_OperatingSystem
'FreePhysical_MiB=' + [int]($os.FreePhysicalMemory/1024)
& 'E:/nodejs/node-v26.4.0-win-x64/node.exe' -e "console.log('node freemem MiB', Math.round(require('os').freemem()/1048576))"
& 'C:/Windows/System32/nvidia-smi.exe' --query-gpu=memory.used,memory.free --format=csv,noheader
Get-Process -Name covert-engine -ErrorAction SilentlyContinue | Select-Object Id | Format-Table -AutoSize | Out-String