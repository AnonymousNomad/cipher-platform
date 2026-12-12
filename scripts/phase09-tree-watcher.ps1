param(
  [Parameter(Mandatory = $true)][int]$RootPid,
  [Parameter(Mandatory = $true)][string]$OutFile,
  [Parameter(Mandatory = $true)][string]$StopFile,
  [string]$PidsFile = '',
  [int]$IntervalMs = 100
)
$ErrorActionPreference = 'Continue'

# THE TREE WATCHER, WITH LIVE PUBLICATION.
#
# The watcher walks one root pid's subtree and records every process holder
# with its creation time. A newly observed child is appended to the socket
# sampler's watch file IMMEDIATELY: a final list of pids proves nothing about
# whether the child was watched while it was alive. A GONE row records the
# first pass in which an observed holder was no longer present.
$seen = @{}
while (-not (Test-Path -LiteralPath $StopFile)) {
  $present = @{}
  $frontier = @($RootPid)
  $depth = 0
  while ($frontier.Count -gt 0 -and $depth -lt 6) {
    $next = @()
    foreach ($p in $frontier) {
      $kids = @(Get-CimInstance Win32_Process -Filter ('ParentProcessId=' + $p) -ErrorAction SilentlyContinue)
      foreach ($k in $kids) {
        $created = ''
        try { $created = $k.CreationDate.ToUniversalTime().ToString('o') } catch { $created = '' }
        $childPid = [int]$k.ProcessId
        $identity = ([string]$childPid) + '|' + $created
        $present[$identity] = $true
        if (-not $seen.ContainsKey($identity)) {
          $seen[$identity] = [ordered]@{ pid = $childPid; name = [string]$k.Name; created = $created; gone = $false }
          if ($PidsFile) { Add-Content -LiteralPath $PidsFile -Value ([string]$childPid) -Encoding UTF8 }
        }
        $line = (Get-Date).ToUniversalTime().ToString('o') + '|' + ([string]$childPid) + '|' + ([string]$k.ParentProcessId) + '|' + ([string]$k.Name) + '|' + $created
        Add-Content -LiteralPath $OutFile -Value $line -Encoding UTF8
        $next += $childPid
      }
    }
    $frontier = $next
    $depth++
  }
  foreach ($identity in @($seen.Keys)) {
    $holder = $seen[$identity]
    if (-not $holder.gone -and -not $present.ContainsKey($identity)) {
      $holder.gone = $true
      $line = (Get-Date).ToUniversalTime().ToString('o') + '|' + ([string]$holder.pid) + '|0|' + ([string]$holder.name) + '|' + ([string]$holder.created) + '|GONE'
      Add-Content -LiteralPath $OutFile -Value $line -Encoding UTF8
    }
  }
  Start-Sleep -Milliseconds $IntervalMs
}
