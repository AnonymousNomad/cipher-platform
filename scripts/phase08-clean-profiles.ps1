$ErrorActionPreference = 'Stop'
# Every failed launcher run created an AppContainer profile and exited before
# deleting it. This enumerates the profiles this work created, deletes them
# through the same API that made them, and writes what it found and removed.
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class CipherProfileCleanup {
  [DllImport("UserEnv.dll", CharSet = CharSet.Unicode, SetLastError = true)]
  public static extern int DeleteAppContainerProfile(string name);
}
'@

function Get-SandboxProfiles {
  $found = @()
  foreach ($root in @('HKCU:\Software\Classes\Local Settings\Software\Microsoft\Windows\CurrentVersion\AppContainer\Mappings', 'HKLM:\SOFTWARE\Classes\Local Settings\Software\Microsoft\Windows\CurrentVersion\AppContainer\Mappings')) {
    if (-not (Test-Path $root)) { continue }
    foreach ($sub in (Get-ChildItem -Path $root -ErrorAction SilentlyContinue)) {
      $moniker = (Get-ItemProperty -Path $sub.PSPath -ErrorAction SilentlyContinue).Moniker
      if ($moniker -and $moniker -like 'cipher-sandbox-*') { $found += $moniker }
    }
  }
  return $found
}

$before = Get-SandboxProfiles
$deleted = @()
$failed = @()
foreach ($name in $before) {
  $hr = [CipherProfileCleanup]::DeleteAppContainerProfile($name)
  if ($hr -eq 0) { $deleted += $name } else { $failed += ($name + ' hr=' + $hr) }
}
$after = Get-SandboxProfiles
$result = @{ found = $before; deleted = $deleted; failed = $failed; remaining = $after; at = (Get-Date).ToUniversalTime().ToString('o') }
$result | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath 'E:\cipher-platform\evidence\phase-08-profile-cleanup.json' -Encoding UTF8
Write-Output ("found={0} deleted={1} failed={2} remaining={3}" -f $before.Count, $deleted.Count, $failed.Count, $after.Count)
