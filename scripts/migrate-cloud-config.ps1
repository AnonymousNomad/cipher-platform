# migrate-cloud-config.ps1 - migrate the MiniMax Code cloud provider configuration
# into Cipher Platform's own CIPHER_CLOUD_* environment variables (USER scope).
#
# OWNER DIRECTIVE (nomad, 2026-12-18): my cloud configurations are all configured
# inside minimax code already, just use those and migrate them to Cipher platform.
#
# WHAT IT DOES. Reads C:\MiniMaxData\config.yaml, takes the literal apiKey of three
# configured providers and writes each into the USER-scope variable that
# E:\pc-manager\src\cloud\providers.mjs reads:
#
#   MiniMax Code provider   Cipher env name              Cipher endpoint (slot default)
#   provider-9aa06b      -> CIPHER_CLOUD_MINIMAX_KEY     https://api.minimax.io/v1
#   nvidia-3             -> CIPHER_CLOUD_NVIDIA_KEY      https://integrate.api.nvidia.com/v1
#   amd-token-a          -> CIPHER_CLOUD_AMD_PLAN_KEY    https://api.tokenlab.amd.com/v1
#
# IT NEVER PRINTS, LOGS OR WRITES A KEY VALUE TO A FILE. The values live in this
# process memory only; the write is the same USER-scope write scripts/set-cloud-keys.ps1 makes.
#
# Switches:
#   -Apply          persist the USER environment variables (default: dry report)
#   -RestartDaemon  after applying, stop the running daemon and start it through
#                   scripts/cipher-service.cmd with the keys in its environment
#
[CmdletBinding()]
param(
  [string]$ConfigPath = 'C:\MiniMaxData\config.yaml',
  [string]$ProductDir = 'E:\pc-manager',
  [switch]$Apply,
  [switch]$RestartDaemon
)

$ErrorActionPreference = 'Stop'

function Read-ProviderKeys([string]$path) {
  $map = @{}
  $section = $null
  $cur = $null
  $lines = [System.IO.File]::ReadAllLines($path)
  foreach ($raw in $lines) {
    if ($raw -notmatch '\S') { continue }
    if ($raw -match '^\s*#') { continue }
    $trimmed = $raw.TrimStart()
    $indent = $raw.Length - $trimmed.Length
    $content = $trimmed.TrimEnd()
    if ($indent -eq 0 -and $content.EndsWith(':')) { $section = $content.Substring(0, $content.Length - 1); $cur = $null; continue }
    if ($indent -eq 0) { $section = $null; $cur = $null; continue }
    if (($section -eq 'provider' -or $section -eq 'custom_provider') -and $indent -eq 2 -and $content.EndsWith(':')) {
      $id = $content.Substring(0, $content.Length - 1)
      $cur = @{ 'apiKey' = $null; 'baseURL' = $null }
      $map[$id] = $cur
      continue
    }
    if ($null -eq $cur) { continue }
    if ($indent -eq 6 -and $content.StartsWith('apiKey:')) {
      $v = $content.Substring(7).Trim()
      if ($v.Length -ge 2 -and (($v.StartsWith("'") -and $v.EndsWith("'")) -or ($v.StartsWith('"') -and $v.EndsWith('"')))) { $v = $v.Substring(1, $v.Length - 2) }
      $cur['apiKey'] = $v
    } elseif ($indent -eq 6 -and $content.StartsWith('baseURL:')) {
      $cur['baseURL'] = $content.Substring(8).Trim()
    }
  }
  return $map
}

$providers = Read-ProviderKeys -path $ConfigPath
$mapping = [ordered]@{
  'CIPHER_CLOUD_MINIMAX_KEY'  = 'provider-9aa06b'
  'CIPHER_CLOUD_NVIDIA_KEY'   = 'nvidia-3'
  'CIPHER_CLOUD_AMD_PLAN_KEY' = 'amd-token-a'
}
$failed = $false
foreach ($name in $mapping.Keys) {
  $id = $mapping[$name]
  $entry = $providers[$id]
  if ($null -eq $entry -or [string]::IsNullOrEmpty($entry['apiKey'])) {
    Write-Host ('{0} <- {1}: SOURCE_KEY_MISSING (left unchanged)' -f $name, $id)
    $failed = $true
    continue
  }
  if (-not $Apply) {
    Write-Host ('{0} <- {1}: SOURCE_PRESENT (dry report; pass -Apply to write the USER variable)' -f $name, $id)
    continue
  }
  [Environment]::SetEnvironmentVariable($name, $entry['apiKey'], 'User')
  [Environment]::SetEnvironmentVariable($name, $entry['apiKey'], 'Process')
  $back = [Environment]::GetEnvironmentVariable($name, 'User')
  if ($back -and ($back -ceq $entry['apiKey'])) {
    Write-Host ('{0} <- {1}: SET_USER (readback verified)' -f $name, $id)
  } else {
    Write-Host ('{0} <- {1}: SET_FAILED' -f $name, $id)
    $failed = $true
  }
}
if ($failed) { exit 1 }
if ($RestartDaemon) {
  if (-not $Apply) { Write-Host 'RestartDaemon needs -Apply; skipped.'; exit 2 }
  $node = 'E:\nodejs\node-v26.4.0-win-x64\node.exe'
  $main = Join-Path $ProductDir 'src\main.mjs'
  & $node $main --stop | Out-Null
  $downDeadline = (Get-Date).AddSeconds(90)
  while ((Get-Date) -lt $downDeadline) {
    $healthy = $false
    try { $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 -Uri 'http://127.0.0.1:8741/health'; if ($r.StatusCode -eq 200) { $healthy = $true } } catch { $healthy = $false }
    if (-not $healthy) { break }
    Start-Sleep -Milliseconds 500
  }
  $launcher = Join-Path $ProductDir 'scripts\cipher-service.cmd'
  & $launcher
  $up = $false
  $upDeadline = (Get-Date).AddSeconds(120)
  while ((Get-Date) -lt $upDeadline) {
    try { $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec 3 -Uri 'http://127.0.0.1:8741/health'; if ($r.StatusCode -eq 200) { $up = $true; break } } catch { }
    Start-Sleep -Seconds 1
  }
  if ($up) { Write-Host 'daemon_health_after_restart=OK' } else { Write-Host 'daemon_health_after_restart=FAILED'; exit 3 }
}
