# verify-cloud-endpoints.ps1 - check the cloud endpoints without ever showing a key.
#
# Written 2026-12-08 for Cipher Platform. Revised the same day to use the product's own variable names.
#
#   pwsh -File scripts\verify-cloud-endpoints.ps1                 # presence only, no network
#   pwsh -File scripts\verify-cloud-endpoints.ps1 -Reachability   # unauthenticated reachability
#   pwsh -File scripts\verify-cloud-endpoints.ps1 -Probe          # authenticated model-list check
#
# Presence reports a boolean per variable. -Probe sends the key to its own provider only, prints the HTTP
# status and the model count, and scrubs the key out of any error text before printing. Nothing is
# written to disk.

[CmdletBinding()]
param(
  [switch]$Reachability,
  [switch]$Probe
)

$ErrorActionPreference = 'Stop'

$providers = @(
  @{ id = 'minimax'; variable = 'CIPHER_CLOUD_MINIMAX_KEY';  base = 'https://api.minimax.io/v1';        models = '/models' },
  @{ id = 'nvidia';  variable = 'CIPHER_CLOUD_NVIDIA_KEY';   base = 'https://integrate.api.nvidia.com/v1'; models = '/models' },
  @{ id = 'amd';     variable = 'CIPHER_CLOUD_AMD_PLAN_KEY'; base = 'https://api.tokenlab.amd.com/v1';    models = '/models' },
  @{ id = 'amd2';    variable = 'CIPHER_CLOUD_AMD_PLAN2_KEY'; base = 'https://api.tokenlab.amd.com/v1';   models = '/models' }
)

Write-Host 'Credential presence (boolean only, no values):'
foreach ($p in $providers) {
  $u = $null -ne [Environment]::GetEnvironmentVariable($p.variable, 'User')
  $m = $null -ne [Environment]::GetEnvironmentVariable($p.variable, 'Machine')
  $pr = $null -ne [Environment]::GetEnvironmentVariable($p.variable, 'Process')
  Write-Host ("  {0,-8} {1,-28} user={2} machine={3} process={4}" -f $p.id, $p.variable, $u, $m, $pr)
}

if ($Reachability) {
  Write-Host ''
  Write-Host 'Reachability, unauthenticated (401 is the expected healthy answer):'
  $seen = @{}
  foreach ($p in $providers) {
    $url = $p.base + $p.models
    if ($seen.ContainsKey($url)) { continue }
    $seen[$url] = $true
    $sw = [Diagnostics.Stopwatch]::StartNew()
    try {
      $r = Invoke-WebRequest -Uri $url -Method Get -TimeoutSec 20 -SkipHttpErrorCheck
      $sw.Stop()
      Write-Host ("  {0,-8} {1} HTTP {2} in {3} ms" -f $p.id, $url, [int]$r.StatusCode, $sw.ElapsedMilliseconds)
    }
    catch {
      $sw.Stop()
      Write-Host ("  {0,-8} {1} FAILED after {2} ms: {3}" -f $p.id, $url, $sw.ElapsedMilliseconds, $_.Exception.Message)
    }
  }
}

if ($Probe) {
  Write-Host ''
  Write-Host 'Authenticated model-list probe (status and count only):'
  foreach ($p in $providers) {
    $key = [Environment]::GetEnvironmentVariable($p.variable, 'Process')
    if (-not $key) { $key = [Environment]::GetEnvironmentVariable($p.variable, 'User') }
    if (-not $key) { $key = [Environment]::GetEnvironmentVariable($p.variable, 'Machine') }
    if (-not $key) {
      Write-Host ("  {0,-8} no credential present - skipped" -f $p.id)
      continue
    }
    $url = $p.base + $p.models
    try {
      $r = Invoke-WebRequest -Uri $url -Method Get -TimeoutSec 30 -SkipHttpErrorCheck -Headers @{ Authorization = "Bearer $key" }
      $status = [int]$r.StatusCode
      $count = 'n/a'
      if ($status -eq 200) {
        try { $count = ($r.Content | ConvertFrom-Json).data.Count } catch { $count = 'unparsed' }
      }
      Write-Host ("  {0,-8} HTTP {1} models={2}" -f $p.id, $status, $count)
    }
    catch {
      $msg = $_.Exception.Message -replace [regex]::Escape($key), '[REDACTED]'
      Write-Host ("  {0,-8} FAILED: {1}" -f $p.id, $msg)
    }
    finally { $key = $null }
  }
}
