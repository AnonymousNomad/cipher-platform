param([Parameter(Mandatory=$true)][string]$Directory)
$ErrorActionPreference = 'Stop'
$identity = [Security.Principal.WindowsIdentity]::GetCurrent().User
$system = New-Object Security.Principal.SecurityIdentifier('S-1-5-18')
if ([IO.File]::GetAttributes($Directory) -band [IO.FileAttributes]::ReparsePoint) { throw 'Unsafe auth directory.' }
$directoryAcl = New-Object Security.AccessControl.DirectorySecurity
$directoryAcl.SetAccessRuleProtection($true, $false)
foreach ($sid in @($identity, $system)) {
    $rule = New-Object Security.AccessControl.FileSystemAccessRule($sid, 'FullControl', 'ContainerInherit,ObjectInherit', 'None', 'Allow')
    $directoryAcl.AddAccessRule($rule)
}
# Use the Windows .NET ACL API directly. A Node-launched Windows PowerShell can
# inherit another PowerShell edition's module path; Set-Acl module autoloading
# failed in that environment. The protection rules themselves are unchanged.
[IO.Directory]::SetAccessControl($Directory, $directoryAcl)
$tokenFile = [IO.Path]::Combine($Directory, 'operator.token')
if ([IO.File]::Exists($tokenFile)) {
    if ([IO.File]::GetAttributes($tokenFile) -band [IO.FileAttributes]::ReparsePoint) { throw 'Unsafe auth file.' }
    $fileAcl = New-Object Security.AccessControl.FileSecurity
    $fileAcl.SetAccessRuleProtection($true, $false)
    foreach ($sid in @($identity, $system)) {
        $fileAcl.AddAccessRule((New-Object Security.AccessControl.FileSystemAccessRule($sid, 'FullControl', 'Allow')))
    }
    [IO.File]::SetAccessControl($tokenFile, $fileAcl)
}
