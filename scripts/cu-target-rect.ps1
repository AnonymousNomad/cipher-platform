$ErrorActionPreference='Stop'
$dir='E:\CipherHome\workspace\cira-cu-task'
New-Item -ItemType Directory -Force -Path $dir | Out-Null
$f=Join-Path $dir 'TARGET-CLICK-ME.txt'
Set-Content -LiteralPath $f -Value 'CIPHER-CU-TARGET-4417' -Encoding utf8
$p = Start-Process -FilePath notepad.exe -ArgumentList ('"' + $f + '"') -PassThru
Start-Sleep -Seconds 4
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class W2 {
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
}
"@
$np = Get-Process -Name notepad -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object -First 1
if($np){
  $r = New-Object W2+RECT
  [void][W2]::GetWindowRect($np.MainWindowHandle, [ref]$r)
  'NOTEPAD_RECT=' + $r.Left + ',' + $r.Top + ',' + $r.Right + ',' + $r.Bottom
  'NOTEPAD_TITLE=' + $np.MainWindowTitle
  'NOTEPAD_PID=' + $np.Id
} else {
  'NOTEPAD_NOT_FOUND'
  Get-Process | Where-Object { $_.MainWindowTitle -ne '' } | Select-Object ProcessName,MainWindowTitle | Format-Table -AutoSize | Out-String
}