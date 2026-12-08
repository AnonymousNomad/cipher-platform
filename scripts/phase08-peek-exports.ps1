$ErrorActionPreference = 'Stop'
# Which DLL actually exports each function the launcher needs? Measured, not guessed.
$names = @(
  'CreateAppContainerProfile', 'DeleteAppContainerProfile', 'DeriveAppContainerSidFromAppContainerName',
  'ConvertSidToStringSidW', 'ConvertSidToStringSidA',
  'InitializeProcThreadAttributeList', 'UpdateProcThreadAttribute', 'DeleteProcThreadAttributeList',
  'CreateProcessW', 'WaitForSingleObject', 'GetExitCodeProcess', 'TerminateProcess', 'CloseHandle'
)
$dlls = @('kernel32.dll', 'advapi32.dll', 'user32.dll', 'UserEnv.dll', 'ole32.dll', 'ntdll.dll')

Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class Peek {
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
  public static extern IntPtr LoadLibrary(string path);
  [DllImport("kernel32.dll", CharSet = CharSet.Ansi, SetLastError = true)]
  public static extern IntPtr GetProcAddress(IntPtr module, string name);
}
'@

foreach ($name in $names) {
  $found = @()
  foreach ($dll in $dlls) {
    $module = [Peek]::LoadLibrary($dll)
    if ($module -eq [IntPtr]::Zero) { continue }
    $address = [Peek]::GetProcAddress($module, $name)
    if ($address -ne [IntPtr]::Zero) { $found += $dll }
  }
  if ($found.Count -eq 0) { Write-Output ("{0} -> NOT FOUND in {1}" -f $name, ($dlls -join ', ')) }
  else { Write-Output ("{0} -> {1}" -f $name, ($found -join ', ')) }
}
