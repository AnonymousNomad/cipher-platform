param([string]$Dir = 'E:\cipher-platform\evidence\cu-phaseb\20261219\nightshift-frames', [string]$Out = 'E:\cipher-platform\evidence\cu-phaseb\20261219\nightshift-colorscan.jsonl')
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$files = Get-ChildItem -LiteralPath $Dir -Filter 'frame-*.png' | Sort-Object Name
foreach ($f in $files) {
  $bmp = New-Object System.Drawing.Bitmap($f.FullName)
  $rect = New-Object System.Drawing.Rectangle(0,0,$bmp.Width,$bmp.Height)
  $data = $bmp.LockBits($rect,[System.Drawing.Imaging.ImageLockMode]::ReadOnly,[System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $bytes = New-Object byte[] ($data.Stride * $data.Height)
  [System.Runtime.InteropServices.Marshal]::Copy($data.Scan0,$bytes,0,$bytes.Length)
  $bmp.UnlockBits($data)
  $W = $data.Width; $H = $data.Height
  $pinkTop=0; $pinkBottom=0; $pinkLeft=0; $pinkRight=0; $purple=0; $px=-1; $py=-1; $banner=0
  for ($y=0; $y -lt $H; $y++) {
    $row = $y * $data.Stride
    for ($x=0; $x -lt $W; $x++) {
      $i = $row + $x*4
      $b = $bytes[$i]; $g = $bytes[$i+1]; $r = $bytes[$i+2]
      $isPink = ($r -ge 190 -and $g -le 160 -and $b -ge 110 -and $b -le 240 -and $r - $g -ge 60)
      if ($isPink) {
        if ($y -lt 45) { $pinkTop++ }
        elseif ($y -ge ($H - 45)) { $pinkBottom++ }
        if ($x -lt 45) { $pinkLeft++ }
        elseif ($x -ge ($W - 45)) { $pinkRight++ }
      }
      if ($r -ge 150 -and $r -le 240 -and $g -ge 80 -and $g -le 175 -and $b -ge 200 -and $b -le 255 -and $b -gt $r -and $g -lt $r) {
        $purple++; if ($px -lt 0) { $px = $x; $py = $y }
      }
      if ($y -ge 48 -and $y -lt 150 -and $x -ge 640 -and $x -lt 1280 -and $r -ge 200 -and $g -ge 200 -and $b -ge 200) { $banner++ }
    }
  }
  $o = [ordered]@{ file = $f.Name; pinkTop = $pinkTop; pinkBottom = $pinkBottom; pinkLeft = $pinkLeft; pinkRight = $pinkRight; purple = $purple; purpleFirst = if ($px -ge 0) { "$px,$py" } else { '' }; bannerWhite = $banner }
  Add-Content -LiteralPath $Out -Value ($o | ConvertTo-Json -Compress)
  $bmp.Dispose()
}
Write-Output ('SCAN_DONE ' + $files.Count)
