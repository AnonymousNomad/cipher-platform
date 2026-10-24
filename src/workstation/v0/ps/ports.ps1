# Workstation V0 — listening TCP ports. Emits one compact JSON object.
#   { availability, ports[], error? }

$ErrorActionPreference = 'SilentlyContinue'
$conns = Get-NetTCPConnection -State Listen
if (-not $conns) {
    [ordered]@{ availability = 'UNAVAILABLE'; ports = @(); error = 'Get-NetTCPConnection returned nothing' } | ConvertTo-Json -Depth 5 -Compress
    exit 0
}
$list = @()
foreach ($c in ($conns | Sort-Object LocalPort | Select-Object -First 80)) {
    $list += [ordered]@{
        port    = $c.LocalPort
        address = [string]$c.LocalAddress
        pid     = $c.OwningProcess
    }
}
[ordered]@{ availability = 'AVAILABLE'; count = $conns.Count; ports = $list } | ConvertTo-Json -Depth 5 -Compress
