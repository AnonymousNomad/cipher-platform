# capture-crops.ps1 -- deterministic native-resolution crops from a captured PNG.
#
# Why this exists: an ad-hoc crop run produced two files whose NAMES said "chat"
# while their PIXELS were the work page. A mislabelled artefact is not evidence,
# it is a rumour. This tool makes every crop carry its own receipt:
#
#   - regions are declared as FRACTIONS of the source image, so a crop never
#     silently drifts when the capture resolution changes;
#   - every crop is written with the source SHA-256, the exact source rect in
#     pixels, and the crop SHA-256 into crops-manifest.json;
#   - a crop whose name and pixels could disagree can always be traced back to
#     the exact source file and rectangle it came from.
#
# Usage:
#   pwsh -NoProfile -File scripts/capture-crops.ps1 `
#     -Source artifacts/desktop-face-final-20261125/home-chat.png `
#     -OutDir artifacts/desktop-face-final-20261125/crops/chat `
#     -Regions scripts/capture-crops.regions.json `
#     -Set chat

param(
  [Parameter(Mandatory = $true)][string]$Source,
  [Parameter(Mandatory = $true)][string]$OutDir,
  [Parameter(Mandatory = $true)][string]$Regions,
  [string]$Set = ''
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$spec = Get-Content -LiteralPath $Regions -Raw -Encoding UTF8 | ConvertFrom-Json
if ($Set -and -not $spec.sets.$Set) { throw "REGION_SET_NOT_FOUND $Set" }

$sourcePath = (Resolve-Path -LiteralPath $Source).Path
$sourceHash = (Get-FileHash -LiteralPath $sourcePath -Algorithm SHA256).Hash

New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

$bitmap = [System.Drawing.Bitmap]::FromFile($sourcePath)
try {
  $regions = if ($Set) { @($spec.sets.$Set) } else { @($spec.crops) }
  $manifest = [ordered]@{
    source        = $sourcePath
    sourceSha256  = $sourceHash
    sourceWidth   = $bitmap.Width
    sourceHeight  = $bitmap.Height
    regionSet     = if ($Set) { $Set } else { 'all' }
    regionSpec    = (Resolve-Path -LiteralPath $Regions).Path
    regionSpecSha256 = (Get-FileHash -LiteralPath $Regions -Algorithm SHA256).Hash
    at            = (Get-Date).ToUniversalTime().ToString('o')
    crops         = @()
  }

  foreach ($region in $regions) {
    $x = [int][math]::Round([double]$region.x * $bitmap.Width)
    $y = [int][math]::Round([double]$region.y * $bitmap.Height)
    $w = [int][math]::Round([double]$region.w * $bitmap.Width)
    $h = [int][math]::Round([double]$region.h * $bitmap.Height)
    if ($w -lt 1 -or $h -lt 1) { throw "REGION_DEGENERATE $($region.name)" }
    if ($x + $w -gt $bitmap.Width) { $w = $bitmap.Width - $x }
    if ($y + $h -gt $bitmap.Height) { $h = $bitmap.Height - $y }

    $crop = New-Object System.Drawing.Bitmap($w, $h)
    $graphics = [System.Drawing.Graphics]::FromImage($crop)
    try {
      $graphics.DrawImage(
        $bitmap,
        (New-Object System.Drawing.Rectangle(0, 0, $w, $h)),
        (New-Object System.Drawing.Rectangle($x, $y, $w, $h)),
        [System.Drawing.GraphicsUnit]::Pixel)
    } finally { $graphics.Dispose() }

    $file = Join-Path $OutDir ("{0}.png" -f $region.name)
    $crop.Save($file, [System.Drawing.Imaging.ImageFormat]::Png)
    $crop.Dispose()

    $manifest.crops += [ordered]@{
      name       = $region.name
      sourceRect = @($x, $y, $w, $h)
      file       = (Split-Path -Leaf $file)
      sha256     = (Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash
    }
    Write-Output ("CROP {0} {1}x{2} <- {3}" -f $region.name, $w, $h, (Split-Path -Leaf $file))
  }
} finally {
  $bitmap.Dispose()
}

$manifestPath = Join-Path $OutDir 'crops-manifest.json'
$manifest | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath $manifestPath -Encoding UTF8
Write-Output ("MANIFEST {0}" -f $manifestPath)
Write-Output ("SOURCE_SHA256 {0}" -f $sourceHash)
