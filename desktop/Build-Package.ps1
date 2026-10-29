<#
.SYNOPSIS
  Build the per-user Cipher desktop package and zip.

.DESCRIPTION
  Publishes the native WinForms + WebView2 host as a self-contained win-x64
  application, adds the portable Node runtime, installer, icon and an
  auditable BUILD.json, then writes a versioned zip under desktop\dist.

  The package does not contain CipherHome, credentials, model weights or the
  backend source. The backend is referenced by path in settings so identity,
  memory and source control stay independent of the desktop payload.
#>
[CmdletBinding()]
param(
    [string]$Repo = 'E:\pc-manager',
    [string]$PackageDir = 'E:\pc-manager\desktop\package',
    [string]$OutDir = 'E:\pc-manager\desktop\dist',
    [string]$NodeExe = 'E:\nodejs\node-v26.4.0-win-x64\node.exe',
    [ValidateSet('operator', 'barry')]
    [string]$Edition = 'operator',
    [string]$Version = '1.0.0',
    # Optional prebuilt WinForms/WebView2 payload directory (must contain
    # Cipher.exe). Used only when a resource-admitted host build already exists
    # and the operator has asked for a packaging-only pass.
    [string]$HostPayloadDir = ''
)

$ErrorActionPreference = 'Stop'
$desktop = Join-Path $Repo 'desktop'
$project = Join-Path $desktop 'CipherDesktop\CipherDesktop.csproj'
$publish = Join-Path $PackageDir 'CipherDesktop'

if (-not (Test-Path -LiteralPath $project)) { throw "Project not found: $project" }
if (-not (Test-Path -LiteralPath $NodeExe)) { throw "Portable Node runtime not found: $NodeExe" }

if (Test-Path -LiteralPath $PackageDir) { Remove-Item -LiteralPath $PackageDir -Recurse -Force }
New-Item -ItemType Directory -Force -Path $publish | Out-Null

Push-Location $desktop
try {
    if ($HostPayloadDir) {
        if (-not (Test-Path -LiteralPath (Join-Path $HostPayloadDir 'Cipher.exe'))) {
            throw "Prebuilt host payload not found: $HostPayloadDir\Cipher.exe"
        }
        Copy-Item -Path (Join-Path $HostPayloadDir '*') -Destination $publish -Recurse -Force
        Write-Host "[Cipher] Using prebuilt host payload: $HostPayloadDir"
    } else {
        dotnet publish $project -c Release -r win-x64 --self-contained true `
            -p:Version=$Version -p:PublishSingleFile=false -p:DebugType=None -o $publish
        if ($LASTEXITCODE -ne 0) { throw "dotnet publish failed with exit code $LASTEXITCODE" }
    }
} finally {
    Pop-Location
}

Copy-Item -LiteralPath (Join-Path $desktop 'Install-Cipher.ps1') -Destination $PackageDir -Force
Copy-Item -LiteralPath (Join-Path $desktop 'Install-Cipher.cmd') -Destination $PackageDir -Force
Copy-Item -LiteralPath (Join-Path $desktop 'CipherDesktop\cipher.ico') -Destination $PackageDir -Force
Copy-Item -LiteralPath (Join-Path $desktop 'README.md') -Destination $PackageDir -Force
Copy-Item -LiteralPath (Join-Path $desktop 'OFFLINE_GUIDE.md') -Destination $PackageDir -Force

New-Item -ItemType Directory -Force -Path (Join-Path $PackageDir 'runtime') | Out-Null
Copy-Item -LiteralPath $NodeExe -Destination (Join-Path $PackageDir 'runtime\node.exe') -Force

# Bundle the zero-dependency backend source so a clean install does not need a
# development checkout at E:\pc-manager. Model weights and CipherHome remain
# external and are never packaged.
$backendTarget = Join-Path $PackageDir 'backend'
New-Item -ItemType Directory -Force -Path $backendTarget | Out-Null
Copy-Item -LiteralPath (Join-Path $Repo 'src') -Destination $backendTarget -Recurse -Force
Copy-Item -LiteralPath (Join-Path $Repo 'package.json') -Destination $backendTarget -Force
if (Test-Path -LiteralPath (Join-Path $Repo 'README.md')) {
    Copy-Item -LiteralPath (Join-Path $Repo 'README.md') -Destination (Join-Path $backendTarget 'README.md') -Force
}

$commit = (& git -C $Repo rev-parse HEAD).Trim()
$branch = (& git -C $Repo rev-parse --abbrev-ref HEAD).Trim()
# Build provenance is about tracked source. Untracked operator evidence/docs are
# recorded separately and are not copied into the application package.
$dirtyCount = @(& git -C $Repo status --porcelain --untracked-files=no).Count
$untrackedCount = @(& git -C $Repo status --porcelain --untracked-files=normal | Where-Object { $_ -like '??*' }).Count
$build = [ordered]@{
    product = 'Cipher'
    version = $Version
    backend = '0.1.0'
    source = [ordered]@{
        repo = 'pc-manager'
        branch = $branch
        commit = $commit
        dirty = ($dirtyCount -gt 0)
        untracked_files = $untrackedCount
    }
    model = [ordered]@{
        id = 'LiquidAI/LFM3-1.7B-GGUF'
        quant = 'Q4_K_M'
        file = 'LFM3-1.7B-Q4_K_M.gguf'
        sha256 = '3793e1e6e2266919d6e015287221b41100175a98eddaba92e111aed3b05c93c4'
        license = 'LFM Open License v1.0'
        license_notes = 'Commercial use is conditional on the licensor revenue threshold; redistribution requires license/notice compliance. Not legal advice.'
        role = 'primary resident'
        fallback = 'Qwen2.5-Coder-3B-Instruct-Q4_K_M.gguf (certified Covert engine; sha256 3da3afe6cf5c674ac195803ea0dd6fee7e1c228c2105c1ce8c66890d1d4ab460)'
        fallback_license = 'Qwen Research License Agreement (non-commercial without a separate license)'
        selection_policy = 'Per-collaborator model profile; explicit selection; no automatic download or purchase; weights remain external. Confirm license eligibility before commercial/DoD use.'
    }
    runtime = [ordered]@{
        provider = 'covert-engine-lfm3-in-process'
        build = 'b11946-8ca4060b7'
        server = 'selected/detected at install; not bundled'
        server_sha256 = '054b6b3589b8d006a3feb99e399a6790f589d9f65c74a3a72ab71a3c99100db0'
        context = 8192
        gpu_layers = 99
        template_sha256 = 'f45005c50cd2a97329722bf3a2dee9f16c04cdf825a589b280fb7e99e6827818'
        webview2_runtime = '156.0.4314.50 or newer'
    }
    desktop = [ordered]@{
        framework = 'WinForms + WebView2 (self-contained win-x64)'
        single_instance = $true
        installer = 'Install-Cipher.ps1'
        edition = $Edition
        host_payload = if ($HostPayloadDir) { 'PREBUILT_RESOURCE_ADMITTED_PAYLOAD' } else { 'PUBLISHED_FROM_SOURCE' }
        backend_bundled = $true
        default_data_dir = '%LOCALAPPDATA%\\CipherHome'
        data_policy = 'CipherHome preserved on uninstall unless -DeleteUserData is explicit'
    }
    built_at = (Get-Date).ToUniversalTime().ToString('o')
    edition = $Edition
    release = [ordered]@{
        status = 'PRIVATE_RELEASE_CANDIDATE_PENDING_ACCEPTANCE'
        channel = 'private-barry'
        distribution = 'NOT_APPROVED'
        letter = 'PENDING_OPERATOR_APPROVAL'
    }
    notes = 'Backend source is bundled under backend/; the Covert Engine LFM3 runtime, model weights and CipherHome are detected or selected and are never bundled. This is a private release candidate pending acceptance, not a released product.'
}
[IO.File]::WriteAllText(
    (Join-Path $PackageDir 'BUILD.json'),
    ($build | ConvertTo-Json -Depth 8),
    (New-Object System.Text.UTF8Encoding($false))
)

New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
$zip = Join-Path $OutDir "Cipher-$Version-win-x64.zip"
if (Test-Path -LiteralPath $zip) { Remove-Item -LiteralPath $zip -Force }
Compress-Archive -Path (Join-Path $PackageDir '*') -DestinationPath $zip -CompressionLevel Optimal

# Compress-Archive on Windows writes backslash separators. A portable ZIP uses
# forward slashes; normalize the entries without changing the payload bytes.
Add-Type -AssemblyName System.IO.Compression.FileSystem
$tmpZip = "$zip.normalizing"
if (Test-Path -LiteralPath $tmpZip) { Remove-Item -LiteralPath $tmpZip -Force }
$srcZip = [System.IO.Compression.ZipFile]::OpenRead($zip)
try {
    $dstZip = [System.IO.Compression.ZipFile]::Open($tmpZip, [System.IO.Compression.ZipArchiveMode]::Create)
    try {
        foreach ($entry in $srcZip.Entries) {
            $normalized = $entry.FullName.Replace('\', '/')
            if ($normalized.EndsWith('/')) { [void]$dstZip.CreateEntry($normalized); continue }
            $outEntry = $dstZip.CreateEntry($normalized, [System.IO.Compression.CompressionLevel]::Optimal)
            $inStream = $entry.Open()
            $outStream = $outEntry.Open()
            try { $inStream.CopyTo($outStream) } finally { $outStream.Dispose(); $inStream.Dispose() }
        }
    } finally { $dstZip.Dispose() }
} finally { $srcZip.Dispose() }
Remove-Item -LiteralPath $zip -Force
Move-Item -LiteralPath $tmpZip -Destination $zip -Force
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zipCheck = [System.IO.Compression.ZipFile]::OpenRead($zip)
try {
    $bad = @($zipCheck.Entries | Where-Object { $_.FullName.Contains('\') }).Count
    if ($bad -gt 0) { throw "zip still has $bad backslash entries" }
} finally { $zipCheck.Dispose() }

$zipInfo = Get-Item -LiteralPath $zip
$exeInfo = Get-Item -LiteralPath (Join-Path $publish 'Cipher.exe')
Write-Host ("[Cipher] Package: {0} ({1:N1} MB)" -f $zip, ($zipInfo.Length / 1MB))
Write-Host ("[Cipher] Host:    {0} ({1:N1} KB)" -f $exeInfo.FullName, ($exeInfo.Length / 1KB))
Write-Host ("[Cipher] Source:  {0} {1}{2}" -f $branch, $commit, $(if ($dirtyCount -gt 0) { " (dirty: $dirtyCount files)" } else { '' }))
Write-Host '[Cipher] BUILD.json written into the package.'
