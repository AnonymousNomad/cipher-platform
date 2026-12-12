param(
  [string]$RunRecord = 'E:\cipher-platform\evidence\phase-08-mission-egress-run.json',
  [string]$OutFile = 'E:\cipher-platform\evidence\phase-08-mission-egress.json'
)
$ErrorActionPreference = 'Continue'

# THE EGRESS ANALYSER, CORRECTED 2026-12-12 AGAINST THE MEASURED TRACE.
#
# THE OLD EXTRACTOR WAS WRONG IN THREE WAYS. ALL THREE WERE FOUND BY READING
# THE TRACE, NOT BY GUESSING, AND THE MIC RECEIPT THAT REPORTED 'EXTERNAL
# DESTINATIONS FOUND IN DAEMON TREE' WAS A FALSE POSITIVE BUILT ON THE FIRST.
#
#  1. IT COUNTED ROUTE LOOKUPS AS DESTINATIONS. The patterns 'DstAddr: X' and
#     'for Destination X' come from TCPIP event 1370 (a ROUTE LOOKUP), 1326 and
#     1619 (a SOURCE-ADDRESS SELECTION). A lookup is the kernel being asked
#     'how would I get there?'. It is not a connection. The old mic receipt's
#     single 'external destination' was one route lookup by the wake-word
#     runtime, and the old analyser called it a destination.
#
#  2. IT ATTRIBUTED BY THE ETW PROCESS ID. For the connection event (1300) the
#     ETW process id is the TRACER, not the owner: all 50 connection events in
#     the measured trace carried the tracer's pid, while the owner is in the
#     message's 'PID = N' field. The old analyser attributed the whole
#     system's connections to one unrelated process.
#
#  3. IT TREATED A CONTEXT MARKER AS AN OWNER. The live socket events (1332
#     'TCP send event', 1466/1467 WFP-ALE endpoint insertion and deletion)
#     carry the ETW process id of WHATEVER PROCESS WAS IN CONTEXT, which for
#     stack-internal activity is not the socket's owner. In the measured trace
#     the wake-word runtime was the context for two send events on a socket
#     owned by an unrelated background process. The owner is recovered from
#     the connection POINTER, which both event families carry, and from the
#     socket table, which asserts ownership from the kernel.
#
# A DESTINATION IS A CONNECTION, AND A CONNECTION HAS AN OWNER.

$run = Get-Content -LiteralPath $RunRecord -Raw | ConvertFrom-Json
$etl = [string]$run.etl
$tree = @($run.tree_pids | ForEach-Object { [int]$_ } | Sort-Object -Unique)

# THE CONTROL IS NAMED, NOT GUESSED. The old analyser called every process
# that was not in the tree 'positive-control', so the machine's own background
# connections counted as control evidence and the control check could pass for
# the wrong reason.
$controlPids = @()
foreach ($p in @($run.control_pids)) { if ($p) { $controlPids += [int]$p } }
if ($run.control -and $run.control.pid) { $controlPids += [int]$run.control.pid }
if ($run.hold_control -and $run.hold_control.pid) { $controlPids += [int]$run.hold_control.pid }
if ($run.udp_control -and $run.udp_control.pid) { $controlPids += [int]$run.udp_control.pid }
$controlPids = @($controlPids | Sort-Object -Unique)

# THE CREATION TIMES, WHEN THE RUN RECORDED THEM. A pid is only an identity
# together with its creation time; without it the attribution is UNVERIFIED,
# never silently strong.
$created = @{}
if ($run.tree_created) {
  foreach ($p in $run.tree_created.PSObject.Properties) { $created[[int]$p.Name] = [string]$p.Value }
}
if ($run.control_created) {
  foreach ($p in $run.control_created.PSObject.Properties) { $created[[int]$p.Name] = [string]$p.Value }
}
$aliveAtEnd = @()
if ($run.tree_alive_at_end) { $aliveAtEnd = @($run.tree_alive_at_end | ForEach-Object { [int]$_ }) }
$reused = @()
if ($run.tree_reused_pids) { $reused = @($run.tree_reused_pids | ForEach-Object { [int]$_ }) }
$names = @{}
if ($run.tree_names) { foreach ($p in $run.tree_names.PSObject.Properties) { $names[[int]$p.Name] = [string]$p.Value } }

function Classify([string]$addr) {
  if (-not $addr) { return 'unknown' }
  if ($addr -match '^127\.') { return 'loopback' }
  if ($addr -eq '::1') { return 'loopback' }
  if ($addr -eq '0.0.0.0' -or $addr -eq '::') { return 'unspecified' }
  if ($addr -match '^fe80:' -or $addr -match '^169\.254\.') { return 'link-local' }
  if ($addr -match '^ff02:' -or $addr -match '^224\.') { return 'multicast' }
  return 'external'
}

function Parse-Iso([string]$s) {
  if (-not $s) { return $null }
  try { return [datetime]::Parse($s, [Globalization.CultureInfo]::InvariantCulture, [Globalization.DateTimeStyles]::RoundtripKind).ToUniversalTime() } catch { return $null }
}

# THE STRENGTH OF AN ATTRIBUTION. It is never a matter of opinion.
#   strong     - the pid's creation time is known, the event postdates it, the
#                pid was not reused during the run and it was alive at the end.
#   weak-*     - the pid was released before the end (a short-lived child), or
#                the pid was observed under two creation times.
#   void-*     - the event PREDATES the process we observed holding the pid, so
#                the event belongs to an earlier process: the pid was reused.
#   unverified - the run never recorded the pid's creation time.
function Get-Strength([int]$processId, $at) {
  if (-not $created.ContainsKey($processId)) { return 'unverified-no-creation-time' }
  $c = Parse-Iso $created[$processId]
  if (-not $c) { return 'unverified-no-creation-time' }
  if ($at -and ([datetime]$at) -lt $c) { return 'void-pid-reused-before-event' }
  if ($reused -contains $processId) { return 'weak-pid-reused-during-run' }
  if ($aliveAtEnd.Count -gt 0 -and ($aliveAtEnd -notcontains $processId)) { return 'weak-short-lived-child' }
  return 'strong'
}

function Get-Role([int]$processId) {
  if ($tree -contains $processId) { return 'daemon-tree' }
  if ($controlPids -contains $processId) { return 'positive-control' }
  return 'other-system-process'
}

$perPid = @{}
function Get-Row([int]$processId) {
  if (-not $perPid.ContainsKey($processId)) {
    $perPid[$processId] = [ordered]@{
      pid = $processId
      role = (Get-Role $processId)
      name = $(if ($names.ContainsKey($processId)) { $names[$processId] } else { $null })
      created = $(if ($created.ContainsKey($processId)) { $created[$processId] } else { $null })
      alive_at_end = ($aliveAtEnd -contains $processId)
      connections_at_trace_start = @()
      socket_activity_owned = @()
      socket_activity_in_context = @()
      route_lookups = @()
    }
  }
  return $perPid[$processId]
}

# THE CONNECTION IDENTITY IS POINTER PLUS BOTH ENDPOINTS. A kernel pointer
# can be reused with a different local and remote endpoint inside one trace,
# so pointer alone would attribute a new socket to a stale owner. An owner is
# resolved only when the pointer AND the complete endpoint tuple match.
$pointerOwner = @{}
$connections = New-Object System.Collections.ArrayList
$activities = New-Object System.Collections.ArrayList
$routeLookups = @{}
$routeEvents = New-Object System.Collections.ArrayList
$total = 0
$unrendered = 0
$notAttributable = 0

$reConn = 'TCP: connection (0x[0-9a-fA-F]+) \(local=\[?([0-9a-fA-F:.]+)\]?:(\d+) remote=\[?([0-9a-fA-F:.]+)\]?:(\d+)\)'
$reOwner = 'PID = (\d+)'
$reState = 'State = (\w+)'
$reUdp = 'UDP: endpoint (0x[0-9a-fA-F]+) \(LocalAddress = \[?([0-9a-fA-F:.]+?)(?:%\d+)?\]?:(\d+), RemoteAddress = \[?([0-9a-fA-F:.]+?)(?:%\d+)?\]?:(\d+)\) sending .* PID = (\d+)'

Get-WinEvent -Path $etl -Oldest -ErrorAction SilentlyContinue | ForEach-Object {
  $total++
  $ev = $_
  $id = [int]$ev.Id
  $at = $ev.TimeCreated.ToUniversalTime()
  if ($id -eq 1300) {
    $msg = ''
    try { $msg = [string]$ev.Message } catch { $msg = '' }
    if (-not $msg) { $unrendered++; return }
    $cm = [regex]::Match($msg, $reConn)
    if (-not $cm.Success) { return }
    $pointer = $cm.Groups[1].Value
    $om = [regex]::Match($msg, $reOwner)
    $sm = [regex]::Match($msg, $reState)
    $owner = $(if ($om.Success) { [int]$om.Groups[1].Value } else { -1 })
    $identity = $pointer + '|' + $cm.Groups[2].Value + ':' + $cm.Groups[3].Value + '|' + $cm.Groups[4].Value + ':' + $cm.Groups[5].Value
    if ($owner -ge 0) { $pointerOwner[$identity] = $owner }
    [void]$connections.Add([ordered]@{
      pointer = $pointer
      owner = $owner
      local = $cm.Groups[2].Value
      local_port = [int]$cm.Groups[3].Value
      remote = $cm.Groups[4].Value
      remote_port = [int]$cm.Groups[5].Value
      state = $(if ($sm.Success) { $sm.Groups[1].Value } else { $null })
      at = $at
      at_iso = $at.ToString('o')
    })
    return
  }
  if ($id -eq 1033) {
    # CONNECT COMPLETED IS LIVE, INDEPENDENTLY OWNED TCP EVIDENCE. Unlike a
    # send event's context pid, this message names the owning PID explicitly.
    $msg = ''
    try { $msg = [string]$ev.Message } catch { $msg = '' }
    if (-not $msg) { $unrendered++; return }
    $cm = [regex]::Match($msg, $reConn)
    $om = [regex]::Match($msg, $reOwner)
    if (-not $cm.Success -or -not $om.Success) { $notAttributable++; return }
    $pointer = $cm.Groups[1].Value
    $owner = [int]$om.Groups[1].Value
    $identity = $pointer + '|' + $cm.Groups[2].Value + ':' + $cm.Groups[3].Value + '|' + $cm.Groups[4].Value + ':' + $cm.Groups[5].Value
    $pointerOwner[$identity] = $owner
    [void]$activities.Add([ordered]@{
      kind = 'tcp-connect-completed'
      event_id = $id
      pointer = $pointer
      context_pid = [int]$ev.ProcessId
      owner = $owner
      local = $cm.Groups[2].Value
      local_port = [int]$cm.Groups[3].Value
      remote = $cm.Groups[4].Value
      remote_port = [int]$cm.Groups[5].Value
      at = $at
      at_iso = $at.ToString('o')
    })
    return
  }
  if ($id -eq 1332 -or $id -eq 1466 -or $id -eq 1467) {
    $msg = ''
    try { $msg = [string]$ev.Message } catch { $msg = '' }
    if (-not $msg) { $unrendered++; return }
    $cm = [regex]::Match($msg, $reConn)
    if (-not $cm.Success) { $notAttributable++; return }
    $pointer = $cm.Groups[1].Value
    $identity = $pointer + '|' + $cm.Groups[2].Value + ':' + $cm.Groups[3].Value + '|' + $cm.Groups[4].Value + ':' + $cm.Groups[5].Value
    $owner = $(if ($pointerOwner.ContainsKey($identity)) { [int]$pointerOwner[$identity] } else { -1 })
    [void]$activities.Add([ordered]@{
      kind = $(if ($id -eq 1332) { 'tcp-send-event' } elseif ($id -eq 1466) { 'wfp-remote-endpoint-insertion' } else { 'wfp-remote-endpoint-deletion' })
      event_id = $id
      pointer = $pointer
      context_pid = [int]$ev.ProcessId
      owner = $owner
      local = $cm.Groups[2].Value
      local_port = [int]$cm.Groups[3].Value
      remote = $cm.Groups[4].Value
      remote_port = [int]$cm.Groups[5].Value
      at = $at
      at_iso = $at.ToString('o')
    })
    return
  }
  if ($id -eq 1169) {
    # UDP SEND IS INDEPENDENTLY OWNED. The message carries the remote endpoint
    # AND the owning PID, so UDP does not depend on ETW context or the TCP
    # connection table. Event 1170 is inbound delivery and is not a destination.
    $msg = ''
    try { $msg = [string]$ev.Message } catch { $msg = '' }
    if (-not $msg) { $unrendered++; return }
    $um = [regex]::Match($msg, $reUdp)
    if (-not $um.Success) { $notAttributable++; return }
    [void]$activities.Add([ordered]@{
      kind = 'udp-send-event'
      event_id = $id
      pointer = $um.Groups[1].Value
      context_pid = [int]$ev.ProcessId
      owner = [int]$um.Groups[6].Value
      local = $um.Groups[2].Value
      local_port = [int]$um.Groups[3].Value
      remote = $um.Groups[4].Value
      remote_port = [int]$um.Groups[5].Value
      at = $at
      at_iso = $at.ToString('o')
    })
    return
  }
  if ($id -eq 1370 -or $id -eq 1326 -or $id -eq 1619 -or $id -eq 1371) {
    $msg = ''
    try { $msg = [string]$ev.Message } catch { $msg = '' }
    if (-not $msg) { $unrendered++; return }
    $found = @()
    foreach ($m in [regex]::Matches($msg, 'DstAddr:\s*([0-9a-fA-F:.]+)')) { $found += $m.Groups[1].Value.TrimEnd('.') }
    foreach ($m in [regex]::Matches($msg, 'for Destination\s+([0-9a-fA-F:.]+)')) { $found += $m.Groups[1].Value.TrimEnd('.') }
    if ($found.Count -eq 0) { return }
    if ($id -eq 1370) {
      $dm = [regex]::Match($msg, 'DstAddr:\s*([0-9a-fA-F:.]+)')
      $sm = [regex]::Match($msg, 'ConstrainSrcAddr:\s*([0-9a-fA-F:.]+)')
      if ($dm.Success) {
        [void]$routeEvents.Add([ordered]@{
          context_pid = [int]$ev.ProcessId
          address = $dm.Groups[1].Value.TrimEnd('.')
          constrained_source = $(if ($sm.Success) { $sm.Groups[1].Value.TrimEnd('.') } else { $null })
          at = $at
          at_iso = $at.ToString('o')
        })
      }
    }
    $p = [int]$ev.ProcessId
    if (-not $routeLookups.ContainsKey($p)) { $routeLookups[$p] = [ordered]@{ addresses = @{}; events = 0; event_ids = @{} } }
    $entry = $routeLookups[$p]
    $entry.events++
    $idKey = [string]$id
    if (-not $entry.event_ids.ContainsKey($idKey)) { $entry.event_ids[$idKey] = 0 }
    $entry.event_ids[$idKey]++
    foreach ($a in $found) {
      if (-not $entry.addresses.ContainsKey($a)) { $entry.addresses[$a] = [ordered]@{ address = $a; class = (Classify $a); events = 0 } }
      $entry.addresses[$a].events++
    }
    return
  }
  # TIMERS, DATA INDICATIONS AND THE OTHER STACK INTERNALS CARRY NO
  # OWNERSHIP. They are counted and dropped, never counted against a process.
  $notAttributable++
}

# ROUTE LOOKUPS HAVE NO OWNER-BEARING CHAIN. A DPC route lookup carries the
# process that happened to be in context, not the requester. Destination and
# constrained source are recorded as diagnostic candidates ONLY: a source IP is
# host-wide and is not a unique socket identity. Without a pointer or local port
# tied to an owner-bearing 1002/1031/1033 or UDP 1169 chain, it stays UNRESOLVED.
$ownedEndpoints = @(@($connections) + @($activities) | Where-Object { $_.owner -ge 0 })
$routeAttributions = @()
foreach ($r in $routeEvents) {
  $src = [string]$r.constrained_source
  $unspecified = (-not $src) -or $src -eq '0.0.0.0' -or $src -eq '::'
  $candidates = @()
  if (-not $unspecified) {
    $candidates = @($ownedEndpoints | Where-Object { $_.remote -eq $r.address -and $_.local -eq $src })
  }
  $ownerIds = @($candidates | ForEach-Object { [int]$_.owner } | Sort-Object -Unique)
  # NEVER RESOLVE FROM SOURCE+DESTINATION ALONE. The candidate list is kept
  # for diagnosis, but it cannot establish the requester or socket owner.
  $owner = -1
  $routeAttributions += [ordered]@{
    context_pid = [int]$r.context_pid
    context_role = (Get-Role ([int]$r.context_pid))
    address = [string]$r.address
    constrained_source = $src
    at = $r.at_iso
    owner = $owner
    owner_role = $null
    candidate_owner_ids = $ownerIds
    status = 'unresolved-no-owner-bearing-chain-with-pointer-or-local-port'
  }
}

# ASSEMBLE. A CONNECTION IS OWNED. AN ACTIVITY IS OWNED WHEN THE POINTER
# RESOLVES, AND IS CONTEXT-ONLY WHEN IT DOES NOT.
foreach ($c in $connections) {
  $owner = [int]$c.owner
  if ($owner -lt 0) { continue }
  $row = Get-Row $owner
  $row.connections_at_trace_start += [ordered]@{
    local = $c.local
    local_port = $c.local_port
    remote = $c.remote
    remote_port = $c.remote_port
    class = (Classify $c.remote)
    state = $c.state
    at = $c.at_iso
    attribution_strength = (Get-Strength $owner $c.at)
  }
}

foreach ($a in $activities) {
  $owner = [int]$a.owner
  $cls = Classify $a.remote
  if ($owner -ge 0) {
    $row = Get-Row $owner
    $row.socket_activity_owned += [ordered]@{
      kind = $a.kind
      remote = $a.remote
      remote_port = $a.remote_port
      class = $cls
      at = $a.at_iso
      attribution_strength = (Get-Strength $owner $a.at)
    }
  } else {
    $row = Get-Row ([int]$a.context_pid)
    $row.socket_activity_in_context += [ordered]@{
      kind = $a.kind
      remote = $a.remote
      remote_port = $a.remote_port
      class = $cls
      at = $a.at_iso
      owner_note = 'the socket owner could not be resolved from the connection pointer, so this is recorded against the process that was in context, not against an owner'
    }
  }
}

foreach ($p in $routeLookups.Keys) {
  $pidNum = [int]$p
  $row = Get-Row $pidNum
  $rl = $routeLookups[$p]
  $addrs = @()
  foreach ($a in $rl.addresses.Keys) {
    $addrs += [ordered]@{ address = $a; class = (Classify $a); events = $rl.addresses[$a].events }
  }
  $row.route_lookups += [ordered]@{
    events = $rl.events
    event_ids = $rl.event_ids
    addresses = @($addrs | Sort-Object -Property class, address)
    note = 'a route lookup or a source-address selection observed with this process id in ETW CONTEXT. The context process is not a proven requester or socket owner, and the event is NOT a connection.'
  }
}

$rows = @()
foreach ($key in $perPid.Keys) { $rows += $perPid[$key] }
$treeRows = @($rows | Where-Object { $_.role -eq 'daemon-tree' })
$controlRows = @($rows | Where-Object { $_.role -eq 'positive-control' })
$otherRows = @($rows | Where-Object { $_.role -eq 'other-system-process' })

$treeStartConns = @($treeRows | ForEach-Object { $_.connections_at_trace_start })
$treeOwnedActivity = @($treeRows | ForEach-Object { $_.socket_activity_owned })
$treeContextActivity = @($treeRows | ForEach-Object { $_.socket_activity_in_context })
$treeRouteRows = @($treeRows | ForEach-Object { $_.route_lookups })
$treeExternalStart = @($treeStartConns | Where-Object { $_.class -eq 'external' })
$treeExternalOwned = @($treeOwnedActivity | Where-Object { $_.class -eq 'external' })
$treeExternalContext = @($treeContextActivity | Where-Object { $_.class -eq 'external' })
$treeExternalRoutes = @($treeRouteRows | ForEach-Object { $_.addresses } | Where-Object { $_.class -eq 'external' })
$controlStartConns = @($controlRows | ForEach-Object { $_.connections_at_trace_start })
$controlOwnedActivity = @($controlRows | ForEach-Object { $_.socket_activity_owned })
$controlContextActivity = @($controlRows | ForEach-Object { $_.socket_activity_in_context })
$controlRouteRows = @($controlRows | ForEach-Object { $_.route_lookups })
$controlExternalStart = @($controlStartConns | Where-Object { $_.class -eq 'external' })
$controlExternalOwned = @($controlOwnedActivity | Where-Object { $_.class -eq 'external' })
$controlUdpExternal = @($controlExternalOwned | Where-Object { $_.kind -eq 'udp-send-event' })
$controlExternalContext = @($controlContextActivity | Where-Object { $_.class -eq 'external' })
$controlExternalRoutes = @($controlRouteRows | ForEach-Object { $_.addresses } | Where-Object { $_.class -eq 'external' })
$otherExternal = @($otherRows | ForEach-Object { $_.connections_at_trace_start } | Where-Object { $_.class -eq 'external' })

# THE SECOND INSTRUMENT: the socket table, sampled during the window. The ETW
# capture cannot see a connection that already existed or a reused socket; this
# can, because it reads what the kernel reports as open right now, AND IT
# NAMES THE OWNING PROCESS, which is what the ETW process id does not.
$samplesFile = [string]$run.socket_samples_file
$socketRows = @()
$socketTreeExternal = @()
$socketTreeLoopback = @()
$socketControlExternal = @()
$socketSamples = 0
$socketWatchPasses = 0
if ($samplesFile -and (Test-Path -LiteralPath $samplesFile)) {
  $rawSamples = [string](Get-Content -LiteralPath $samplesFile -Raw -ErrorAction SilentlyContinue)
  $parsedSamples = $null
  try { $parsedSamples = $rawSamples | ConvertFrom-Json } catch { $parsedSamples = $null }
  if ($parsedSamples) {
    $socketSamples = @($parsedSamples).Count
    $byPidSock = @{}
    foreach ($s in @($parsedSamples)) {
      if ($s.type -eq 'watch') { $socketWatchPasses++; continue }
      if (-not $s.remote_address) { continue }
      $spid = [int]$s.pid
      if (-not $byPidSock.ContainsKey($spid)) { $byPidSock[$spid] = @{} }
      $addr = [string]$s.remote_address
      $key = $addr + '|' + [string]$s.state
      if (-not $byPidSock[$spid].ContainsKey($key)) { $byPidSock[$spid][$key] = [ordered]@{ address = $addr; state = [string]$s.state; class = (Classify $addr); seen = 0 } }
      $byPidSock[$spid][$key].seen++
    }
    foreach ($spid in $byPidSock.Keys) {
      $pidNum = [int]$spid
      $entries = @($byPidSock[$spid].Values | ForEach-Object { [ordered]@{ address = $_.address; state = $_.state; class = $_.class; seen = $_.seen } })
      $role = Get-Role $pidNum
      $socketRows += [ordered]@{ pid = $pidNum; role = $role; name = $(if ($names.ContainsKey($pidNum)) { $names[$pidNum] } else { $null }); created = $(if ($created.ContainsKey($pidNum)) { $created[$pidNum] } else { $null }); attribution_strength = (Get-Strength $pidNum $null); connections = @($entries | Sort-Object -Property class, address) }
      $ext = @($entries | Where-Object { $_.class -eq 'external' -and $_.state -ne 'Listen' })
      if ($role -eq 'daemon-tree') {
        $socketTreeExternal += $ext
        $socketTreeLoopback += @($entries | Where-Object { $_.class -eq 'loopback' })
      } elseif ($role -eq 'positive-control') {
        $socketControlExternal += $ext
      }
    }
  }
}

# THE INDEPENDENT REQUESTER SOURCE, WHEN THE OPERATOR ENABLED IT FOR THIS RUN.
# Security 5156 (permitted) and 5157 (blocked) name the application process and
# the complete source/destination tuple. Unlike a TCPIP context pid, this is the
# process that attempted the connection. Both outcomes count as an attempt.
$securityRequested = ($run.security_audit_requested -eq $true)
$securityRows = @()
$securityEventsRead = 0
$securityEventsWatched = 0
$securityTreeExternal = @()
$securityControlExternal = @()
$securityTreeOther = @()
if ($securityRequested) {
  $start = Parse-Iso $run.at
  $end = Parse-Iso $run.finished_at
  if ($start -and $end) {
    $filter = @{ LogName = 'Security'; Id = @(5156, 5157); StartTime = $start.ToLocalTime().AddSeconds(-1); EndTime = $end.ToLocalTime().AddSeconds(1) }
    Get-WinEvent -FilterHashtable $filter -ErrorAction SilentlyContinue | ForEach-Object {
      $securityEventsRead++
      $sev = $_
      $data = @{}
      try {
        [xml]$sx = $sev.ToXml()
        foreach ($d in $sx.Event.EventData.Data) { $data[[string]$d.Name] = [string]$d.'#text' }
      } catch { $data = @{} }
      $hex = [string]$data.ProcessID
      $owner = -1
      if ($hex) { try { $owner = $(if ($hex -match '^0x') { [Convert]::ToInt32($hex, 16) } else { [int]$hex }) } catch { $owner = -1 } }
      if ($owner -lt 0 -or (($tree + $controlPids) -notcontains $owner)) { return }
      $securityEventsWatched++
      $msg = ''
      try { $msg = [string]$sev.Message } catch { $msg = '' }
      $dm = [regex]::Match($msg, 'Direction:\s*(Inbound|Outbound)')
      $direction = $(if ($dm.Success) { $dm.Groups[1].Value } else { [string]$data.Direction })
      $dest = [string]$data.DestAddress
      $row = [ordered]@{
        event_id = [int]$sev.Id
        outcome = $(if ($sev.Id -eq 5156) { 'permitted' } else { 'blocked' })
        record_id = $sev.RecordId
        at = $sev.TimeCreated.ToUniversalTime().ToString('o')
        pid = $owner
        role = (Get-Role $owner)
        application = [string]$data.Application
        direction = $direction
        source = [string]$data.SourceAddress
        source_port = [string]$data.SourcePort
        destination = $dest
        destination_port = [string]$data.DestPort
        protocol = [string]$data.Protocol
        class = (Classify $dest)
        attribution_strength = (Get-Strength $owner $sev.TimeCreated.ToUniversalTime())
      }
      $securityRows += $row
      if ($direction -eq 'Outbound' -and $row.class -eq 'external') {
        if ($row.role -eq 'daemon-tree') { $securityTreeExternal += $row }
        if ($row.role -eq 'positive-control') { $securityControlExternal += $row }
      } elseif ($row.role -eq 'daemon-tree') {
        $securityTreeOther += $row
      }
    }
  }
}
$securityControlDetected = ($securityControlExternal.Count -gt 0)

$etwControlDetected = ($controlExternalStart.Count -gt 0) -or ($controlExternalOwned.Count -gt 0) -or ($controlExternalContext.Count -gt 0) -or ($controlExternalRoutes.Count -gt 0)
$socketControlDetected = ($socketControlExternal.Count -gt 0)
$udpControlDetected = ($controlUdpExternal.Count -gt 0)
$foundConnection = ($treeExternalStart.Count -gt 0) -or ($treeExternalOwned.Count -gt 0) -or ($socketTreeExternal.Count -gt 0)
$foundContextActivity = ($treeExternalContext.Count -gt 0)
$unresolvedTreeRoutes = @($routeAttributions | Where-Object { $_.context_role -eq 'daemon-tree' -and $_.owner -lt 0 -and (Classify $_.address) -eq 'external' })
$foundRouteLookup = ($unresolvedTreeRoutes.Count -gt 0)

$verdict = if ($total -gt 0 -and $perPid.Count -eq 0) {
  'INSTRUMENT_FAILED: no process could be attributed, so nothing was measured'
} elseif (-not $socketControlDetected) {
  'INSTRUMENT_FAILED: the socket sampler attributed no external connection to the NAMED control'
} elseif (-not $etwControlDetected) {
  'INSTRUMENT_FAILED: the ETW capture attributed no external socket activity to the NAMED control'
} elseif (-not $udpControlDetected) {
  'INSTRUMENT_FAILED: the ETW capture did not detect the NAMED UDP control'
} elseif ($securityRequested -and -not $securityControlDetected) {
  'INSTRUMENT_FAILED: Security 5156/5157 did not detect an external outbound connection from a NAMED control'
} elseif ($securityRequested -and $securityTreeExternal.Count -gt 0) {
  'EXTERNAL_CONNECTION_ATTEMPTS_FOUND_IN_DAEMON_TREE (Security 5156/5157 requester events)'
} elseif ($foundConnection) {
  'EXTERNAL_CONNECTIONS_FOUND_IN_DAEMON_TREE'
} elseif ($foundContextActivity) {
  'NO_EXTERNAL_CONNECTION_OWNED_BY_THE_TREE; external socket activity WAS observed while a tree process was in context - see daemon_tree_external_socket_activity_in_context'
} elseif ($foundRouteLookup -and -not $securityRequested) {
  'NO_EXTERNAL_CONNECTION_OWNED_BY_THE_TREE; an external route lookup was observed with a tree pid in context, which is neither a connection nor independently established requester ownership - see external_route_lookups_with_tree_pid_in_context'
} elseif (-not $run.socket_coverage_gate) {
  'INSTRUMENT_LIMITED: socket-sampler coverage of short-lived children while alive was not recorded'
} elseif (-not $run.socket_coverage_gate.passed) {
  'INSTRUMENT_FAILED: the socket sampler did not watch every observed keyword-spotter child while it was alive'
} elseif ($securityRequested) {
  'ZERO_EXTERNAL_TCP_OR_UDP_CONNECTION_ATTEMPTS_OBSERVED_IN_DAEMON_TREE (Security 5156/5157 requester events, with named TCP and UDP controls detected; socket sampler live child coverage also passed; other protocols NOT VERIFIED)'
} else {
  'ZERO_EXTERNAL_TCP_OR_UDP_DESTINATIONS_OBSERVED_IN_DAEMON_TREE (TCP socket sampler with live child coverage; owner-tagged TCP connect completion and UDP sends; remaining ETW context is not ownership)'
}

$connFirst = $null
$connLast = $null
foreach ($c in $connections) {
  if ($null -eq $connFirst -or $c.at -lt $connFirst) { $connFirst = $c.at }
  if ($null -eq $connLast -or $c.at -gt $connLast) { $connLast = $c.at }
}
$connSpanMs = 0
if ($connFirst -and $connLast) { $connSpanMs = [math]::Round(($connLast - $connFirst).TotalMilliseconds, 3) }

$result = [ordered]@{
  schema = 'cipher-phase08-mission-egress/3'
  semantics = 'A DESTINATION IS A CONNECTION, AND A CONNECTION HAS AN OWNER. Connections are the start-of-trace table (TCPIP 1300), owned by the PID in the message. Live socket activity (TCPIP 1332 send events, 1466/1467 WFP-ALE endpoint insertion and deletion) is owned only when the connection pointer AND the complete local/remote endpoint tuple match; otherwise it is recorded against the process that was in CONTEXT, which is not an owner. Route lookups (1370) and source-address selections (1326/1619/1371) carry a process id in CONTEXT, not a proven requester, and are reported separately; they are NOT destinations.'
  classification = 'loopback = 127.0.0.0/8 and ::1; unspecified = 0.0.0.0 and ::; link-local = fe80::/10 and 169.254.0.0/16; multicast = ff02:: and 224.0.0.0/4; everything else is external'
  analysed_at = (Get-Date).ToUniversalTime().ToString('o')
  etl = $etl
  etl_bytes = $run.etl_bytes
  mission = $run.mission
  control = $run.control
  hold_control = $run.hold_control
  control_pids = $controlPids
  tree_pids = $tree
  tree_created = $run.tree_created
  tree_alive_at_end = $aliveAtEnd
  tree_reused_pids = $reused
  total_events_read = $total
  connection_table_entries = $connections.Count
  connection_table_span_ms = $connSpanMs
  connection_table_first_at = $(if ($connFirst) { $connFirst.ToString('o') } else { $null })
  socket_activity_events = $activities.Count
  events_not_attributable = $notAttributable
  events_without_rendered_message = $unrendered
  per_pid = @($rows | Sort-Object -Property pid)
  daemon_tree_external_connections = @($treeExternalStart | ForEach-Object { $_.remote })
  daemon_tree_external_connections_owned = @($treeExternalOwned | ForEach-Object { $_.remote })
  daemon_tree_external_socket_activity_in_context = @($treeExternalContext | ForEach-Object { $_.remote })
  external_route_lookups_with_tree_pid_in_context = @($treeExternalRoutes | ForEach-Object { $_.address })
  unresolved_external_route_lookups_with_tree_pid_in_context = @($unresolvedTreeRoutes | ForEach-Object { $_.address })
  route_lookup_attributions = $routeAttributions
  route_lookup_context_note = 'route lookups carry a process id as ETW CONTEXT, not a proven requester. Destination and constrained source are diagnostic candidates only because a source IP is host-wide, not a unique socket identity. Without an owner-bearing chain carrying pointer or local port, the lookup stays unresolved and blocks a clean zero.'
  daemon_tree_loopback_connections = @($treeStartConns | Where-Object { $_.class -eq 'loopback' } | ForEach-Object { $_.remote })
  control_external_connections = @($controlExternalStart | ForEach-Object { $_.remote })
  control_external_socket_activity = @(@($controlExternalOwned) + @($controlExternalContext) | ForEach-Object { $_.remote })
  control_external_udp_sends = @($controlUdpExternal | ForEach-Object { $_.remote })
  udp_control_detected = $udpControlDetected
  transport_scope = 'TCP and UDP only. TCP socket-table sampling has no remote-address equivalent for unconnected UDP endpoints; UDP egress is measured from owner-tagged TCPIP 1169 send events. Other protocols are NOT VERIFIED.'
  control_external_route_lookups_in_context = @($controlExternalRoutes | ForEach-Object { $_.address })
  control_detected = $etwControlDetected
  security_audit_requested = $securityRequested
  security_event_ids = @(5156, 5157)
  security_events_read = $securityEventsRead
  security_watched_events = $securityEventsWatched
  security_control_detected = $securityControlDetected
  security_control_external = @($securityControlExternal | ForEach-Object { $_.destination })
  security_tree_external = @($securityTreeExternal | ForEach-Object { $_.destination })
  security_per_pid = @($securityRows)
  security_tree_other = @($securityTreeOther)
  socket_samples = $socketSamples
  socket_watch_passes = $socketWatchPasses
  socket_coverage_gate = $run.socket_coverage_gate
  tree_socket_coverage = $run.tree_socket_coverage
  etw_live_owner_coverage = 'TCPIP 1033 connect-completed events carry live TCP ownership independently. TCPIP 1300 is the start-of-trace table; other live TCP activity is owner-resolved only when pointer and both endpoints match independently owned evidence, otherwise it is context-only. UDP 1169 sends carry their owner and remote endpoint independently.'
  socket_per_pid = @($socketRows | Sort-Object -Property pid)
  socket_daemon_tree_external = @($socketTreeExternal | ForEach-Object { $_.address })
  socket_daemon_tree_loopback = @($socketTreeLoopback | ForEach-Object { $_.address })
  socket_control_external = @($socketControlExternal | ForEach-Object { $_.address })
  socket_control_detected = $socketControlDetected
  # THE MACHINE'S OWN BACKGROUND TRAFFIC IS COUNTED AND SHOWN, NEVER
  # ATTRIBUTED TO THE TREE OR THE CONTROL. It is the evidence that the
  # instrument can see external connections when they exist.
  other_system_process_external_connection_count = $otherExternal.Count
  other_system_process_external_connections = @($otherExternal | ForEach-Object { [ordered]@{ remote = $_.remote; at = $_.at } })
  # THE ANALYSER REFUSES TO REPORT A ZERO WITHOUT BOTH CONTROLS. A zero whose
  # instrument never saw a known external connection is an instrument failure,
  # and it is labelled as one. It also refuses a clean zero while an external
  # route lookup or an unowned external socket activity stands in the tree, or
  # when live socket-sampler coverage of the short-lived children is missing.
  verdict = $verdict
  tree_external_count = ($treeExternalStart.Count + $treeExternalOwned.Count + $socketTreeExternal.Count + $securityTreeExternal.Count)
  socket_tree_external_count = $socketTreeExternal.Count
}
$result | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath $OutFile -Encoding UTF8
Write-Output ('RESULT: ' + ($result | ConvertTo-Json -Compress -Depth 6))
