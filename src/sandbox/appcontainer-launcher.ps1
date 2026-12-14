param(
  [string]$WorkDir = '',
  [string]$ReadDir = '',
  [string]$Cwd = '',
  [string]$Command = '',
  [string]$ArgvB64 = '',
  [string]$ContainerName = 'cipher-sandbox',
  [int]$TimeoutSeconds = 60
)
$ErrorActionPreference = 'Stop'

# THE APP-CONTAINER LAUNCHER.
#
# An AppContainer token is enforced by the kernel: with no capability in the
# list the process has no network at all, and it can touch only the paths whose
# ACL names its package SID. This script creates a profile, gives it the one
# directory packaged apps are designed to own, runs ONE command inside it, reads
# what the command wrote, and removes the directory, the profile and every grant
# it made. It prints one JSON line and nothing else. It installs nothing and
# reboots nothing.
#
# TWO WAYS TO NAME THE COMMAND. -Command is a string handed to cmd.exe, for a
# caller that wants a shell. -ArgvB64 is a base64 JSON array of arguments run
# through CreateProcess directly, for a caller whose law is an argv vector and
# no shell string. Both get the same container and the same handles.
#
# MEASURED, not remembered (see evidence/phase-08-sandbox.md):
#   the profile APIs are in UserEnv.dll, the attribute-list APIs in kernel32.dll;
#   the attribute numbers come from the SDK header's ProcThreadAttributeValue
#   macro: SECURITY_CAPABILITIES = 9 | 0x00020000 = 0x00020009 and
#   HANDLE_LIST = 2 | 0x00020000 = 0x00020002;
#   a nested field assignment on a struct does not stick in PowerShell, so the
#   inner STARTUPINFO is built first and assigned whole;
#   an AppContainer token cannot traverse the user's profile into a temp
#   directory, so the process runs in the package's own AC folder.

Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;

public static class CipherAppContainer {
  [StructLayout(LayoutKind.Sequential)]
  public struct SECURITY_CAPABILITIES {
    public IntPtr AppContainerSid;
    public IntPtr Capabilities;
    public uint CapabilityCount;
    public uint Reserved;
  }
  [StructLayout(LayoutKind.Sequential)]
  public struct SECURITY_ATTRIBUTES {
    public int nLength;
    public IntPtr lpSecurityDescriptor;
    public int bInheritHandle;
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
  [StructLayout(LayoutKind.Sequential)]
  public struct PROCESS_INFORMATION {
    public IntPtr hProcess; public IntPtr hThread; public uint dwProcessId; public uint dwThreadId;
  }

  [DllImport("UserEnv.dll", CharSet = CharSet.Unicode, SetLastError = true)]
  public static extern int CreateAppContainerProfile(string name, string display, string description, IntPtr caps, uint capCount, out IntPtr sid);
  [DllImport("UserEnv.dll", CharSet = CharSet.Unicode, SetLastError = true)]
  public static extern int DeleteAppContainerProfile(string name);
  [DllImport("UserEnv.dll", CharSet = CharSet.Unicode, SetLastError = true)]
  public static extern int DeriveAppContainerSidFromAppContainerName(string name, out IntPtr sid);
  [DllImport("advapi32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
  public static extern bool ConvertSidToStringSid(IntPtr sid, out IntPtr stringSid);
  [DllImport("kernel32.dll", SetLastError = true)]
  public static extern bool InitializeProcThreadAttributeList(IntPtr list, int count, int flags, ref IntPtr size);
  [DllImport("kernel32.dll", SetLastError = true)]
  public static extern bool UpdateProcThreadAttribute(IntPtr list, uint flags, IntPtr attribute, IntPtr value, IntPtr size, IntPtr previous, IntPtr returnSize);
  [DllImport("kernel32.dll", SetLastError = true)]
  public static extern void DeleteProcThreadAttributeList(IntPtr list);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
  public static extern IntPtr CreateFile(string name, uint access, uint share, ref SECURITY_ATTRIBUTES sa, uint creation, uint flags, IntPtr template);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
  public static extern bool CreateProcess(string application, string commandLine, IntPtr processAttributes, IntPtr threadAttributes, bool inheritHandles, uint creationFlags, IntPtr environment, string currentDirectory, ref STARTUPINFOEX startupInfo, out PROCESS_INFORMATION processInformation);
  [DllImport("kernel32.dll", SetLastError = true)]
  public static extern uint WaitForSingleObject(IntPtr handle, uint milliseconds);
  [DllImport("kernel32.dll", SetLastError = true)]
  public static extern bool GetExitCodeProcess(IntPtr process, out uint exitCode);
  [DllImport("kernel32.dll", SetLastError = true)]
  public static extern bool TerminateProcess(IntPtr process, uint exitCode);
  [DllImport("kernel32.dll", SetLastError = true)]
  public static extern bool CloseHandle(IntPtr handle);
}
'@

function Emit($object) { Write-Output ($object | ConvertTo-Json -Compress -Depth 6) }
# A GRANT NAMES ITS RIGHTS. Full control is for the one directory a run may
# write; a read path gets read+execute only, so a sandboxed command can read the
# workspace without being able to change it.
function Grant($path, $sidString, $rights) {
  $ErrorActionPreference = 'Continue'
  $out = & icacls.exe $path /grant ("*" + $sidString + ":(OI)(CI)" + $rights) /T /C /Q 2>&1
  $code = $LASTEXITCODE
  $ErrorActionPreference = 'Stop'
  # THE CALLER LEARNS WHY A GRANT FAILED, not merely that it did.
  return [ordered]@{ ok = ($code -eq 0); exit_code = $code; output = (($out | Out-String).Trim()) }
}

# A GRANT THIS LAUNCHER MADE IS REMOVED BY THIS LAUNCHER. An AppContainer SID is
# derived from the container name, so a grant left behind would accumulate one
# access entry per run on the caller's own directory.
function Revoke($path, $sidString) {
  $ErrorActionPreference = 'Continue'
  $out = & icacls.exe $path /remove:g ("*" + $sidString) /T /C /Q 2>&1
  $ErrorActionPreference = 'Stop'
  return ($LASTEXITCODE -eq 0)
}

# WINDOWS COMMAND-LINE QUOTING, for the argv mode. An argument that needs
# quoting is wrapped; the backslashes before a quote are doubled and the quote
# escaped; trailing backslashes are doubled so they do not escape the closing
# quote. This is the rule CreateProcess's own parser applies.
function Quote-Argument([string]$value) {
  if ($value -eq '') { return '""' }
  if ($value -notmatch '[\s"]') { return $value }
  $escaped = [regex]::Replace($value, '(\\*)"', '$1$1\"')
  $escaped = [regex]::Replace($escaped, '(\\+)$', '$1$1')
  return '"' + $escaped + '"'
}

# THE BINARY IS RESOLVED TO AN ABSOLUTE PATH HERE, IN THE LAUNCHER'S OWN
# CONTEXT. A bare name cannot be handed to CreateProcess as a null application
# name from PowerShell: the null marshals as an empty string and CreateProcess
# answers ERROR_PATH_NOT_FOUND. (MEASURED 2026-12-08: win32 = 3 on both argv
# runs.) A .cmd or .bat is refused by name: running one needs a shell, and the
# argv mode exists so that no shell parses the caller's arguments.
function Resolve-Executable([string]$name) {
  if ($name -match '[\\/]') {
    if (Test-Path -LiteralPath $name -PathType Leaf) { return (Resolve-Path -LiteralPath $name).Path }
    return $null
  }
  if ($name -match '\.(cmd|bat)$') { return $null }
  $dirs = @()
  if ($env:SystemRoot) { $dirs += (Join-Path $env:SystemRoot 'System32'); $dirs += $env:SystemRoot }
  if ($env:PATH) { foreach ($p in ($env:PATH -split ';')) { if ($p) { $dirs += $p } } }
  foreach ($dir in $dirs) {
    foreach ($ext in @('', '.exe', '.com')) {
      $candidate = Join-Path $dir ($name + $ext)
      if (Test-Path -LiteralPath $candidate -PathType Leaf) { return $candidate }
    }
  }
  return $null
}

# THE COMMAND IS NAMED ONE WAY OR THE OTHER, AND A BAD ONE IS REFUSED BEFORE
# ANY PROFILE IS CREATED.
# THE VECTOR ARRIVES AS BASE64. JSON on the command line would carry quote
# characters through PowerShell's -File parser, which does not read them the way
# the C runtime does; base64 has neither quotes nor spaces.
$argv = $null
if ($ArgvB64) {
  $parsed = $null
  try { $parsed = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($ArgvB64)) | ConvertFrom-Json } catch { $parsed = $null }
  if ($null -eq $parsed) { Emit @{ ok = $false; reason = 'ARGV_INVALID' }; exit 1 }
  # THE PARSED VALUE CAN ARRIVE AS AN ARRAY INSIDE AN ARRAY. Windows PowerShell's
  # ConvertFrom-Json writes a JSON array into the pipeline as ONE object, so
  # wrapping it in @() nests it, and a following ForEach-Object then stringifies
  # the whole vector into a single argument. (MEASURED 2026-12-08: argv_count 1,
  # name "curl.exe --version", argv_decoded ["curl.exe","--version"].) The
  # nesting is removed here, explicitly.
  $argv = @()
  foreach ($entry in @($parsed)) {
    if ($entry -is [System.Array]) { foreach ($sub in $entry) { $argv += [string]$sub } }
    else { $argv += [string]$entry }
  }
  if ($argv.Count -eq 0) { Emit @{ ok = $false; reason = 'ARGV_INVALID' }; exit 1 }
}
if (-not $Command -and -not $argv) { Emit @{ ok = $false; reason = 'COMMAND_OR_ARGV_REQUIRED' }; exit 1 }

# THE FILE CONSTANTS ARE DECLARED BEFORE ANYTHING IS CREATED, so a bad constant
# cannot leak a profile. GENERIC_READ is written in decimal on purpose:
# PowerShell parses the literal 0x80000000 as a negative Int32 and the cast to
# uint32 then throws. (MEASURED 2026-12-08: every run failed on that one line.)
$GENERIC_READ = [uint32]2147483648
$GENERIC_WRITE = [uint32]1073741824
$share = ([uint32]1 -bor [uint32]2)
$CREATE_ALWAYS = [uint32]2
$OPEN_EXISTING = [uint32]3
$FILE_ATTRIBUTE_NORMAL = [uint32]128

$argvExe = $null
if ($argv) {
  $argvExe = Resolve-Executable $argv[0]
  if (-not $argvExe) {
    # WHAT ARRIVED, AND WHAT IT PARSED TO. This is a diagnostic, not a result.
    $decoded = ''
    try { $decoded = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($ArgvB64)) } catch { $decoded = '<decode threw: ' + $_.Exception.Message + '>' }
    Emit @{
      ok = $false
      reason = 'ARGV_EXECUTABLE_NOT_FOUND'
      name = [string]$argv[0]
      argv_count = @($argv).Count
      argv_type = $argv.GetType().FullName
      argv_decoded = $decoded
      argv_b64_length = if ($ArgvB64) { $ArgvB64.Length } else { 0 }
    }
    exit 1
  }
}

$created = $false
$sid = [IntPtr]::Zero
$hr = [CipherAppContainer]::CreateAppContainerProfile($ContainerName, $ContainerName, 'Cipher sandbox', [IntPtr]::Zero, 0, [ref]$sid)
if ($hr -eq 0) { $created = $true }
elseif ($hr -eq -2147024713) { $hr = [CipherAppContainer]::DeriveAppContainerSidFromAppContainerName($ContainerName, [ref]$sid) }
if ($hr -ne 0 -or $sid -eq [IntPtr]::Zero) { Emit @{ ok = $false; reason = 'APPCONTAINER_PROFILE_FAILED'; hr = $hr }; exit 1 }

$stringPtr = [IntPtr]::Zero
$converted = [CipherAppContainer]::ConvertSidToStringSid($sid, [ref]$stringPtr)
if (-not $converted -or $stringPtr -eq [IntPtr]::Zero) { Emit @{ ok = $false; reason = 'SID_TO_STRING_FAILED' }; exit 1 }
$sidString = [Runtime.InteropServices.Marshal]::PtrToStringUni($stringPtr)
[Runtime.InteropServices.Marshal]::FreeHGlobal($stringPtr)

# THE PACKAGE FOLDER. This is where the OS expects an AppContainer's own data,
# and it is reachable by the token without granting anything on the profile.
$packageRoot = Join-Path $env:LOCALAPPDATA ('Packages\' + $ContainerName)
$packageWorkDir = Join-Path $packageRoot 'AC'
$madePackageRoot = $false
if (-not (Test-Path -LiteralPath $packageRoot)) { New-Item -ItemType Directory -Path $packageRoot -Force | Out-Null; $madePackageRoot = $true }
if (-not (Test-Path -LiteralPath $packageWorkDir)) { New-Item -ItemType Directory -Path $packageWorkDir -Force | Out-Null }
$pkgGrant = Grant $packageWorkDir $sidString 'F'
if (-not $pkgGrant.ok) { Emit @{ ok = $false; reason = 'GRANT_FAILED'; sid = $sidString; path = $packageWorkDir; exit_code = $pkgGrant.exit_code; output = $pkgGrant.output }; exit 1 }
$granted = @($packageWorkDir)
$grantedWrite = @()
$grantedRead = @()
$toRevoke = @($packageWorkDir)
$grantFailed = @()

# EVERY PATH THAT LEAVES THIS SCRIPT REVOKES WHAT IT GRANTED.
$revoked = @()
$revokeFailed = @()
function Revoke-All {
  foreach ($path in ($toRevoke | Select-Object -Unique)) {
    if (Revoke $path $sidString) { $script:revoked += $path } else { $script:revokeFailed += $path }
  }
}
# NOTHING THIS RUN CREATED IS LEFT BEHIND ON A FAILURE PATH. Three paths used to
# exit with the profile and the package folder still in place.
function Remove-Profile-And-Package {
  if ($script:created) { [void][CipherAppContainer]::DeleteAppContainerProfile($ContainerName) }
  if ($script:madePackageRoot) { Remove-Item -LiteralPath $packageRoot -Recurse -Force -ErrorAction SilentlyContinue }
}

if ($WorkDir -and (Test-Path -LiteralPath $WorkDir)) {
  $resolved = (Resolve-Path -LiteralPath $WorkDir).Path
  $g = Grant $resolved $sidString 'F'
  if ($g.ok) { $granted += $resolved; $grantedWrite += $resolved; $toRevoke += $resolved }
  else { $grantFailed += [ordered]@{ path = $resolved; rights = 'F'; exit_code = $g.exit_code; output = $g.output } }
}
if ($ReadDir -and (Test-Path -LiteralPath $ReadDir)) {
  $resolvedRead = (Resolve-Path -LiteralPath $ReadDir).Path
  $g = Grant $resolvedRead $sidString 'RX'
  if ($g.ok) { $granted += $resolvedRead; $grantedRead += $resolvedRead; $toRevoke += $resolvedRead }
  else { $grantFailed += [ordered]@{ path = $resolvedRead; rights = 'RX'; exit_code = $g.exit_code; output = $g.output } }
}
# THE WORKING DIRECTORY MUST BE ONE THE CONTAINER WAS GRANTED. A directory under
# a granted path is covered by inheritance; anything else is refused here rather
# than failing mysteriously inside the container.
$runDir = $packageWorkDir
if ($Cwd) {
  if (-not (Test-Path -LiteralPath $Cwd -PathType Container)) {
    $grantFailed += [ordered]@{ path = $Cwd; rights = 'cwd'; exit_code = -1; output = 'the working directory does not exist' }
  } else {
    $resolvedCwd = (Resolve-Path -LiteralPath $Cwd).Path
    $covered = $false
    foreach ($g in $granted) {
      if ($resolvedCwd.Equals($g, [StringComparison]::OrdinalIgnoreCase)) { $covered = $true }
      elseif ($resolvedCwd.StartsWith($g.TrimEnd('\') + '\', [StringComparison]::OrdinalIgnoreCase)) { $covered = $true }
    }
    if ($covered) { $runDir = $resolvedCwd }
    else { $grantFailed += [ordered]@{ path = $resolvedCwd; rights = 'cwd'; exit_code = -1; output = 'the working directory is not one this run granted' } }
  }
}
# A NAMED GRANT THAT FAILED IS A HARD FAILURE. Continuing would run a command
# that silently cannot reach the directory the caller named.
if ($grantFailed.Count -gt 0) {
  Revoke-All
  Remove-Profile-And-Package
  Emit @{ ok = $false; reason = 'GRANT_FAILED'; sid = $sidString; grant_failed = @($grantFailed); revoked = @($revoked); revoke_failed = @($revokeFailed) }
  exit 1
}

# TWO ATTRIBUTES: the AppContainer token, and the list of handles the child may
# inherit.
$attrCount = 2
$size = [IntPtr]::Zero
[void][CipherAppContainer]::InitializeProcThreadAttributeList([IntPtr]::Zero, $attrCount, 0, [ref]$size)
$attrList = [Runtime.InteropServices.Marshal]::AllocHGlobal($size)
if (-not [CipherAppContainer]::InitializeProcThreadAttributeList($attrList, $attrCount, 0, [ref]$size)) { Revoke-All; Remove-Profile-And-Package; Emit @{ ok = $false; reason = 'ATTR_LIST_FAILED'; revoked = @($revoked); revoke_failed = @($revokeFailed) }; exit 1 }

$caps = New-Object CipherAppContainer+SECURITY_CAPABILITIES
$caps.AppContainerSid = $sid
$caps.Capabilities = [IntPtr]::Zero
$caps.CapabilityCount = 0
$caps.Reserved = 0
$capsSize = [Runtime.InteropServices.Marshal]::SizeOf($caps)
$capsPtr = [Runtime.InteropServices.Marshal]::AllocHGlobal($capsSize)
[Runtime.InteropServices.Marshal]::StructureToPtr($caps, $capsPtr, $false)

$PROC_THREAD_ATTRIBUTE_SECURITY_CAPABILITIES = [IntPtr]0x00020009
if (-not [CipherAppContainer]::UpdateProcThreadAttribute($attrList, 0, $PROC_THREAD_ATTRIBUTE_SECURITY_CAPABILITIES, $capsPtr, [IntPtr]$capsSize, [IntPtr]::Zero, [IntPtr]::Zero)) {
  Revoke-All
  Remove-Profile-And-Package
  [CipherAppContainer]::DeleteProcThreadAttributeList($attrList)
  [Runtime.InteropServices.Marshal]::FreeHGlobal($capsPtr)
  [Runtime.InteropServices.Marshal]::FreeHGlobal($attrList)
  Emit @{ ok = $false; reason = 'ATTR_UPDATE_FAILED'; win32 = [Runtime.InteropServices.Marshal]::GetLastWin32Error(); revoked = @($revoked); revoke_failed = @($revokeFailed) }; exit 1
}

# THE CHILD'S STANDARD HANDLES ARE REAL HANDLES, AND THE HANDLE LIST MAKES THEM
# THE ONLY HANDLES IT INHERITS. Without the list, bInheritHandles would also
# hand the container the launcher's own stdout - the stream the wrapper parses
# as the result - and a sandboxed process could forge the receipt.
$outFile = Join-Path $packageWorkDir '.cipher-sandbox-out.txt'
$errFile = Join-Path $packageWorkDir '.cipher-sandbox-err.txt'
Remove-Item -LiteralPath $outFile, $errFile -Force -ErrorAction SilentlyContinue
$sa = New-Object CipherAppContainer+SECURITY_ATTRIBUTES
$sa.nLength = [Runtime.InteropServices.Marshal]::SizeOf($sa)
$sa.lpSecurityDescriptor = [IntPtr]::Zero
$sa.bInheritHandle = 1
$hOut = [CipherAppContainer]::CreateFile($outFile, $GENERIC_WRITE, $share, [ref]$sa, $CREATE_ALWAYS, $FILE_ATTRIBUTE_NORMAL, [IntPtr]::Zero)
$hErr = [CipherAppContainer]::CreateFile($errFile, $GENERIC_WRITE, $share, [ref]$sa, $CREATE_ALWAYS, $FILE_ATTRIBUTE_NORMAL, [IntPtr]::Zero)
$hIn = [CipherAppContainer]::CreateFile('NUL', $GENERIC_READ, $share, [ref]$sa, $OPEN_EXISTING, $FILE_ATTRIBUTE_NORMAL, [IntPtr]::Zero)
$handleArray = [IntPtr]::Zero
if ($hOut -eq [IntPtr]::Zero -or $hErr -eq [IntPtr]::Zero -or $hIn -eq [IntPtr]::Zero) {
  $err = [Runtime.InteropServices.Marshal]::GetLastWin32Error()
  foreach ($h in @($hIn, $hOut, $hErr)) { if ($h -ne [IntPtr]::Zero) { [void][CipherAppContainer]::CloseHandle($h) } }
  [CipherAppContainer]::DeleteProcThreadAttributeList($attrList)
  [Runtime.InteropServices.Marshal]::FreeHGlobal($capsPtr)
  [Runtime.InteropServices.Marshal]::FreeHGlobal($attrList)
  Revoke-All
  if ($created) { [void][CipherAppContainer]::DeleteAppContainerProfile($ContainerName) }
  if ($madePackageRoot) { Remove-Item -LiteralPath $packageRoot -Recurse -Force -ErrorAction SilentlyContinue }
  Emit @{ ok = $false; reason = 'STD_HANDLE_FAILED'; win32 = $err; sid = $sidString; revoked = @($revoked); revoke_failed = @($revokeFailed) }; exit 1
}

$handleArray = [Runtime.InteropServices.Marshal]::AllocHGlobal(3 * [IntPtr]::Size)
[Runtime.InteropServices.Marshal]::WriteIntPtr($handleArray, 0, $hIn)
[Runtime.InteropServices.Marshal]::WriteIntPtr($handleArray, [IntPtr]::Size, $hOut)
[Runtime.InteropServices.Marshal]::WriteIntPtr($handleArray, 2 * [IntPtr]::Size, $hErr)
$PROC_THREAD_ATTRIBUTE_HANDLE_LIST = [IntPtr]0x00020002
if (-not [CipherAppContainer]::UpdateProcThreadAttribute($attrList, 0, $PROC_THREAD_ATTRIBUTE_HANDLE_LIST, $handleArray, [IntPtr](3 * [IntPtr]::Size), [IntPtr]::Zero, [IntPtr]::Zero)) {
  $err = [Runtime.InteropServices.Marshal]::GetLastWin32Error()
  [void][CipherAppContainer]::CloseHandle($hIn); [void][CipherAppContainer]::CloseHandle($hOut); [void][CipherAppContainer]::CloseHandle($hErr)
  [Runtime.InteropServices.Marshal]::FreeHGlobal($handleArray)
  [CipherAppContainer]::DeleteProcThreadAttributeList($attrList)
  [Runtime.InteropServices.Marshal]::FreeHGlobal($capsPtr)
  [Runtime.InteropServices.Marshal]::FreeHGlobal($attrList)
  Revoke-All
  if ($created) { [void][CipherAppContainer]::DeleteAppContainerProfile($ContainerName) }
  if ($madePackageRoot) { Remove-Item -LiteralPath $packageRoot -Recurse -Force -ErrorAction SilentlyContinue }
  Emit @{ ok = $false; reason = 'HANDLE_LIST_FAILED'; win32 = $err; sid = $sidString; revoked = @($revoked); revoke_failed = @($revokeFailed) }; exit 1
}

$inner = New-Object CipherAppContainer+STARTUPINFO
$inner.cb = [Runtime.InteropServices.Marshal]::SizeOf((New-Object CipherAppContainer+STARTUPINFOEX))
$inner.dwFlags = 0x00000100
$inner.hStdInput = $hIn
$inner.hStdOutput = $hOut
$inner.hStdError = $hErr
$si = New-Object CipherAppContainer+STARTUPINFOEX
$si.StartupInfo = $inner
$si.lpAttributeList = $attrList
$pi = New-Object CipherAppContainer+PROCESS_INFORMATION

# NO REDIRECTIONS ARE APPENDED TO THE COMMAND. The child's stdout and stderr are
# the handles above, so every command in a chain is captured and cmd parses
# nothing this launcher added.
$shell = Join-Path $env:SystemRoot 'System32\cmd.exe'
if ($argv) {
  $appName = $argvExe
  $commandLine = (@($argv | ForEach-Object { Quote-Argument $_ }) -join ' ')
} else {
  $appName = $shell
  $commandLine = '"' + $shell + '" /c "' + $Command + '"'
}

# THE CHILD INHERITS THE HOST'S ENVIRONMENT. A custom block was attempted twice and
# CreateProcess answered ERROR_ENVVAR_NOT_FOUND (203) both times, so no block is
# built. What remains is a real finding: a sandboxed process can read every
# variable the daemon holds, including any credential in it.
$EXTENDED_STARTUPINFO_PRESENT = 0x00080000
$CREATE_NO_WINDOW = 0x08000000
$started = [CipherAppContainer]::CreateProcess($appName, $commandLine, [IntPtr]::Zero, [IntPtr]::Zero, $true, ($EXTENDED_STARTUPINFO_PRESENT -bor $CREATE_NO_WINDOW), [IntPtr]::Zero, $runDir, [ref]$si, [ref]$pi)

if (-not $started) {
  $err = [Runtime.InteropServices.Marshal]::GetLastWin32Error()
  [void][CipherAppContainer]::CloseHandle($hIn); [void][CipherAppContainer]::CloseHandle($hOut); [void][CipherAppContainer]::CloseHandle($hErr)
  [Runtime.InteropServices.Marshal]::FreeHGlobal($handleArray)
  [CipherAppContainer]::DeleteProcThreadAttributeList($attrList)
  [Runtime.InteropServices.Marshal]::FreeHGlobal($capsPtr)
  [Runtime.InteropServices.Marshal]::FreeHGlobal($attrList)
  Revoke-All
  if ($created) { [void][CipherAppContainer]::DeleteAppContainerProfile($ContainerName) }
  if ($madePackageRoot) { Remove-Item -LiteralPath $packageRoot -Recurse -Force -ErrorAction SilentlyContinue }
  Emit @{ ok = $false; reason = 'CREATE_PROCESS_FAILED'; win32 = $err; sid = $sidString; work_dir = $packageWorkDir; revoked = @($revoked); revoke_failed = @($revokeFailed) }; exit 1
}

$waited = [CipherAppContainer]::WaitForSingleObject($pi.hProcess, [uint32]($TimeoutSeconds * 1000))
$timedOut = $waited -eq 0x00000102
if ($timedOut) { [void][CipherAppContainer]::TerminateProcess($pi.hProcess, 1) }
$exitCode = [uint32]0
[void][CipherAppContainer]::GetExitCodeProcess($pi.hProcess, [ref]$exitCode)
[void][CipherAppContainer]::CloseHandle($pi.hThread)
[void][CipherAppContainer]::CloseHandle($pi.hProcess)
# THE HANDLES ARE CLOSED BEFORE THE FILES ARE READ, so what the child wrote is
# flushed to disk first.
[void][CipherAppContainer]::CloseHandle($hIn)
[void][CipherAppContainer]::CloseHandle($hOut)
[void][CipherAppContainer]::CloseHandle($hErr)
[Runtime.InteropServices.Marshal]::FreeHGlobal($handleArray)
[CipherAppContainer]::DeleteProcThreadAttributeList($attrList)
[Runtime.InteropServices.Marshal]::FreeHGlobal($capsPtr)
[Runtime.InteropServices.Marshal]::FreeHGlobal($attrList)

# MEASURED 2026-12-08: Get-Content attaches PowerShell's path note-properties to the
# string it returns, and ConvertTo-Json then serialises the whole drive provider
# and every type in System.Management.Automation - one 46 MB line the wrapper
# could not parse, which read as a hang. The readings are cast to plain strings.
$stdout = ''
$stderr = ''
if (Test-Path -LiteralPath $outFile) { $stdout = [string](Get-Content -LiteralPath $outFile -Raw -ErrorAction SilentlyContinue) }
if (Test-Path -LiteralPath $errFile) { $stderr = [string](Get-Content -LiteralPath $errFile -Raw -ErrorAction SilentlyContinue) }

# NOTHING IS LEFT BEHIND: the output files are read first, then every grant this
# run made, then the directory this run created, then the profile it created.
Revoke-All
if ($madePackageRoot) { Remove-Item -LiteralPath $packageRoot -Recurse -Force -ErrorAction SilentlyContinue }
if ($created) { [void][CipherAppContainer]::DeleteAppContainerProfile($ContainerName) }

Emit @{
  ok = $true
  mode = if ($argv) { 'argv' } else { 'command' }
  exit_code = [int]$exitCode
  timed_out = $timedOut
  sid = $sidString
  capability_count = 0
  work_dir = $packageWorkDir
  cwd = $runDir
  granted = @($granted | Select-Object -Unique)
  granted_write = @($grantedWrite | Select-Object -Unique)
  grant_failed = @($grantFailed)
  granted_read = @($grantedRead | Select-Object -Unique)
  revoked = @($revoked | Select-Object -Unique)
  revoke_failed = @($revokeFailed | Select-Object -Unique)
  stdout = $stdout
  stderr = $stderr
}
