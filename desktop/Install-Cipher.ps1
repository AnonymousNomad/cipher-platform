<#
.SYNOPSIS
  Portable per-user installer for the Cipher desktop application.

.DESCRIPTION
  Installs the native WinForms + WebView2 host, a portable Node runtime and the
  Cipher backend source into a self-contained per-user application directory.
  It never requires a development checkout at E:\pc-manager and never hardcodes
  the operator's data directory.

  Cipher's identity and memory live in CipherHome. A normal uninstall preserves
  them; -DeleteUserData is a separate, explicit operation.

  No elevation is required: application files live under LOCALAPPDATA, settings
  under LOCALAPPDATA\Cipher, and registration under HKCU.

.PARAMETER InstallDir
  Per-user install directory. The leaf must begin with "Cipher".

.PARAMETER BackendDir
  Optional external backend source (contains src\main.mjs). When omitted, the
  bundled backend is installed under InstallDir\backend.

.PARAMETER CipherHome
  Identity/memory directory. When omitted, an existing setting is preserved or
  LOCALAPPDATA\CipherHome is used. Preserved on uninstall unless -DeleteUserData.

.PARAMETER Port
  Loopback backend port. Defaults to an existing setting or 8741.

.PARAMETER DiscoveryRoots
  Explicit project-discovery roots. When omitted, Cipher detects safe developer
  roots at commissioning time.

.PARAMETER Edition
  Explicit private edition identity, operator or barry. When omitted, an
  existing setting, BUILD.json edition, or CipherHome edition marker is
  preserved; otherwise operator. Edition is never inferred from a name.

.PARAMETER EnginePath, ModelPath, TemplatePath
  Optional Covert Engine runtime/model/template paths. When omitted, the
  installer detects known locations but does not invent availability. The
  certified binding is Qwen3.5-4B Q4_K_M through the Covert Engine; that model
  carries its chat template inside its own GGUF, so TemplatePath stays empty
  for it. The old -LlamaServer and -LlamaPort names are accepted as aliases
  for migration only.

.PARAMETER UseBundledBackend
  Force the bundled backend even when an older settings file points elsewhere.

.PARAMETER Uninstall
  Remove the application, shortcut and HKCU registration.

.PARAMETER Repair
  Re-create shortcut/settings/registration and, when run from a package,
  re-copy application and backend payloads.

.PARAMETER DeleteUserData
  With -Uninstall: delete CipherHome and local Cipher settings. Explicit and
  separate from removing the application.

.PARAMETER Force
  Non-interactive confirmation for -DeleteUserData. Path checks still apply.
#>
[CmdletBinding()]
param(
    [string]$InstallDir = (Join-Path $env:LOCALAPPDATA 'Programs\Cipher'),
    [string]$BackendDir = '',
    [string]$CipherHome = '',
    [int]$Port = 0,
    [Alias('LlamaPort')]
    [int]$EnginePort = 0,
    [ValidateSet('llama', 'covert')]
    [string]$Provider = '',
    [ValidateSet('operator', 'barry')]
    [string]$Edition = '',
    [string[]]$DiscoveryRoots = @(),
    [Alias('LlamaServer')]
    [string]$EnginePath = '',
    [string]$ModelPath = '',
    [string]$ModelSha256 = '',
    [string]$TemplatePath = '',
    [string]$TemplateSha256 = '',
    [switch]$UseBundledBackend,
    [switch]$Uninstall,
    [switch]$Repair,
    [switch]$DeleteUserData,
    [switch]$Autostart,
    [switch]$NoShortcut,
    [switch]$NoLaunch,
    [switch]$Force
)

$ErrorActionPreference = 'Stop'
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$SettingsDir = Join-Path $env:LOCALAPPDATA 'Cipher'
$SettingsPath = Join-Path $SettingsDir 'settings.json'
$StartMenu = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs'
$Shortcut = Join-Path $StartMenu 'Cipher.lnk'
$RunKey = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
$UninstallKey = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\Cipher'
$BuildPath = Join-Path $ScriptDir 'BUILD.json'
$Build = if (Test-Path -LiteralPath $BuildPath) { Get-Content -Raw -LiteralPath $BuildPath | ConvertFrom-Json } else { $null }
$Version = if ($Build -and $Build.version) { [string]$Build.version } else { '1.0.0' }
$DefaultHome = Join-Path $env:LOCALAPPDATA 'CipherHome'
$PayloadDir = Join-Path $ScriptDir 'CipherDesktop'
$PackageBackend = Join-Path $ScriptDir 'backend'
$ExpectedServerSha = '83c6bfbbb9e73ffd14f57a1a469e71f076925ff2f056a09c921a82e19a7962ad'
$ExpectedModelSha = '13c16f426047e2de38cd075bdade4a7bcbc8c774384876f677740cda65f8a983'
$ExpectedModelBytes = 3013027808
$ExpectedModelFile = 'Qwen_Qwen3.5-4B-Q4_K_M.gguf'
# The Qwen3.5 chat template is EMBEDDED in the model GGUF
# (tokenizer.chat_template), so there is no separate template artefact to pin
# and none may be handed to the engine: a separate file can drift from the
# model's own template, and that template carries the thinking contract. The
# engine therefore receives NO --template at all for this model.
$ExpectedTemplateSha = ''

function Get-Prop {
    param($Object, [string]$Name)
    if ($null -eq $Object) { return $null }
    $p = $Object.PSObject.Properties[$Name]
    if ($p) { return $p.Value }
    return $null
}

function Assert-SafeInstallDir {
    param([string]$Path)
    $full = [IO.Path]::GetFullPath($Path).TrimEnd('\')
    $leaf = Split-Path -Leaf $full
    if ($leaf -notlike 'Cipher*') {
        throw "Refusing to operate on '$full': the directory name must begin with 'Cipher'."
    }
    if ($full -match '^[A-Za-z]:\\?$' -or $full -match '^[A-Za-z]:\\Windows' -or $full -match '^[A-Za-z]:\\Program Files') {
        throw "Refusing to operate on protected directory '$full'."
    }
    return $full
}

function Stop-CipherHost {
    Get-Process -Name Cipher -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
    Start-Sleep -Milliseconds 400
}

function Get-Sha256 {
    param([string]$Path)
    # The hash is computed with .NET DIRECTLY, not with Get-FileHash.
    #
    # MEASURED on this workstation: a Windows PowerShell 5.1 child launched
    # from a PowerShell 7 session inherits a PSModulePath in which the pwsh 7
    # copy of Microsoft.PowerShell.Utility (7.0.0.0) sits AHEAD of the Windows
    # PowerShell copy (3.1.0.0). PS 5.1 autoloads the first match, the pwsh 7
    # module cannot load in PS 5.1, and the autoload FAILS - so Get-FileHash
    # is reported as "not recognized as the name of a cmdlet" and the cmdlet
    # never becomes available. The installer then cannot verify ANY artefact,
    # binds no engine at all, and (before this change) reported the certified
    # build as "not matching" - a false accusation against the certified
    # runtime.
    #
    # System.Security.Cryptography.SHA256 and System.IO.File live in the
    # framework itself. They are never subject to module autoloading, so this
    # works in every host, every PowerShell version, with any PSModulePath.
    #
    # A transient read failure on the degraded E: volume must NOT be reported
    # as "the hash does not match": a failed read and a different file are
    # different facts. Retry, then say plainly that the file could not be read.
    for ($attempt = 1; $attempt -le 3; $attempt++) {
        try {
            $sha = [System.Security.Cryptography.SHA256]::Create()
            try {
                $stream = [System.IO.File]::OpenRead($Path)
                try { $bytes = $sha.ComputeHash($stream) }
                finally { $stream.Dispose() }
            }
            finally { $sha.Dispose() }
            return ([System.BitConverter]::ToString($bytes)).Replace('-', '').ToLowerInvariant()
        }
        catch {
            if ($attempt -eq 3) {
                Write-Warning "[Cipher] Could not hash $Path after 3 attempts: $($_.Exception.Message)"
                return $null
            }
            Start-Sleep -Milliseconds 750
        }
    }
    return $null
}

# Pick the first candidate that EXISTS and IS the certified artefact.
#
# A candidate is ELIGIBLE for AUTOMATIC binding only when it IS the certified
# artefact. An existing setting that names something else - the frozen LFM3
# recovery runtime, a standalone llama-server, the LFM3 model - is a
# hand-selectable choice, never an automatic default.
function Select-Certified {
    param([string[]]$Candidates, [scriptblock]$IsCertified)
    foreach ($c in $Candidates) {
        if ([string]::IsNullOrWhiteSpace($c)) { continue }
        if (-not (Test-Path -LiteralPath $c)) { continue }
        $full = [IO.Path]::GetFullPath($c)
        try {
            if (& $IsCertified $full) { return $full }
        } catch { continue }
    }
    return ''
}

function First-Existing {
    param([string[]]$Candidates)
    foreach ($c in $Candidates) {
        if ([string]::IsNullOrWhiteSpace($c)) { continue }
        if (Test-Path -LiteralPath $c) { return [IO.Path]::GetFullPath($c) }
    }
    return ''
}

function Stop-InstalledBackendIfOwned {
    param([string]$InstallPath, [string]$HomePath, [int]$BackendPort)
    $node = Join-Path $InstallPath 'runtime\node.exe'
    $main = Join-Path $InstallPath 'backend\src\main.mjs'
    if (-not (Test-Path -LiteralPath $node) -or -not (Test-Path -LiteralPath $main)) { return }

    # A listener on the same home/port may be an EXTERNAL daemon (for example
    # the operator's E:\pc-manager service). Only stop it when the owning
    # process is actually this installation's portable Node runtime.
    $listener = Get-NetTCPConnection -State Listen -LocalPort $BackendPort -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $listener) { return }
    $process = Get-Process -Id $listener.OwningProcess -ErrorAction SilentlyContinue
    $processPath = $null
    try { $processPath = $process.Path } catch { }
    if (-not $processPath) { return }
    $ownedPrefix = $InstallPath.TrimEnd('\') + '\runtime\'
    if (-not $processPath.StartsWith($ownedPrefix, [StringComparison]::OrdinalIgnoreCase)) {
        Write-Host "[Cipher] Backend on port $BackendPort is external ($processPath); not stopping it."
        return
    }

    try {
        $status = Invoke-RestMethod -Uri "http://127.0.0.1:$BackendPort/api/status" -TimeoutSec 2
        $actual = [IO.Path]::GetFullPath([string]$status.home).TrimEnd('\')
        $expected = [IO.Path]::GetFullPath($HomePath).TrimEnd('\')
        if ($actual -ne $expected) { return }
    } catch { return }

    $oldHome = $env:CIPHER_HOME
    $oldPort = $env:CIPHER_PORT
    try {
        $env:CIPHER_HOME = $HomePath
        $env:CIPHER_PORT = [string]$BackendPort
        & $node $main --stop 2>&1 | Out-Null
    } catch {
        Write-Warning "[Cipher] Could not stop the installed backend cleanly: $($_.Exception.Message)"
    } finally {
        $env:CIPHER_HOME = $oldHome
        $env:CIPHER_PORT = $oldPort
    }

    # The daemon records its shutdown, but Windows can keep the portable Node
    # image mapped briefly. Wait for the listener to disappear, then stop any
    # remaining owned process before the installer replaces backend files.
    for ($i = 0; $i -lt 20; $i++) {
        $still = Get-NetTCPConnection -State Listen -LocalPort $BackendPort -ErrorAction SilentlyContinue | Select-Object -First 1
        if (-not $still) { break }
        Start-Sleep -Milliseconds 250
    }
    $still = Get-NetTCPConnection -State Listen -LocalPort $BackendPort -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($still) {
        $p = Get-Process -Id $still.OwningProcess -ErrorAction SilentlyContinue
        $pp = $null
        try { $pp = $p.Path } catch { }
        if ($pp -and $pp.StartsWith($ownedPrefix, [StringComparison]::OrdinalIgnoreCase)) {
            & taskkill.exe /PID $still.OwningProcess /T /F 2>&1 | Out-Null
            Start-Sleep -Milliseconds 500
        }
    }
    # Catch a process that no longer owns the listener but still holds the
    # install's Node runtime or backend files.
    Get-CimInstance Win32_Process -ErrorAction SilentlyContinue | Where-Object {
        $_.ExecutablePath -and $_.ExecutablePath.StartsWith($ownedPrefix, [StringComparison]::OrdinalIgnoreCase) -and
        $_.CommandLine -match 'main\.mjs'
    } | ForEach-Object {
        & taskkill.exe /PID $_.ProcessId /T /F 2>&1 | Out-Null
    }
    Start-Sleep -Milliseconds 500
}

$InstallDir = Assert-SafeInstallDir $InstallDir
$Exe = Join-Path $InstallDir 'Cipher.exe'

$existing = $null
if (Test-Path -LiteralPath $SettingsPath) {
    try { $existing = Get-Content -Raw -LiteralPath $SettingsPath | ConvertFrom-Json } catch { $existing = $null }
}

$existingHome = Get-Prop $existing 'CipherHome'
$existingBackend = Get-Prop $existing 'BackendDir'
$existingProvider = Get-Prop $existing 'Provider'
$existingEdition = Get-Prop $existing 'Edition'
$existingPort = 8741
try {
    $existingUri = [Uri](Get-Prop $existing 'BackendUrl')
    if ($existingUri.Port -gt 0) { $existingPort = $existingUri.Port }
} catch { }

$explicitHome = $PSBoundParameters.ContainsKey('CipherHome') -and -not [string]::IsNullOrWhiteSpace($CipherHome)
$explicitBackend = $PSBoundParameters.ContainsKey('BackendDir') -and -not [string]::IsNullOrWhiteSpace($BackendDir)
$explicitPort = $PSBoundParameters.ContainsKey('Port') -and $Port -gt 0
$explicitProvider = $PSBoundParameters.ContainsKey('Provider') -and -not [string]::IsNullOrWhiteSpace($Provider)
$explicitEdition = $PSBoundParameters.ContainsKey('Edition') -and -not [string]::IsNullOrWhiteSpace($Edition)

$effectiveHome = if ($explicitHome) { $CipherHome }
    elseif ($existingHome) { [string]$existingHome }
    else { $DefaultHome }
$markerEdition = $null
try {
    $marker = Get-Content -Raw -LiteralPath (Join-Path $effectiveHome 'state\edition.json') | ConvertFrom-Json
    if ($marker -and $marker.edition -in @('operator', 'barry')) { $markerEdition = [string]$marker.edition }
} catch { }
$buildEdition = Get-Prop $Build 'edition'
if (-not $buildEdition) { $buildEdition = Get-Prop (Get-Prop $Build 'desktop') 'edition' }
$effectiveEdition = if ($explicitEdition) { $Edition }
    elseif ($existingEdition -in @('operator', 'barry')) { [string]$existingEdition }
    elseif ($buildEdition -in @('operator', 'barry')) { [string]$buildEdition }
    elseif ($markerEdition) { $markerEdition }
    else { 'operator' }
$effectivePort = if ($explicitPort) { $Port }
    elseif ($existing -and $existingPort -gt 0) { $existingPort }
    else { 8741 }
$effectiveProvider = if ($explicitProvider) { $Provider }
    elseif ($existingProvider) { [string]$existingProvider }
    else { 'covert' }
if ($effectiveProvider -ne 'covert') {
    Write-Warning "[Cipher] Provider '$effectiveProvider' is retired; installing the authorized Covert Engine runtime."
    $effectiveProvider = 'covert'
}
$existingEnginePort = Get-Prop $existing 'EnginePort'
if (-not $existingEnginePort) { $existingEnginePort = Get-Prop $existing 'LlamaPort' }
$effectiveEnginePort = if ($PSBoundParameters.ContainsKey('EnginePort') -and $EnginePort -gt 0) { $EnginePort }
    elseif ($existingEnginePort -and [int]$existingEnginePort -gt 0) { [int]$existingEnginePort }
    else { 8788 }

if ($Uninstall) {
    Write-Host "[Cipher] Uninstalling desktop application from $InstallDir"
    Stop-CipherHost
    if ($existingBackend) {
        $existingBackendFull = [IO.Path]::GetFullPath([string]$existingBackend).TrimEnd('\')
        if ($existingBackendFull.StartsWith($InstallDir.TrimEnd('\') + '\')) {
            Stop-InstalledBackendIfOwned -InstallPath $InstallDir -HomePath $effectiveHome -BackendPort $effectivePort
        }
    }

    # Another Cipher install may own the shared Start menu shortcut / HKCU
    # registration. Remove them only when they point at THIS installation.
    if (Test-Path -LiteralPath $Shortcut) {
        $shortcutTarget = ''
        try {
            $shell = New-Object -ComObject WScript.Shell
            $shortcutTarget = [string]$shell.CreateShortcut($Shortcut).TargetPath
        } catch { }
        if ($shortcutTarget -and [IO.Path]::GetFullPath($shortcutTarget) -eq [IO.Path]::GetFullPath($Exe)) {
            Remove-Item -LiteralPath $Shortcut -Force
        } else {
            Write-Host "[Cipher] Leaving shortcut for another install: $shortcutTarget"
        }
    }
    $runValue = $null
    try { $runValue = (Get-ItemProperty -Path $RunKey -Name 'Cipher' -ErrorAction SilentlyContinue).Cipher } catch { }
    if ($runValue -and [IO.Path]::GetFullPath([string]$runValue) -eq [IO.Path]::GetFullPath($Exe)) {
        Remove-ItemProperty -Path $RunKey -Name 'Cipher' -ErrorAction SilentlyContinue
    }
    $uninstallOwner = $null
    try { $uninstallOwner = (Get-ItemProperty -Path $UninstallKey -ErrorAction SilentlyContinue).InstallLocation } catch { }
    if ($uninstallOwner -and [IO.Path]::GetFullPath([string]$uninstallOwner) -eq [IO.Path]::GetFullPath($InstallDir)) {
        Remove-Item -Path $UninstallKey -Recurse -Force
    } elseif ($uninstallOwner) {
        Write-Host "[Cipher] Leaving HKCU uninstall entry owned by $uninstallOwner"
    }

    $delete = [bool]$DeleteUserData
    if ($delete -and -not $Force) {
        $answer = Read-Host "Delete Cipher identity and memory at '$effectiveHome'? Type DELETE to confirm"
        if ($answer -ne 'DELETE') {
            $delete = $false
            Write-Host '[Cipher] User data preserved (confirmation not given).'
        }
    }

    if ($delete) {
        $homeFull = [IO.Path]::GetFullPath($effectiveHome).TrimEnd('\')
        $homeLeaf = Split-Path -Leaf $homeFull
        if ($homeFull -notmatch '^[A-Za-z]:\\' -or $homeLeaf -notlike 'CipherHome*') {
            throw "Refusing to delete '$homeFull': it is not a drive-rooted CipherHome directory."
        }
        if ($InstallDir.TrimEnd('\') -eq $homeFull -or $InstallDir.StartsWith($homeFull + '\')) {
            throw "Refusing to delete '$homeFull': it contains the install directory."
        }
        if (Test-Path -LiteralPath $homeFull) {
            Remove-Item -LiteralPath $homeFull -Recurse -Force
            Write-Host "[Cipher] Deleted user data at $homeFull"
        } else {
            Write-Host "[Cipher] User data already absent at $homeFull"
        }
        # Shared settings belong to whichever home they point at. Do not erase
        # the operator's settings when deleting a disposable test home.
        $settingsHome = Get-Prop $existing 'CipherHome'
        $settingsMatches = $settingsHome -and ([IO.Path]::GetFullPath([string]$settingsHome).TrimEnd('\') -eq $homeFull)
        if ($settingsMatches -or -not $settingsHome) {
            try {
                if (Test-Path -LiteralPath $SettingsDir) { Remove-Item -LiteralPath $SettingsDir -Recurse -Force }
            } catch {
                Write-Warning "[Cipher] Could not remove settings/cache at $SettingsDir : $($_.Exception.Message)"
            }
        } else {
            Write-Host "[Cipher] Preserved shared settings for another home: $settingsHome"
        }
    } else {
        Write-Host "[Cipher] Preserved CipherHome at $effectiveHome (identity, memory, evidence)."
        Write-Host "[Cipher] Preserved settings at $SettingsDir"
    }

    if (Test-Path -LiteralPath $InstallDir) {
        try {
            Remove-Item -LiteralPath $InstallDir -Recurse -Force -ErrorAction Stop
            Write-Host "[Cipher] Removed $InstallDir"
        } catch {
            $trash = "$InstallDir.removing-$(Get-Date -Format yyyyMMddHHmmss)"
            try {
                Move-Item -LiteralPath $InstallDir -Destination $trash -Force
                Start-Process -FilePath powershell.exe -WindowStyle Hidden -ArgumentList @(
                    '-NoProfile', '-NonInteractive', '-Command',
                    "Start-Sleep -Seconds 2; Remove-Item -LiteralPath '$trash' -Recurse -Force -ErrorAction SilentlyContinue"
                ) | Out-Null
                Write-Host "[Cipher] Scheduled removal of $trash"
            } catch {
                Start-Process -FilePath powershell.exe -WindowStyle Hidden -ArgumentList @(
                    '-NoProfile', '-NonInteractive', '-Command',
                    "Start-Sleep -Seconds 2; Remove-Item -LiteralPath '$InstallDir' -Recurse -Force -ErrorAction SilentlyContinue"
                ) | Out-Null
                Write-Host "[Cipher] Scheduled removal of $InstallDir after this process exits."
            }
        }
    }

    Write-Host '[Cipher] Uninstall complete. Background services and CipherHome are separate; data was handled as stated above.'
    return
}

# ---------------------------------------------------------------- install/repair
$isPackage = Test-Path -LiteralPath (Join-Path $PayloadDir 'Cipher.exe')
$isInstalled = Test-Path -LiteralPath $Exe
$hasPackageBackend = Test-Path -LiteralPath (Join-Path $PackageBackend 'src\main.mjs')
if (-not $isPackage -and -not $isInstalled) {
    throw "No Cipher host payload found. Run this script from the installer package (expected $PayloadDir\Cipher.exe)."
}

$verb = if ($Repair) { 'Repairing' } elseif ($isInstalled) { 'Upgrading' } else { 'Installing' }
Write-Host "[Cipher] $verb Cipher $Version in $InstallDir (per-user, no elevation)."
Stop-CipherHost

# An install-owned backend runs on the portable Node runtime. Stop it BEFORE
# copying runtime/host files; otherwise the node.exe lock breaks the upgrade.
if ($existingBackend) {
    $existingBackendFull = [IO.Path]::GetFullPath([string]$existingBackend).TrimEnd('\')
    if ($existingBackendFull.StartsWith($InstallDir.TrimEnd('\') + '\')) {
        Stop-InstalledBackendIfOwned -InstallPath $InstallDir -HomePath $effectiveHome -BackendPort $effectivePort
    }
}

if (-not (Test-Path -LiteralPath $InstallDir)) {
    New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null
}

if ($isPackage) {
    Copy-Item -Path (Join-Path $PayloadDir '*') -Destination $InstallDir -Recurse -Force
    Copy-Item -LiteralPath (Join-Path $ScriptDir 'Install-Cipher.ps1') -Destination (Join-Path $InstallDir 'Install-Cipher.ps1') -Force
    foreach ($name in @('cipher.ico', 'BUILD.json', 'README.md')) {
        $source = Join-Path $ScriptDir $name
        if (Test-Path -LiteralPath $source) {
            Copy-Item -LiteralPath $source -Destination (Join-Path $InstallDir $name) -Force
        }
    }
    $runtimeSource = Join-Path $ScriptDir 'runtime'
    if (Test-Path -LiteralPath $runtimeSource) {
        New-Item -ItemType Directory -Force -Path (Join-Path $InstallDir 'runtime') | Out-Null
        Copy-Item -Path (Join-Path $runtimeSource '*') -Destination (Join-Path $InstallDir 'runtime') -Recurse -Force
    }
} else {
    Write-Host '[Cipher] Installed payload is the repair source; registration/settings will be repaired.'
}

$effectiveBackend = if ($explicitBackend) { [IO.Path]::GetFullPath($BackendDir) }
    elseif ($existingBackend) { [IO.Path]::GetFullPath([string]$existingBackend) }
    else { '' }

$copyBundled = $hasPackageBackend -and (
    $UseBundledBackend -or
    [string]::IsNullOrWhiteSpace($effectiveBackend) -or
    $effectiveBackend.TrimEnd('\').StartsWith($InstallDir.TrimEnd('\') + '\')
)
if ($copyBundled) {
    $backendTarget = Join-Path $InstallDir 'backend'
    $stagedBackend = Join-Path $InstallDir ('backend.staged-' + [Guid]::NewGuid().ToString('N').Substring(0, 8))
    # Stage a complete backend before touching the live one. A failed copy must
    # never leave the installation without a backend (upgrade failure recovery).
    Copy-Item -LiteralPath $PackageBackend -Destination $stagedBackend -Recurse -Force
    if (-not (Test-Path -LiteralPath (Join-Path $stagedBackend 'src\main.mjs'))) {
        throw "Staged backend is incomplete: $stagedBackend"
    }
    if (Test-Path -LiteralPath (Join-Path $backendTarget 'src\main.mjs')) {
        Stop-InstalledBackendIfOwned -InstallPath $InstallDir -HomePath $effectiveHome -BackendPort $effectivePort
    }
    $removed = $true
    if (Test-Path -LiteralPath $backendTarget) {
        $removed = $false
        for ($attempt = 0; $attempt -lt 6; $attempt++) {
            try { Remove-Item -LiteralPath $backendTarget -Recurse -Force; $removed = $true; break }
            catch {
                if ($attempt -eq 5) { break }
                Start-Sleep -Milliseconds 500
            }
        }
    }
    if ($removed) {
        Move-Item -LiteralPath $stagedBackend -Destination $backendTarget
        $effectiveBackend = $backendTarget
    } else {
        # Windows can retain a handle on the old directory (antivirus, a
        # crashed child, or an external cwd). The staged copy is complete and
        # safe to use; point this installation at it rather than leaving a
        # half-deleted backend.
        Write-Warning "[Cipher] Old backend directory is still locked; using staged backend at $stagedBackend."
        $effectiveBackend = $stagedBackend
    }
}
if ([string]::IsNullOrWhiteSpace($effectiveBackend) -or -not (Test-Path -LiteralPath (Join-Path $effectiveBackend 'src\main.mjs'))) {
    throw "No Cipher backend source found. Pass -BackendDir <path containing src\main.mjs>."
}

$startBackend = if ($existing -and $null -ne (Get-Prop $existing 'StartBackend')) { [bool](Get-Prop $existing 'StartBackend') } else { $true }
$closeToTray = if ($existing -and $null -ne (Get-Prop $existing 'CloseToTray')) { [bool](Get-Prop $existing 'CloseToTray') } else { $true }
$minimizeToTray = if ($existing -and $null -ne (Get-Prop $existing 'MinimizeToTray')) { [bool](Get-Prop $existing 'MinimizeToTray') } else { $true }
$effectiveRoots = if ($PSBoundParameters.ContainsKey('DiscoveryRoots') -and $DiscoveryRoots.Count -gt 0) {
    @($DiscoveryRoots)
} elseif ($existing) {
    @((Get-Prop $existing 'DiscoveryRoots') | Where-Object { $_ })
} else {
    @()
}

$nodePath = Join-Path $InstallDir 'runtime\node.exe'
if (-not (Test-Path -LiteralPath $nodePath)) {
    $nodeFallback = 'E:\nodejs\node-v26.4.0-win-x64\node.exe'
    if (Test-Path -LiteralPath $nodeFallback) {
        $nodePath = $nodeFallback
    } else {
        $command = Get-Command node.exe -ErrorAction SilentlyContinue
        $nodePath = if ($command) { $command.Source } else { 'node.exe' }
    }
}

# ---- certified runtime/model detection (never invent availability) --------
#
# MEASURED (the operator's own upgrade on this workstation): the previous
# rule was "the first candidate that EXISTS", so the existing settings file
# won. The operator's settings still named the barry-era install, and the
# installer bound
#
#   EnginePath  = L:\llama-cpp-lfm3\b11946\llama-server.exe
#   ModelPath   = E:\models\lfm3-1.7b\LFM3-1.7B-Q4_K_M.gguf
#   TemplatePath= E:\models\lfm3-1.7b\chat_template.jinja
#
# The install SUCCEEDED and reported a completely different brain: a
# standalone llama-server running the frozen LFM3 model. This build exists
# because the Covert Engine serves Qwen3.5-4B, so an automatic default that
# points at a llama-server is a silent model swap - the exact defect the
# operator's directive forbids.
#
# The rule is now: a candidate is ELIGIBLE for AUTOMATIC binding only when it
# IS the certified artefact. The frozen LFM3 runtime and the LFM3 model stay
# HAND-SELECTABLE - pass -EnginePath / -ModelPath explicitly and they are
# still bound - but they are never an automatic default.
$serverCandidates = @()
if ($EnginePath) { $serverCandidates += $EnginePath }
$existingServer = Get-Prop $existing 'EnginePath'
if (-not $existingServer) { $existingServer = Get-Prop $existing 'LlamaServerPath' }
if ($existingServer) { $serverCandidates += [string]$existingServer }
$serverCandidates += @(
    (Join-Path $InstallDir 'runtime/covert-engine-lfm3.exe'),
    (Join-Path $env:LOCALAPPDATA 'Cipher/runtime/covert-engine-lfm3.exe'),
    # The CERTIFIED Qwen runtime. It is listed BEFORE the superseded LFM3
    # runtime so a clean install binds the brain the resident would accept.
    'E:/covert-engine-qwen35-runtime/covert-engine-lfm3.exe',
    # The frozen LFM3 runtime stays hand-selectable as the RECOVERY artefact.
    'E:/covert-engine-lfm3-runtime/covert-engine-lfm3.exe'
)
$serverOnPath = Get-Command covert-engine-lfm3.exe -ErrorAction SilentlyContinue
if ($serverOnPath) { $serverCandidates += $serverOnPath.Source }
$effectiveServer = Select-Certified $serverCandidates { param($p) (Get-Sha256 $p) -eq $ExpectedServerSha }
if (-not $effectiveServer) {
    # Nothing certified was found. Fall back ONLY to a path the operator named
    # explicitly. An automatic fallback to a llama-server would be a silent
    # model swap, so it is refused.
    if ($EnginePath) {
        $effectiveServer = $EnginePath
        Write-Warning "[Cipher] The explicitly chosen engine $effectiveServer is not the certified build; the provider gate will refuse it."
    } else {
        Write-Warning '[Cipher] No certified Covert Engine runtime was found. The frozen LFM3 recovery runtime is NOT selected automatically - pass -EnginePath to choose it explicitly.'
    }
}

$modelCandidates = @()
if ($ModelPath) { $modelCandidates += $ModelPath }
$existingModel = Get-Prop $existing 'ModelPath'
if ($existingModel) { $modelCandidates += [string]$existingModel }
$modelCandidates += @(
    (Join-Path $env:LOCALAPPDATA "Cipher\models\$ExpectedModelFile"),
    (Join-Path $InstallDir "models\$ExpectedModelFile"),
    'E:\models\qwen3.5-4b\Qwen_Qwen3.5-4B-Q4_K_M.gguf'
)
# The certified model is identified by its name and its exact byte length.
# The provider gate re-hashes the loaded model at startup, so the installer
# does not re-read 3 GB here.
$effectiveModel = Select-Certified $modelCandidates { param($p)
    if ((Split-Path -Leaf $p) -ine $ExpectedModelFile) { return $false }
    return ((Get-Item -LiteralPath $p).Length -eq $ExpectedModelBytes)
}
if (-not $effectiveModel) {
    if ($ModelPath) {
        $effectiveModel = $ModelPath
        Write-Warning "[Cipher] The explicitly chosen model $effectiveModel is not the certified Qwen3.5-4B artefact; the provider gate will refuse it."
    } else {
        Write-Warning '[Cipher] No certified Qwen3.5-4B model was found. The frozen LFM3 recovery model is NOT selected automatically - pass -ModelPath to choose it explicitly.'
    }
}

# The chat template is OPTIONAL and MODEL-DEPENDENT.
#
# Qwen3.5-4B carries its chat template inside the GGUF (tokenizer.chat_template),
# so there is no template artefact to pin and the engine must be given NO
# --template at all: a separate file can drift from the model's own template,
# and that template carries the thinking contract. Any other model (the frozen
# LFM3 recovery artefact) declares its own separate template, so that one is
# still discovered and validated.
$templateCandidates = @()
if ($TemplatePath) { $templateCandidates += $TemplatePath }
$existingTemplate = Get-Prop $existing 'TemplatePath'
if ($existingTemplate) { $templateCandidates += [string]$existingTemplate }
if ($effectiveModel) { $templateCandidates += (Join-Path (Split-Path -Parent $effectiveModel) 'chat_template.jinja') }
$templateCandidates += (Join-Path $InstallDir 'models\chat_template.jinja')
$effectiveTemplate = ''
if ($TemplatePath) {
    # An explicit operator choice wins.
    $effectiveTemplate = $TemplatePath
} elseif ($effectiveModel -and (Split-Path -Leaf $effectiveModel) -ine $ExpectedModelFile) {
    # A model that declares its OWN separate template still needs one. A stale
    # template left in an older settings file must never leak into a Qwen
    # install, so the embedded path is the only default for that model.
    $effectiveTemplate = First-Existing $templateCandidates
}

$serverSha = if ($effectiveServer) { Get-Sha256 $effectiveServer } else { $null }
# The model is ~1.1 GB and may live on degraded storage. The certified provider
# gate hashes the loaded model at startup, so the installer validates the
# certified size/name here instead of re-reading the whole artifact on install.
$modelSha = $null
$modelVerification = 'NOT_FOUND'
if ($effectiveModel) {
    $modelFile = Get-Item -LiteralPath $effectiveModel
    if ($modelFile.Length -eq $ExpectedModelBytes -and (Split-Path -Leaf $effectiveModel) -ieq $ExpectedModelFile) {
        $modelSha = $ExpectedModelSha
        $modelVerification = 'certified size/name; SHA-256 verified by provider gate at startup'
    } else {
        Write-Warning '[Cipher] Model size/name does not match the certified Qwen3.5-4B artifact; hashing it now (may be slow).'
        $modelSha = Get-Sha256 $effectiveModel
        $modelVerification = 'hashed by installer'
    }
}
$templateSha = if ($effectiveTemplate) { Get-Sha256 $effectiveTemplate } else { $null }
$configuredServerSha = if ($serverSha -eq $ExpectedServerSha) { $ExpectedServerSha } else { '' }
$configuredModelSha = if ($modelSha -eq $ExpectedModelSha) { $ExpectedModelSha } else { '' }
$configuredTemplateSha = if ($templateSha -and $templateSha -eq $ExpectedTemplateSha) { $ExpectedTemplateSha } else { '' }

if (-not $effectiveServer) {
    Write-Warning '[Cipher] No Covert Engine runtime is bound. Discovery and the UI install, but local inference will report a missing runtime until EnginePath is set.'
} elseif (-not $serverSha) {
    Write-Warning "[Cipher] Covert Engine at $effectiveServer could NOT be hashed, so it cannot be confirmed as the certified build; the provider gate will refuse it."
} elseif ($serverSha -ne $ExpectedServerSha) {
    Write-Warning "[Cipher] Covert Engine at $effectiveServer does not match the certified SHA-256; the provider gate will refuse it."
}
if (-not $effectiveModel) {
    Write-Warning '[Cipher] No resident model detected. Discovery and the UI install, but local inference will report a missing model until ModelPath is set.'
} elseif ($modelSha -ne $ExpectedModelSha) {
    Write-Warning "[Cipher] Model at $effectiveModel does not match the certified SHA-256; the provider gate will refuse it."
}
if ((Split-Path -Leaf ([string]$effectiveModel)) -ine $ExpectedModelFile) {
    # Only a model that declares its OWN separate template needs one.
    if (-not $effectiveTemplate) {
        Write-Warning '[Cipher] This model declares a separate chat template and none was detected; the provider gate will refuse the model until TemplatePath is set.'
    } elseif ($templateSha -ne $ExpectedTemplateSha) {
        Write-Warning "[Cipher] Chat template at $effectiveTemplate does not match the certified SHA-256; the provider gate will refuse it."
    }
}

$settings = [ordered]@{
    BackendUrl       = "http://127.0.0.1:$effectivePort"
    BackendDir       = $effectiveBackend
    CipherHome       = $effectiveHome
    NodePath         = $nodePath
    Provider         = $effectiveProvider
    Edition          = $effectiveEdition
    EnginePort       = $effectiveEnginePort
    StartBackend     = $startBackend
    CloseToTray      = $closeToTray
    MinimizeToTray   = $minimizeToTray
    DiscoveryRoots   = @($effectiveRoots)
    EnginePath       = $effectiveServer
    ModelPath        = $effectiveModel
    ModelSha256      = $configuredModelSha
    TemplatePath     = $effectiveTemplate
    TemplateSha256   = $configuredTemplateSha
}
New-Item -ItemType Directory -Force -Path $SettingsDir | Out-Null
$json = $settings | ConvertTo-Json -Depth 5
[IO.File]::WriteAllText($SettingsPath, $json, (New-Object System.Text.UTF8Encoding($false)))

# Edition marker: lets a backend launched by an older host still apply the
# correct letter/model/subject gates without inferring an edition from a name.
$editionState = Join-Path $effectiveHome 'state'
New-Item -ItemType Directory -Force -Path $editionState | Out-Null
$editionMarker = [ordered]@{
    edition   = $effectiveEdition
    written_by = 'Install-Cipher'
    written_at = (Get-Date).ToUniversalTime().ToString('o')
}
[IO.File]::WriteAllText(
    (Join-Path $editionState 'edition.json'),
    ($editionMarker | ConvertTo-Json -Depth 3),
    (New-Object System.Text.UTF8Encoding($false))
)

# Keep the installed About/build identity truthful: the package may ship a
# different default edition than the one this install actually uses.
$installedBuildPath = Join-Path $InstallDir 'BUILD.json'
if (Test-Path -LiteralPath $installedBuildPath) {
    try {
        $installedBuild = Get-Content -Raw -LiteralPath $installedBuildPath | ConvertFrom-Json
        $installedBuild | Add-Member -NotePropertyName installed_edition -NotePropertyValue $effectiveEdition -Force
        $installedBuild | Add-Member -NotePropertyName installed_at -NotePropertyValue ((Get-Date).ToUniversalTime().ToString('o')) -Force
        [IO.File]::WriteAllText($installedBuildPath, ($installedBuild | ConvertTo-Json -Depth 8), (New-Object System.Text.UTF8Encoding($false)))
    } catch { }
}

# Per-user settings: current user only, no inherited broad access.
try {
    $identity = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
    & icacls.exe $SettingsDir /inheritance:r /grant:r "${identity}:(OI)(CI)F" | Out-Null
} catch {
    Write-Warning "[Cipher] Could not tighten settings ACL: $($_.Exception.Message)"
}

if (-not $NoShortcut) {
    New-Item -ItemType Directory -Force -Path $StartMenu | Out-Null
    $shell = New-Object -ComObject WScript.Shell
    $link = $shell.CreateShortcut($Shortcut)
    $link.TargetPath = $Exe
    $link.WorkingDirectory = $InstallDir
    $icon = Join-Path $InstallDir 'cipher.ico'
    if (Test-Path -LiteralPath $icon) { $link.IconLocation = $icon }
    $link.Description = 'Cipher - local workstation assistant'
    $link.Save()
    Write-Host "[Cipher] Start menu shortcut: $Shortcut"
}

New-Item -Path $UninstallKey -Force | Out-Null
$uninstallArgs = "-NoProfile -ExecutionPolicy Bypass -File `"$(Join-Path $InstallDir 'Install-Cipher.ps1')`" -Uninstall -InstallDir `"$InstallDir`" -CipherHome `"$effectiveHome`" -Port $effectivePort"
$modifyArgs = "-NoProfile -ExecutionPolicy Bypass -File `"$(Join-Path $InstallDir 'Install-Cipher.ps1')`" -Repair -InstallDir `"$InstallDir`" -CipherHome `"$effectiveHome`" -Port $effectivePort"
$properties = @{
    DisplayName     = 'Cipher'
    DisplayVersion  = $Version
    Publisher       = 'Nomadic Labs'
    InstallLocation = $InstallDir
    DisplayIcon     = (Join-Path $InstallDir 'cipher.ico')
    UninstallString = "powershell.exe $uninstallArgs"
    ModifyPath      = "powershell.exe $modifyArgs"
    NoModify        = 0
    NoRepair        = 0
}
foreach ($key in $properties.Keys) {
    $type = if ($properties[$key] -is [int]) { 'DWord' } else { 'String' }
    New-ItemProperty -Path $UninstallKey -Name $key -Value $properties[$key] -PropertyType $type -Force | Out-Null
}

if ($PSBoundParameters.ContainsKey('Autostart')) {
    if ($Autostart) {
        New-ItemProperty -Path $RunKey -Name 'Cipher' -Value "`"$Exe`"" -PropertyType String -Force | Out-Null
        Write-Host '[Cipher] Autostart enabled for this user.'
    } else {
        Remove-ItemProperty -Path $RunKey -Name 'Cipher' -ErrorAction SilentlyContinue
        Write-Host '[Cipher] Autostart disabled for this user.'
    }
}

Write-Host "[Cipher] Installed $Version."
Write-Host "[Cipher] Backend: $effectiveBackend"
Write-Host "[Cipher] CipherHome: $effectiveHome | Port: $effectivePort | Provider: $effectiveProvider | Edition: $effectiveEdition | Engine port: $effectiveEnginePort"
Write-Host "[Cipher] Model: $(if ($effectiveModel) { $effectiveModel } else { 'NOT FOUND (honest dependency)' })"
Write-Host "[Cipher] Model verification: $modelVerification"
Write-Host "[Cipher] Runtime: $(if ($effectiveServer) { $effectiveServer } else { 'NOT FOUND (honest dependency)' })"

if (-not $NoLaunch) {
    Start-Process -FilePath $Exe -WorkingDirectory $InstallDir
    Write-Host '[Cipher] Launched.'
}
