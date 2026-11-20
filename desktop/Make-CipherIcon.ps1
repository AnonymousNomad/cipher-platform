# Generate the multi-size cipher.ico from the CIPHER FIELD UNIT emblem.
# Sizes: 256/128/64/48/32/24/16 as PNG-compressed ICO entries (Vista+ standard).
# Output replaces desktop/CipherDesktop/cipher.ico and cipher.png.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$src512 = 'E:\pc-manager\src\ui\assets\icon-512.png'
$src256 = 'E:\pc-manager\src\ui\assets\icon-256.png'
$icoOut = 'E:\pc-manager\desktop\CipherDesktop\cipher.ico'
$pngOut = 'E:\pc-manager\desktop\CipherDesktop\cipher.png'
$sizes  = @(256, 128, 64, 48, 32, 24, 16)

$src = [System.Drawing.Image]::FromFile($src512)

# Resize each frame with high-quality bicubic into PNG bytes.
$frames = @{}
foreach ($s in $sizes) {
    $bmp = New-Object System.Drawing.Bitmap $s, $s
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $g.DrawImage($src, 0, 0, $s, $s)
    $g.Dispose()
    $ms = New-Object System.IO.MemoryStream
    $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
    $bmp.Dispose()
    $frames[$s] = $ms.ToArray()
}
$src.Dispose()

# The 256 frame doubles as the standalone PNG next to the ico.
[IO.File]::WriteAllBytes($pngOut, $frames[256])

# ICO container: ICONDIR + one ICONDIRENTRY per frame + raw PNG blobs.
$ms = New-Object System.IO.MemoryStream
$bw = New-Object System.IO.BinaryWriter($ms)
$bw.Write([UInt16]0)         # reserved
$bw.Write([UInt16]1)         # type: icon
$bw.Write([UInt16]$sizes.Count)
$offset = 6 + 16 * $sizes.Count
foreach ($s in $sizes) {
    $data = $frames[$s]
    $bw.Write([Byte]($(if ($s -ge 256) { 0 } else { $s })))  # width (0 means 256)
    $bw.Write([Byte]($(if ($s -ge 256) { 0 } else { $s })))  # height
    $bw.Write([Byte]0)   # palette
    $bw.Write([Byte]0)   # reserved
    $bw.Write([UInt16]1) # planes
    $bw.Write([UInt16]32)# bit count
    $bw.Write([UInt32]$data.Length)
    $bw.Write([UInt32]$offset)
    $offset += $data.Length
}
foreach ($s in $sizes) { $bw.Write($frames[$s]) }
$bw.Flush()
[IO.File]::WriteAllBytes($icoOut, $ms.ToArray())
$bw.Dispose()

Write-Host ("icon written: {0} ({1} bytes, {2} frames)" -f $icoOut, (Get-Item $icoOut).Length, $sizes.Count)
Write-Host ("png  written: {0} ({1} bytes)" -f $pngOut, (Get-Item $pngOut).Length)
