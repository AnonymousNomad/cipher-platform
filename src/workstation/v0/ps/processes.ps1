# Workstation V0 — process inspector. Emits one compact JSON object.
# Reports only real data. A failed query yields availability UNAVAILABLE + reason.
#   { availability, count, processes[], error? }

$ErrorActionPreference = 'SilentlyContinue'
$procs = Get-Process
if (-not $procs) {
    [ordered]@{ availability = 'UNAVAILABLE'; count = 0; processes = @(); error = 'Get-Process returned nothing' } | ConvertTo-Json -Depth 5 -Compress
    exit 0
}
$list = @()
foreach ($p in ($procs | Sort-Object -Property WorkingSet64 -Descending | Select-Object -First 60)) {
    $path = $null
    try { $path = $p.Path } catch { $path = $null }
    $list += [ordered]@{
        pid      = $p.Id
        name     = $p.ProcessName
        ws_mb    = [math]::Round(($p.WorkingSet64 / 1MB), 1)
        cpu_s    = if ($p.CPU) { [math]::Round($p.CPU, 1) } else { $null }
        path     = $path
    }
}
[ordered]@{ availability = 'AVAILABLE'; count = $procs.Count; top = $list } | ConvertTo-Json -Depth 5 -Compress
