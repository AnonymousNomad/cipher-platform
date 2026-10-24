Add-Type @"
using System;
using System.Runtime.InteropServices;
using System.Text;
public class FgWin {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern int GetWindowThreadProcessId(IntPtr h, out int pid);
}
"@
$h = [FgWin]::GetForegroundWindow()
$sb = New-Object System.Text.StringBuilder 512
[void][FgWin]::GetWindowText($h, $sb, 512)
$pid = 0
[void][FgWin]::GetWindowThreadProcessId($h, [ref]$pid)
$name = try { (Get-Process -Id $pid -ErrorAction Stop).ProcessName } catch { "" }
Write-Output (@{ title = $sb.ToString(); process = $name } | ConvertTo-Json -Compress)
