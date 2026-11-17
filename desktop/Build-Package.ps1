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
#
# THE DIRECTORY IS REPLACED, NOT MERGED. Copy-Item -Recurse into an existing
# destination MERGES: a file deleted from src/ survives in the package, and a
# stale copy of a changed file is silently kept. MEASURED (2026-11-17): the
# staged backend held 109 files against a 157-file source - 48 MISSING and 34
# DIVERGED - and a release receipt certified it byte-identical. That is how a
# package ships a backend that is two months behind and a receipt that lies.
$backendTarget = Join-Path $PackageDir 'backend'
if (Test-Path -LiteralPath $backendTarget) {
    Remove-Item -LiteralPath $backendTarget -Recurse -Force
}
New-Item -ItemType Directory -Force -Path $backendTarget | Out-Null
Copy-Item -LiteralPath (Join-Path $Repo 'src') -Destination $backendTarget -Recurse -Force
Copy-Item -LiteralPath (Join-Path $Repo 'package.json') -Destination $backendTarget -Force
if (Test-Path -LiteralPath (Join-Path $Repo 'README.md')) {
    Copy-Item -LiteralPath (Join-Path $Repo 'README.md') -Destination (Join-Path $backendTarget 'README.md') -Force
}

# ---- VERIFY THE STAGED BACKEND AGAINST THE SOURCE --------------------------
# The receipt is EARNED, not asserted. Every staged file is compared to its
# source by content hash, every source file must be present, and a build that
# cannot prove the package carries the source it claims REFUSES TO FINISH.
$stagedSrc = Join-Path $backendTarget 'src'
$sourceSrc = Join-Path $Repo 'src'
$sourceFiles = @(Get-ChildItem -LiteralPath $sourceSrc -Recurse -File | Where-Object { $_.FullName -notmatch '[\\/]node_modules[\\/]' })
$stagedFiles = @(Get-ChildItem -LiteralPath $stagedSrc -Recurse -File)
$stagedByRel = @{}
foreach ($f in $stagedFiles) { $stagedByRel[$f.FullName.Substring($stagedSrc.Length + 1)] = $f }
$missing = @()
$mismatch = @()
foreach ($f in $sourceFiles) {
    $rel = $f.FullName.Substring($sourceSrc.Length + 1)
    if (-not $stagedByRel.ContainsKey($rel)) { $missing += $rel; continue }
    $a = (Get-FileHash -LiteralPath $f.FullName -Algorithm SHA256).Hash
    $b = (Get-FileHash -LiteralPath $stagedByRel[$rel].FullName -Algorithm SHA256).Hash
    if ($a -ne $b) { $mismatch += $rel }
}
$extra = @($stagedByRel.Keys | Where-Object {
    $p = Join-Path $sourceSrc $_
    -not (Test-Path -LiteralPath $p)
})
Write-Host ("[Cipher] Backend verification: {0} source files, {1} missing, {2} diverged, {3} extra" -f $sourceFiles.Count, $missing.Count, $mismatch.Count, $extra.Count)
if ($missing.Count -gt 0 -or $mismatch.Count -gt 0) {
    throw "The staged backend does not match the source. missing=$($missing -join ',') diverged=$($mismatch -join ',')"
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
        id = 'bartowski/Qwen_Qwen3.5-4B-GGUF'
        quant = 'Q4_K_M'
        file = 'Qwen_Qwen3.5-4B-Q4_K_M.gguf'
        sha256 = '13c16f426047e2de38cd075bdade4a7bcbc8c774384876f677740cda65f8a983'
        bytes = 3013027808
        license = 'Apache-2.0'
        license_notes = 'Apache-2.0 permits redistribution with the licence and NOTICE. Not legal advice.'
        role = 'primary resident'
        chat_template = 'EMBEDDED_IN_GGUF (tokenizer.chat_template); no separate template artefact is pinned and no --template is passed to the engine'
        fallback = 'LFM3-1.7B-Q4_K_M.gguf (frozen certified LFM3 runtime; hand-selectable recovery artefact only, never an automatic fallback)'
        fallback_license = 'LFM Open License v1.0 - commercial use is conditional on the licensor revenue threshold; redistribution requires licence/notice compliance. Not legal advice.'
        selection_policy = 'Explicit selection only; no automatic download, purchase or model fallback. Weights remain external. The Qwen3.5-4B binding is locked; the LFM3 artefact is a hand-selectable recovery path.'
    }
    runtime = [ordered]@{
        provider = 'covert-engine-lfm3-in-process'
        build = 'covert-engine-lfm3-inprocess-b11946-qwen35-20261101'
        server = 'selected/detected at install; not bundled'
        server_sha256 = '83c6bfbbb9e73ffd14f57a1a469e71f076925ff2f056a09c921a82e19a7962ad'
        context = 8192
        gpu_layers = 99
        template_sha256 = $null
        template_mode = 'embedded in the model GGUF; no --template is passed'
        acceleration = 'Vulkan (GPU_VULKAN) on the local GPU; no CPU fallback'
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
    backend_verification = [ordered]@{
        source_files = $sourceFiles.Count
        staged_files = $stagedFiles.Count
        missing = @($missing)
        mismatch = @($mismatch)
        extra = @($extra)
        verified = (($missing.Count -eq 0) -and ($mismatch.Count -eq 0))
        method = 'SHA-256 per file, staged tree against the source tree'
    }
    release = [ordered]@{
        status = 'PRIVATE_RELEASE_CANDIDATE_PENDING_ACCEPTANCE'
        channel = 'private-barry'
        distribution = 'NOT_APPROVED'
        letter = 'PENDING_OPERATOR_APPROVAL'
    }
    notes = 'Backend source is bundled under backend/; the Covert Engine runtime, model weights and CipherHome are detected or selected and are never bundled. The certified binding is Qwen3.5-4B Q4_K_M served by the certified Covert Engine build (chat template embedded in the GGUF). This is a private release candidate pending acceptance, not a released product.'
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
