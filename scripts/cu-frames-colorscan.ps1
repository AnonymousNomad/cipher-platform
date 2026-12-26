param([string]$Dir='E:\cipher-platform\evidence\cu-live-approval-20261218-frames')
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
$files = Get-ChildItem -LiteralPath $Dir -Filter 'frame-*.png' | Sort-Object Name
$out = @()
foreach ($f in $files) {
  $bmp = New-Object System.Drawing.Bitmap($f.FullName)
  $rect = New-Object System.Drawing.Rectangle(0,0,$bmp.Width,$bmp.Height)
  $data = $bmp.LockBits($rect,[System.Drawing.Imaging.ImageLockMode]::ReadOnly,[System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $bytes = New-Object byte[] ($data.Stride * $data.Height)
  [System.Runtime.InteropServices.Marshal]::Copy($data.Scan0,$bytes,0,$bytes.Length)
  $bmp.UnlockBits($data)
  $purple = 0; $pink = 0; $px = -1; $py = -1; $minx=99999; $maxx=-1; $miny=99999; $maxy=-1
  for ($y=0; $y -lt $data.Height; $y++) {
    $row = $y * $data.Stride
    for ($x=0; $x -lt $data.Width; $x++) {
      $i = $row + $x*4
      $b = $bytes[$i]; $g = $bytes[$i+1]; $r = $bytes[$i+2]
      if ($r -ge 160 -and $r -le 235 -and $g -ge 85 -and $g -le 165 -and $b -ge 210 -and $b -le 255) {
        $purple++
        if ($px -lt 0) { $px = $x; $py = $y }
        if ($x -lt $minx) { $minx=$x }; if ($x -gt $maxx) { $maxx=$x }
        if ($y -lt $miny) { $miny=$y }; if ($y -gt $maxy) { $maxy=$y }
      }
      if ($r -ge 225 -and $r -le 255 -and $g -le 95 -and $b -ge 120 -and $b -le 205) { $pink++ }
    }
  }
  $out += [pscustomobject]@{ file=$f.Name; purple=$purple; pink=$pink; first_x=$px; first_y=$py; bbox="$minx,$miny-$maxx,$maxy" }
  $bmp.Dispose()
}
$out | ConvertTo-Json -Compress
