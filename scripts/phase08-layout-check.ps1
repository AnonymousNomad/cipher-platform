$ErrorActionPreference = 'Stop'
# The structures the launcher marshals, beside what the SDK header declares.
# Nothing here launches anything: it measures sizes and offsets.

$include = 'C:\Program Files (x86)\Windows Kits\10\Include\10.0.26100.0\um'
foreach ($pattern in @('typedef struct _STARTUPINFOEX', 'typedef struct _SECURITY_CAPABILITIES', 'ProcThreadAttributeSecurityCapabilities')) {
  $hits = Get-ChildItem -Path $include -Filter '*.h' -ErrorAction SilentlyContinue | Select-String -Pattern $pattern -SimpleMatch -ErrorAction SilentlyContinue | Select-Object -First 2
  foreach ($hit in $hits) {
    Write-Output ('HEADER ' + (Split-Path $hit.Path -Leaf) + ':' + $hit.LineNumber + ': ' + $hit.Line.Trim())
    $lines = Get-Content -LiteralPath $hit.Path -ErrorAction SilentlyContinue
    $from = [Math]::Max(0, $hit.LineNumber - 1)
    $to = [Math]::Min($lines.Count - 1, $from + 16)
    for ($i = $from; $i -le $to; $i += 1) {
      $line = $lines[$i].Trim()
      if ($line -match '^(DWORD|WORD|LPWSTR|LPBYTE|HANDLE|PSID|PVOID|INT|UINT|BOOL|SIZE_T|LPVOID).*;$') { Write-Output ('    ' + $line) }
      if ($line -match '^}') { break }
    }
  }
}

Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class CipherLayout {
  [StructLayout(LayoutKind.Sequential)]
  public struct SECURITY_CAPABILITIES {
    public IntPtr AppContainerSid;
    public IntPtr Capabilities;
    public uint CapabilityCount;
    public uint Reserved;
  }
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  public struct STARTUPINFO {
    public int cb;
    public string lpReserved;
    public string lpDesktop;
    public string lpTitle;
    public int dwX; public int dwY; public int dwXSize; public int dwYSize;
    public int dwXCountChars; public int dwYCountChars;
    public int dwFillAttribute; public int dwFlags;
    public short wShowWindow; public short cbReserved2;
    public IntPtr lpReserved2; public IntPtr hStdInput; public IntPtr hStdOutput; public IntPtr hStdError;
  }
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  public struct STARTUPINFOEX {
    public STARTUPINFO StartupInfo;
    public IntPtr lpAttributeList;
  }
}
'@

$caps = New-Object CipherLayout+SECURITY_CAPABILITIES
$si = New-Object CipherLayout+STARTUPINFO
$six = New-Object CipherLayout+STARTUPINFOEX

Write-Output ('SIZE SECURITY_CAPABILITIES = ' + [Runtime.InteropServices.Marshal]::SizeOf($caps))
Write-Output ('SIZE STARTUPINFO = ' + [Runtime.InteropServices.Marshal]::SizeOf($si))
Write-Output ('SIZE STARTUPINFOEX = ' + [Runtime.InteropServices.Marshal]::SizeOf($six))
foreach ($field in @('AppContainerSid', 'Capabilities', 'CapabilityCount', 'Reserved')) {
  Write-Output ('OFFSET SECURITY_CAPABILITIES.' + $field + ' = ' + [Runtime.InteropServices.Marshal]::OffsetOf([CipherLayout+SECURITY_CAPABILITIES], $field))
}
foreach ($field in @('cb', 'dwFlags', 'wShowWindow', 'lpReserved2', 'hStdInput', 'hStdError')) {
  Write-Output ('OFFSET STARTUPINFO.' + $field + ' = ' + [Runtime.InteropServices.Marshal]::OffsetOf([CipherLayout+STARTUPINFO], $field))
}
Write-Output ('OFFSET STARTUPINFOEX.lpAttributeList = ' + [Runtime.InteropServices.Marshal]::OffsetOf([CipherLayout+STARTUPINFOEX], 'lpAttributeList'))

# THE ASSIGNMENT THE LAUNCHER MAKES, AND WHAT IT ACTUALLY PRODUCES.
$six.StartupInfo = New-Object CipherLayout+STARTUPINFO
$six.StartupInfo.cb = [Runtime.InteropServices.Marshal]::SizeOf($six)
$six.lpAttributeList = [IntPtr]12345
Write-Output ('AFTER ASSIGNMENT cb = ' + $six.StartupInfo.cb + ' lpAttributeList = ' + $six.lpAttributeList)
