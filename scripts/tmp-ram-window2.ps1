$ErrorActionPreference='SilentlyContinue'
Add-Type -Namespace TWin -Name Ps -MemberDefinition '[DllImport("psapi.dll", SetLastError=true)] public static extern bool EmptyWorkingSet(IntPtr hProcess);'
$skip = @('MiniMax Code','msedgewebview2','MsMpEng','dwm','csrss','wininit','winlogon','services','lsass','smss','Registry','MemCompression','System','Idle','Secure System','svchost','spoolsv','fontdrvhost','conhost','TextInputHost')
$n = 0
Get-Process | Where-Object { $_.WorkingSet64 -gt 15MB -and $skip -notcontains $_.ProcessName -and $_.Id -ne $PID -and $_.Handle -ne $null } | ForEach-Object { try { if ([TWin.Ps]::EmptyWorkingSet($_.Handle)) { $n++ } } catch {} }
'trimmed ' + $n + ' processes'
Start-Sleep -Seconds 3
'FreeRAM: ' + [int]((Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory/1024) + ' MiB'
& 'E:/nodejs/node-v26.4.0-win-x64/node.exe' -e "console.log('node freemem MiB', Math.round(require('os').freemem()/1048576))"
& 'C:/Windows/System32/nvidia-smi.exe' --query-gpu=memory.used,memory.free --format=csv,noheader