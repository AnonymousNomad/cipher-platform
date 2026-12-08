param(
  [Parameter(Mandatory = $true)][string]$PidsFile,
  [Parameter(Mandatory = $true)][string]$StopFile,
  [Parameter(Mandatory = $true)][string]$OutFile,
  [int]$IntervalMs = 200
)
$ErrorActionPreference = 'Continue'
# THE SECOND INSTRUMENT FOR THE EGRESS PROOF.
#
# The ETW capture records a connection that performs a route or source-address
# lookup inside the window. It cannot see a connection that already existed, or
# a socket that is reused. This sampler reads the socket table for the watched
# process ids on every pass and records what exists, so a pre-existing external
# connection would be seen.
#
# It re-reads $PidsFile on every pass, so a control spawned after it starts is
# picked up on the next pass. It stops when $StopFile exists.

$samples = New-Object System.Collections.ArrayList
while (-not (Test-Path -LiteralPath $StopFile)) {
  $watched = @()
  try {
    $watched = @(Get-Content -LiteralPath $PidsFile -ErrorAction SilentlyContinue | Where-Object { $_.Trim() } | ForEach-Object { [int]$_.Trim() })
  } catch { $watched = @() }
  if ($watched.Count -gt 0) {
    $conns = @(Get-NetTCPConnection -ErrorAction SilentlyContinue | Where-Object { $watched -contains $_.OwningProcess })
    foreach ($c in $conns) {
      [void]$samples.Add([ordered]@{
        at = (Get-Date).ToUniversalTime().ToString('o')
        pid = [int]$c.OwningProcess
        state = [string]$c.State
        local_address = [string]$c.LocalAddress
        local_port = [int]$c.LocalPort
        remote_address = [string]$c.RemoteAddress
        remote_port = [int]$c.RemotePort
      })
    }
  }
  Start-Sleep -Milliseconds $IntervalMs
}

if ($samples.Count -eq 0) { '[]' | Set-Content -LiteralPath $OutFile -Encoding UTF8 }
else { $samples | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath $OutFile -Encoding UTF8 }
