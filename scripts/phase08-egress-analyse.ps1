param(
  [string]$RunRecord = 'E:\cipher-platform\evidence\phase-08-mission-egress-run.json',
  [string]$OutFile = 'E:\cipher-platform\evidence\phase-08-mission-egress.json'
)
$ErrorActionPreference = 'Continue'
# READ THE CAPTURE AND ATTRIBUTE IT.
#
# The reader is Get-WinEvent on the .etl, NOT tracerpt: measured 2026-12-08, a
# tracerpt CSV collapses the payload to a summary and prints header process ids
# in hex, so the control's connection was invisible in it while the same trace
# read natively carried 213 events for the control's id.
#
# Destinations are taken from the rendered messages: 'DstAddr: x' (route and
# source-address lookups) and 'for Destination x' (source-address selection).
# This covers what was measured; it is not a claim that every connection attempt
# produces one of those events.

$run = Get-Content -LiteralPath $RunRecord -Raw | ConvertFrom-Json
$etl = [string]$run.etl
$tree = @($run.tree_pids | ForEach-Object { [int]$_ })
$controlPid = [int]$run.control.pid
$watched = @($tree + $controlPid | Select-Object -Unique)

function Classify([string]$addr) {
  if ($addr -match '^127\.') { return 'loopback' }
  if ($addr -eq '::1') { return 'loopback' }
  if ($addr -eq '0.0.0.0' -or $addr -eq '::') { return 'unspecified' }
  if ($addr -match '^fe80:' -or $addr -match '^169\.254\.') { return 'link-local' }
  if ($addr -match '^ff02:' -or $addr -match '^224\.') { return 'multicast' }
  return 'external'
}

$perPid = @{}
$total = 0
$watchedEvents = 0
$unrendered = 0

Get-WinEvent -Path $etl -Oldest -ErrorAction SilentlyContinue | ForEach-Object {
  $total++
  $procId = $_.ProcessId
  if ($watched -notcontains $procId) { return }
  $watchedEvents++
  if (-not $perPid.ContainsKey($procId)) {
    $perPid[$procId] = [ordered]@{ pid = $procId; events = 0; destinations = @{}; providers = @{} }
  }
  $entry = $perPid[$procId]
  $entry.events++
  $prov = $_.ProviderName
  if ($prov) { if (-not $entry.providers.ContainsKey($prov)) { $entry.providers[$prov] = 0 }; $entry.providers[$prov]++ }
  $msg = ''
  try { $msg = [string]$_.Message } catch { $msg = '' }
  if (-not $msg) { $unrendered++; return }
  foreach ($m in [regex]::Matches($msg, 'DstAddr:\s*([0-9a-fA-F:.]+)')) {
    $d = $m.Groups[1].Value.TrimEnd('.')
    if (-not $entry.destinations.ContainsKey($d)) { $entry.destinations[$d] = 0 }
    $entry.destinations[$d]++
  }
  foreach ($m in [regex]::Matches($msg, 'for Destination\s+([0-9a-fA-F:.]+)')) {
    $d = $m.Groups[1].Value.TrimEnd('.')
    if (-not $entry.destinations.ContainsKey($d)) { $entry.destinations[$d] = 0 }
    $entry.destinations[$d]++
  }
}

$rows = @()
foreach ($key in $perPid.Keys) {
  $entry = $perPid[$key]
  $dests = @()
  foreach ($d in $entry.destinations.Keys) {
    $dests += [ordered]@{ address = $d; class = (Classify $d); events = $entry.destinations[$d] }
  }
  $rows += [ordered]@{
    pid = $entry.pid
    role = if ($tree -contains $entry.pid) { 'daemon-tree' } else { 'positive-control' }
    events = $entry.events
    providers = $entry.providers
    destinations = @($dests | Sort-Object -Property class, address)
  }
}

$treeExternal = @($rows | Where-Object { $_.role -eq 'daemon-tree' } | ForEach-Object { $_.destinations } | Where-Object { $_.class -eq 'external' })
$treeLoopback = @($rows | Where-Object { $_.role -eq 'daemon-tree' } | ForEach-Object { $_.destinations } | Where-Object { $_.class -eq 'loopback' })
$controlExternal = @($rows | Where-Object { $_.role -eq 'positive-control' } | ForEach-Object { $_.destinations } | Where-Object { $_.class -eq 'external' })

$result = [ordered]@{
  schema = 'cipher-phase08-mission-egress/1'
  extractor = @('DstAddr:\s*([0-9a-fA-F:.]+)', 'for Destination\s+([0-9a-fA-F:.]+)')
  classification = 'loopback = 127.0.0.0/8 and ::1; unspecified = 0.0.0.0 and ::; link-local = fe80::/10 and 169.254.0.0/16; multicast = ff02:: and 224.0.0.0/4; everything else is external'
  analysed_at = (Get-Date).ToUniversalTime().ToString('o')
  etl = $etl
  etl_bytes = $run.etl_bytes
  mission = $run.mission
  control = $run.control
  tree_pids = $tree
  control_pid = $controlPid
  total_events_read = $total
  watched_events = $watchedEvents
  events_without_rendered_message = $unrendered
  per_pid = @($rows | Sort-Object -Property pid)
  daemon_tree_external_destinations = @($treeExternal | ForEach-Object { $_.address } | Select-Object -Unique)
  daemon_tree_loopback_destinations = @($treeLoopback | ForEach-Object { $_.address } | Select-Object -Unique)
  control_external_destinations = @($controlExternal | ForEach-Object { $_.address } | Select-Object -Unique)
  control_detected = ($controlExternal.Count -gt 0)
  # THE ANALYSER REFUSES TO REPORT A ZERO WITHOUT THE CONTROL. A zero with no
  # detected control is an instrument failure, and it is labelled as one.
  verdict = if (-not ($controlExternal.Count -gt 0)) { 'INSTRUMENT_FAILED: the positive control was not detected, so a zero here is not a result' } elseif ($treeExternal.Count -eq 0) { 'ZERO_EXTERNAL_DESTINATIONS_IN_DAEMON_TREE' } else { 'EXTERNAL_DESTINATIONS_FOUND_IN_DAEMON_TREE' }
  tree_external_count = $treeExternal.Count
}
$result | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath $OutFile -Encoding UTF8
Write-Output ('RESULT: ' + ($result | ConvertTo-Json -Compress -Depth 6))
