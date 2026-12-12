param(
  [Parameter(Mandatory = $true)][string]$PidsFile,
  [Parameter(Mandatory = $true)][string]$StopFile,
  [Parameter(Mandatory = $true)][string]$OutFile,
  [int]$IntervalMs = 100
)
$ErrorActionPreference = 'Continue'

# THE SECOND INSTRUMENT FOR THE EGRESS PROOF.
#
# Every pass records its timestamp and COMPLETE watched-pid set, even when no
# watched process owns a connection. This is the coverage evidence: a child in
# a final list was not necessarily watched while it was alive. Connection rows
# are a separate record type so watch passes cannot be mistaken for sockets.
$samples = New-Object System.Collections.ArrayList
while (-not (Test-Path -LiteralPath $StopFile)) {
  $watched = @()
  try {
    $watched = @(Get-Content -LiteralPath $PidsFile -ErrorAction SilentlyContinue | Where-Object { $_.Trim() } | ForEach-Object { [int]$_.Trim() } | Sort-Object -Unique)
  } catch { $watched = @() }
  $at = (Get-Date).ToUniversalTime().ToString('o')
  [void]$samples.Add([ordered]@{ type = 'watch'; at = $at; watched_pids = @($watched) })
  if ($watched.Count -gt 0) {
    $conns = @(Get-NetTCPConnection -ErrorAction SilentlyContinue | Where-Object { $watched -contains $_.OwningProcess })
    foreach ($c in $conns) {
      [void]$samples.Add([ordered]@{
        type = 'connection'
        at = $at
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
