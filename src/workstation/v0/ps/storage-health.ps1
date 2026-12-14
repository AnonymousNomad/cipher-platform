# storage-health.ps1 - read-only storage truth probe for Cipher.
# Emits ONE JSON object on stdout; probe failures become null/UNKNOWN fields,
# never synthetic healthy state.
#
# Sections:
#   disks        - Win32_DiskDrive (physical)
#   volumes      - Win32_LogicalDisk + Get-Volume health/fs/free
#   mapping      - volume letter -> physical disk index (partition chain)
#   reliability  - Get-PhysicalDisk | Get-StorageReliabilityCounter (may fail)
#   events       - recent System-log storage errors/warnings (bad blocks etc.)
#
# Read-only: no chkdsk, no repairs, no scans, no writes.
$ErrorActionPreference = 'Continue'
$out = [ordered]@{
  ts = (Get-Date).ToUniversalTime().ToString('o')
  disks = @(); volumes = @(); mapping = @(); reliability = @(); events = @()
  probe_errors = @()
}

try {
  $out.disks = Get-CimInstance Win32_DiskDrive | ForEach-Object {
    [ordered]@{
      index = $_.Index
      model = $_.Model
      serial = $_.SerialNumber
      size_bytes = [uint64]$_.Size
      status = $_.Status
      media_type = $_.MediaType
      device_id = $_.DeviceID
    }
  }
} catch { $out.probe_errors += "disks: $($_.Exception.Message)" }

try {
  $out.volumes = Get-CimInstance Win32_LogicalDisk -Filter 'DriveType=3' | ForEach-Object {
    $ld = $_
    $vol = $null
    try { $vol = Get-Volume -DriveLetter $ld.DeviceID[0] -ErrorAction Stop } catch {}
    [ordered]@{
      letter = $ld.DeviceID
      fs = $ld.FileSystem
      total_bytes = [uint64]$ld.Size
      free_bytes = [uint64]$ld.FreeSpace
      volume_health = if ($vol) { [string]$vol.HealthStatus } else { $null }
      operational_status = if ($vol) { @($vol.OperationalStatus) -join ',' } else { $null }
    }
  }
} catch { $out.probe_errors += "volumes: $($_.Exception.Message)" }

try {
  # volume letter -> partition -> physical disk index.
  # Antecedent DeviceID format: "Disk #0, Partition #1" (no DiskIndex property).
  # Parse each association with its own regex variables: $Matches is global
  # state, so consecutive -match/-replace calls clobber each other.
  $map = @{}
  foreach ($assoc in (Get-CimInstance Win32_LogicalDiskToPartition)) {
    $letter = $null
    if ($assoc.Dependent -match 'DeviceID\s*=\s*"([^"]+)"') { $letter = $Matches[1] }
    $diskIdx = $null
    if ($assoc.Antecedent -match 'Disk #(\d+)') { $diskIdx = $Matches[1] -as [int] }
    if (-not $letter -or $null -eq $diskIdx) { continue }
    if (-not $map.ContainsKey($letter)) { $map[$letter] = @() }
    # NOTE: "-not $arr -contains $x" parses as "(-not $arr) -contains $x"
    # (unary -not binds first) which is ALWAYS false for an empty array.
    # -notin has no such trap.
    if ($diskIdx -notin $map[$letter]) { $map[$letter] += $diskIdx }
  }
  $out.mapping = $map.GetEnumerator() | ForEach-Object {
    [ordered]@{ letter = $_.Key; disk_indices = $_.Value }
  }
} catch { $out.probe_errors += "mapping: $($_.Exception.Message)" }

try {
  $out.reliability = Get-PhysicalDisk | ForEach-Object {
    $pd = $_
    $rc = $null
    try { $rc = $pd | Get-StorageReliabilityCounter -ErrorAction Stop } catch {}
    [ordered]@{
      device_id = $pd.DeviceId
      friendly_name = $pd.FriendlyName
      health_status = [string]$pd.HealthStatus
      operational = [string]$pd.OperationalStatus
      read_errors_total = if ($rc) { $rc.ReadErrorsTotal } else { $null }
      read_errors_uncorrected = if ($rc) { $rc.ReadErrorsUncorrected } else { $null }
      write_errors_total = if ($rc) { $rc.WriteErrorsTotal } else { $null }
      write_errors_uncorrected = if ($rc) { $rc.WriteErrorsUncorrected } else { $null }
      wear = if ($rc) { $rc.Wear } else { $null }
      temperature = if ($rc) { $rc.Temperature } else { $null }
      reliability_probe_ok = [bool]$rc
    }
  }
} catch { $out.probe_errors += "reliability: $($_.Exception.Message)" }

try {
  # Storage-relevant System-log evidence, 7 days, errors+warnings.
  $since = (Get-Date).AddDays(-7)
  $providers = 'disk','stornvme','Ntfs','volmgr','volsnap','iaStor','storahci','Disk'
  $out.events = Get-WinEvent -FilterHashtable @{
    LogName = 'System'; Level = 1,2,3; StartTime = $since
  } -ErrorAction Stop |
    Where-Object { $providers -contains $_.ProviderName } |
    Select-Object -First 40 |
    ForEach-Object {
      [ordered]@{
        ts = $_.TimeCreated.ToUniversalTime().ToString('o')
        provider = $_.ProviderName
        level = $_.LevelDisplayName
        event_id = $_.Id
        message = ($_.Message -replace '\s+', ' ').Substring(0, [Math]::Min(220, $_.Message.Length))
      }
    }
} catch { $out.probe_errors += "events: $($_.Exception.Message)" }

ConvertTo-Json -InputObject $out -Depth 4 -Compress
