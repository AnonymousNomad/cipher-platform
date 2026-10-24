// Locate the droid overlay's window rectangle and sample pixels around it, to
// PROVE per-pixel transparency rather than assume it.
//
//   node scripts/droid/probe-transparency.mjs

import { execFile } from 'node:child_process';

const ps = `
$ErrorActionPreference = 'SilentlyContinue'
Add-Type @"
using System;
using System.Runtime.InteropServices;
using System.Text;
public class W {
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc cb, IntPtr p);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] public static extern int GetWindowTextW(IntPtr h, StringBuilder s, int n);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
  public delegate bool EnumProc(IntPtr h, IntPtr p);
}
"@
$found = $null
$cb = [W+EnumProc]{
  param($h, $p)
  $pid2 = 0
  [W]::GetWindowThreadProcessId($h, [ref]$pid2) | Out-Null
  $proc = Get-Process -Id $pid2 -ErrorAction SilentlyContinue
  if ($proc -and $proc.ProcessName -eq 'CipherDroid') {
    $r = New-Object W+RECT
    [W]::GetWindowRect($h, [ref]$r) | Out-Null
    $script:found = [pscustomobject]@{ pid=$pid2; left=$r.Left; top=$r.Top; right=$r.Right; bottom=$r.Bottom }
    return $false
  }
  return $true
}
[W]::EnumWindows($cb, [IntPtr]::Zero) | Out-Null
if ($found) { Write-Output "$($found.left),$($found.top),$($found.right),$($found.bottom)" }
else { Write-Output "none" }
`;

execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', ps], { timeout: 30000, windowsHide: true }, (err, stdout) => {
  const out = String(stdout || '').trim();
  if (err || out === 'none' || !out) {
    console.log(JSON.stringify({ ok: false, rect: out || null, error: err ? String(err.message).slice(0, 200) : null }));
    return;
  }
  const [l, t, r, b] = out.split(',').map(Number);
  console.log(JSON.stringify({ ok: true, rect: { left: l, top: t, right: r, bottom: b, w: r - l, h: b - t } }));
});
