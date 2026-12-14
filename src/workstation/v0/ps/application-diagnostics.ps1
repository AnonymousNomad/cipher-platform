param(
    [Parameter(Mandatory = $true)]
    [ValidateLength(2, 80)]
    [string]$ApplicationName
)

$ErrorActionPreference = 'SilentlyContinue'
$since = (Get-Date).AddHours(-48)

function Normalize-Name([string]$Value) {
    return [regex]::Replace($Value, '[^\p{L}\p{N}]', '').ToLowerInvariant()
}

$query = $ApplicationName.Trim()
$queryNorm = Normalize-Name $query
$startMenu = @()
$installations = @()
$running = @()
$recentEvents = @()
$installDirs = New-Object 'System.Collections.Generic.List[string]'

try {
    $startMenu = @(Get-StartApps | Where-Object {
        (Normalize-Name ([string]$_.Name)) -eq $queryNorm
    } | ForEach-Object {
        [ordered]@{ name = [string]$_.Name }
    })
} catch { $startMenu = @() }

$uninstallRoots = @(
    'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall',
    'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall',
    'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall'
)
foreach ($root in $uninstallRoots) {
    if (-not (Test-Path -LiteralPath $root)) { continue }
    foreach ($key in @(Get-ChildItem -LiteralPath $root -ErrorAction SilentlyContinue)) {
        $entry = Get-ItemProperty -LiteralPath $key.PSPath -ErrorAction SilentlyContinue
        $displayName = [string]$entry.DisplayName
        $displayNorm = Normalize-Name $displayName
        if (-not $displayName -or -not $displayNorm.StartsWith($queryNorm)) { continue }

        $installations += [ordered]@{
            name = $displayName
            version = [string]$entry.DisplayVersion
            publisher = [string]$entry.Publisher
        }

        $candidateDirs = @()
        if ($entry.InstallLocation) { $candidateDirs += [string]$entry.InstallLocation }
        if ($entry.DisplayIcon) {
            $iconPath = ([string]$entry.DisplayIcon -split ',')[0].Trim().Trim('"')
            if ($iconPath) {
                if (Test-Path -LiteralPath $iconPath -PathType Container) { $candidateDirs += $iconPath }
                elseif (Test-Path -LiteralPath $iconPath -PathType Leaf) { $candidateDirs += [IO.Path]::GetDirectoryName($iconPath) }
            }
        }
        foreach ($dir in $candidateDirs) {
            if ((Test-Path -LiteralPath $dir -PathType Container) -and (-not $installDirs.Contains($dir))) { $installDirs.Add($dir) }
        }
    }
}

try {
    $matchingProcesses = @(Get-Process -ErrorAction SilentlyContinue | Where-Object {
        (Normalize-Name ([string]$_.ProcessName)) -eq $queryNorm
    })
    foreach ($process in $matchingProcesses) {
        try {
            $processPath = [string]$process.Path
            if ($processPath) {
                $processDir = [IO.Path]::GetDirectoryName($processPath)
                if ((Test-Path -LiteralPath $processDir -PathType Container) -and (-not $installDirs.Contains($processDir))) { $installDirs.Add($processDir) }
            }
        } catch { }
        $started = $null
        try { if ($process.StartTime) { $started = $process.StartTime.ToUniversalTime().ToString('o') } } catch { }
        $running += [ordered]@{ name = [string]$process.ProcessName; pid = [int]$process.Id; started = $started }
    }
} catch { $running = @() }

try {
    $records = @(Get-WinEvent -FilterHashtable @{ LogName = 'Application'; StartTime = $since; Id = 1000, 1001, 1026 } -MaxEvents 300 -ErrorAction SilentlyContinue)
    foreach ($record in $records) {
        $xml = [xml]$record.ToXml()
        $fields = @{}
        foreach ($field in @($xml.Event.EventData.Data)) {
            if ($field.Name) { $fields[[string]$field.Name] = [string]$field.InnerText }
        }
        $message = [string]$record.Message
        $eventApp = ''
        if ($fields.ContainsKey('P1')) { $eventApp = [string]$fields['P1'] }
        elseif ($fields.ContainsKey('Faulting application name')) { $eventApp = [string]$fields['Faulting application name'] }
        $eventAppNorm = Normalize-Name $eventApp
        if (-not $eventAppNorm.StartsWith($queryNorm)) { continue }
        $eventName = ''
        $eventVersion = ''
        if ($fields.ContainsKey('EventName')) { $eventName = [string]$fields['EventName'] }
        if ($fields.ContainsKey('P2')) { $eventVersion = [string]$fields['P2'] }
        elseif ($fields.ContainsKey('Faulting application version')) { $eventVersion = [string]$fields['Faulting application version'] }
        $recentEvents += [ordered]@{
            id = [int]$record.Id
            event_name = $eventName
            time = $record.TimeCreated.ToUniversalTime().ToString('o')
            application = $eventApp
            version = $eventVersion
        }
        if ($recentEvents.Count -ge 5) { break }
    }
} catch { $recentEvents = @() }

$appLog = [ordered]@{ status = 'NOT_FOUND'; signatures = @(); observed_at = $null }
$patterns = @(
    [ordered]@{ code = 'ICU_DATA_FORMAT_INVALID'; regex = 'U_INVALID_FORMAT_ERROR|Failed to initialize ICU with data file' },
    [ordered]@{ code = 'MISSING_MODULE'; regex = 'ERR_MODULE_NOT_FOUND|MODULE_NOT_FOUND' },
    [ordered]@{ code = 'MISSING_FILE'; regex = '\bENOENT\b|The system cannot find the file specified' },
    [ordered]@{ code = 'ACCESS_DENIED'; regex = '\bEACCES\b|Access is denied' }
)
foreach ($dir in $installDirs) {
    $logPath = Join-Path $dir 'debug.log'
    if (-not (Test-Path -LiteralPath $logPath -PathType Leaf)) { continue }
    $log = Get-Item -LiteralPath $logPath
    if ($log.Length -gt 2097152) { $appLog.status = 'UNREADABLE'; continue }
    try {
        $lines = @(Get-Content -LiteralPath $logPath -Tail 250 -ErrorAction Stop)
        $signatures = @()
        foreach ($pattern in $patterns) {
            $count = @($lines | Where-Object { $_ -match $pattern.regex }).Count
            if ($count -gt 0) { $signatures += [ordered]@{ code = $pattern.code; count = $count } }
        }
        $appLog = [ordered]@{ status = 'READABLE'; signatures = $signatures; observed_at = $log.LastWriteTimeUtc.ToString('o') }
        break
    } catch { $appLog.status = 'UNREADABLE' }
}

[ordered]@{
    availability = 'AVAILABLE'
    application = $query
    observed_at = [DateTime]::UtcNow.ToString('o')
    start_menu = @($startMenu)
    installations = @($installations)
    running_processes = @($running)
    recent_events = @($recentEvents)
    app_log = $appLog
} | ConvertTo-Json -Depth 6 -Compress
