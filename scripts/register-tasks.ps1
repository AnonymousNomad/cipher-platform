# Register or repair Cipher's scheduled tasks against repo scripts.
#
# Cipher          AtLogOn   - starts scripts\cipher-service.cmd at logon.
# Cipher-Watchdog every 5 m - re-runs scripts\cipher-service.cmd so a crashed
#                              daemon is restarted (the script is idempotent
#                              and exits 0 when a healthy daemon answers).
#
# DO NOT RUN WITHOUT THE OWNER'S NAMED GO. Registering a scheduled task changes
# machine state. Until this script has been run, crash recovery is NOT active.
# Standard user, no elevation, RunLevel Limited.
#
# Usage (on the owner's go):
#   pwsh -NoProfile -File scripts\register-tasks.ps1

[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'

$repo = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$service = Join-Path $repo 'scripts\cipher-service.cmd'
if (-not (Test-Path -LiteralPath $service)) {
  throw "cipher-service.cmd not found at $service"
}

$user = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
$principal = New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited
$settings = New-ScheduledTaskSettingsSet `
  -AllowStartIfOnBatteries `
  -DontStopIfGoingOnBatteries `
  -StartWhenAvailable `
  -MultipleInstances IgnoreNew `
  -ExecutionTimeLimit ([TimeSpan]::Zero) `
  -Hidden
$action = New-ScheduledTaskAction -Execute 'cmd.exe' -Argument ('/c "' + $service + '"') -WorkingDirectory $repo

# Cipher: start at logon.
$logonTrigger = New-ScheduledTaskTrigger -AtLogOn -User $user
Register-ScheduledTask -TaskName 'Cipher' -TaskPath '\' `
  -Action $action -Trigger $logonTrigger -Principal $principal -Settings $settings `
  -Description 'Cipher daemon: starts scripts\cipher-service.cmd at logon (idempotent, detached).' -Force | Out-Null

# Cipher-Watchdog: starts at logon and repeats every 5 minutes (3650-day
# duration avoids the TimeSpan.MaxValue rejection on older Task Scheduler).
$watchLogon = New-ScheduledTaskTrigger -AtLogOn -User $user
$watchRepeat = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) `
  -RepetitionInterval (New-TimeSpan -Minutes 5) `
  -RepetitionDuration (New-TimeSpan -Days 3650)
Register-ScheduledTask -TaskName 'Cipher-Watchdog' -TaskPath '\' `
  -Action $action -Trigger @($watchLogon, $watchRepeat) -Principal $principal -Settings $settings `
  -Description 'Cipher watchdog: re-runs scripts\cipher-service.cmd every 5 minutes so a crashed daemon restarts.' -Force | Out-Null

Enable-ScheduledTask -TaskName 'Cipher' | Out-Null
Enable-ScheduledTask -TaskName 'Cipher-Watchdog' | Out-Null

Get-ScheduledTask -TaskPath '\' -TaskName 'Cipher', 'Cipher-Watchdog' | ForEach-Object {
  [pscustomobject]@{
    TaskName  = $_.TaskName
    State     = $_.State
    Enabled   = $_.Settings.Enabled
    Execute   = $_.Actions[0].Execute
    Arguments = $_.Actions[0].Arguments
  }
} | Format-Table -AutoSize
