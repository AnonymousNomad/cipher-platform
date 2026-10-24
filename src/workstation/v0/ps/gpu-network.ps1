# Workstation V0 — GPU + network probe (Windows).
# Emits ONE compact JSON object on stdout. Never throws: unknown values are
# reported with a reason so Cipher reports honestly instead of guessing.
#   { gpu: { availability, devices[], source, error? },
#     network: { availability, adapters[], default_route?, error? } }

$ErrorActionPreference = 'SilentlyContinue'

# ---- GPU ----------------------------------------------------------------
$gpu = [ordered]@{ availability = 'UNKNOWN'; devices = @(); source = $null; error = $null }
$nv = & nvidia-smi --query-gpu=name,memory.total,driver_version --format=csv,noheader 2>$null
if ($LASTEXITCODE -eq 0 -and $nv) {
    $devs = @()
    foreach ($line in ($nv -split "`n")) {
        $parts = $line.Trim() -split ',\s*'
        if ($parts.Count -ge 1 -and $parts[0]) {
            $devs += [ordered]@{ name = $parts[0]; vram = $parts[1]; driver = $parts[2]; source = 'nvidia-smi' }
        }
    }
    if ($devs.Count) { $gpu.availability = 'AVAILABLE'; $gpu.devices = $devs; $gpu.source = 'nvidia-smi' }
}
if ($gpu.availability -ne 'AVAILABLE') {
    # Fall back to WMI video controllers (no VRAM totals reliably, but names/driver).
    $vc = Get-CimInstance Win32_VideoController
    if ($vc) {
        $devs = @()
        foreach ($v in $vc) {
            $devs += [ordered]@{ name = $v.Name; vram = $null; driver = $v.DriverVersion; source = 'wmi' }
        }
        if ($devs.Count) {
            $gpu.availability = 'AVAILABLE'
            $gpu.devices = $devs
            $gpu.source = 'wmi'
            $gpu.error = 'nvidia-smi unavailable (NVML init failed); VRAM totals not reported'
        }
    } else {
        $gpu.availability = 'UNAVAILABLE'
        $gpu.error = 'no GPU probe succeeded (nvidia-smi + WMI empty)'
    }
}

# ---- NETWORK ------------------------------------------------------------
$net = [ordered]@{ availability = 'UNKNOWN'; adapters = @(); default_route = $null; error = $null }
$adapters = Get-NetAdapter -ErrorAction SilentlyContinue
if ($adapters) {
    $list = @()
    foreach ($a in $adapters) {
        $list += [ordered]@{
            name    = $a.Name
            status  = [string]$a.Status
            speed   = [string]$a.LinkSpeed
            mac     = [string]$a.MacAddress
        }
    }
    $net.adapters = $list
    $net.availability = 'AVAILABLE'
}
$route = Get-NetRoute -DestinationPrefix '0.0.0.0/0' -ErrorAction SilentlyContinue | Select-Object -First 1
if ($route) { $net.default_route = [string]$route.NextHop }
if (-not $adapters -and -not $route) {
    $net.availability = 'UNAVAILABLE'
    $net.error = 'Get-NetAdapter/Get-NetRoute returned nothing'
}

[ordered]@{ gpu = $gpu; network = $net } | ConvertTo-Json -Depth 6 -Compress
