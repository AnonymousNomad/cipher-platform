# set-cloud-keys.ps1 - put the cloud credentials into the owner's USER environment.
#
# Written 2026-12-08 for Cipher Platform. Revised the same day: the variable names now match the ones
# E:\pc-manager\src\cloud\providers.mjs actually reads. The first version used the vendors' own names
# (NVIDIA_API_KEY and so on), which the product would never have seen.
#
# This script never prints, logs, hashes or writes a key value. Input is hidden, the value lives in this
# process's memory only for the length of the call, and nothing is written to any file.
#
# Usage:
#   pwsh -File scripts\set-cloud-keys.ps1                  # all four
#   pwsh -File scripts\set-cloud-keys.ps1 -Provider amd   # one
#   pwsh -File scripts\set-cloud-keys.ps1 -Clear           # remove them from the USER scope
#
# A user-scope variable is readable by any process running as this user. That is the trade this contract
# makes deliberately: no key value is ever stored in a file the platform writes.

[CmdletBinding()]
param(
  [ValidateSet('minimax', 'nvidia', 'amd', 'amd2', 'all')]
  [string]$Provider = 'all',
  [switch]$Clear
)

$ErrorActionPreference = 'Stop'

$map = [ordered]@{
  minimax = 'CIPHER_CLOUD_MINIMAX_KEY'
  nvidia  = 'CIPHER_CLOUD_NVIDIA_KEY'
  amd     = 'CIPHER_CLOUD_AMD_PLAN_KEY'
  amd2    = 'CIPHER_CLOUD_AMD_PLAN2_KEY'
}

$targets = if ($Provider -eq 'all') { @($map.Keys) } else { @($Provider) }

foreach ($p in $targets) {
  $name = $map[$p]

  if ($Clear) {
    [Environment]::SetEnvironmentVariable($name, $null, 'User')
    Write-Host "$name removed from the USER environment."
    continue
  }

  $secure = Read-Host -Prompt "Paste $name (input is hidden)" -AsSecureString
  if ($secure.Length -eq 0) {
    Write-Host "$name left unchanged - nothing was entered."
    continue
  }

  $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  try {
    $plain = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)
    [Environment]::SetEnvironmentVariable($name, $plain, 'User')
    Write-Host "$name set in the USER environment. Open a new terminal before anything reads it."
  }
  finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
    $plain = $null
    $secure = $null
  }
}

Write-Host ''
Write-Host 'Done. Verify with: pwsh -File scripts\verify-cloud-endpoints.ps1'
Write-Host 'Note: every cloud slot is OFF by default in the product, and a slot that is enabled still'
Write-Host 'needs a spend ceiling before a single call may be made. Neither is changed by this script.'
