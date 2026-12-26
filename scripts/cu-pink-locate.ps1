param([string]$Dir='E:\cipher-platform\evidence\cu-live-approval-20261218-frames')
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
$src=Join-Path $Dir 'frame-06-1797653209918.png'
$b=[System.Drawing.Bitmap]::FromFile($src)
$rect=New-Object System.Drawing.Rectangle(0,0,$b.Width,$b.Height)
$d=$b.LockBits($rect,[System.Drawing.Imaging.ImageLockMode]::ReadOnly,[System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$bytes=New-Object byte[] ($d.Stride*$d.Height)
[System.Runtime.InteropServices.Marshal]::Copy($d.Scan0,$bytes,0,$bytes.Length)
$b.UnlockBits($d)
$minx=99999;$maxx=-1;$miny=99999;$maxy=-1;$n=0
for($y=0;$y -lt $d.Height;$y++){ $row=$y*$d.Stride
  for($x=0;$x -lt $d.Width;$x++){ $i=$row+$x*4
    $bb=$bytes[$i];$gg=$bytes[$i+1];$rr=$bytes[$i+2]
    if($rr -ge 225 -and $rr -le 255 -and $gg -le 95 -and $bb -ge 120 -and $bb -le 205){ $n++
      if($x -lt $minx){$minx=$x}; if($x -gt $maxx){$maxx=$x}; if($y -lt $miny){$miny=$y}; if($y -gt $maxy){$maxy=$y} } } }
'PINK_N=' + $n + ' BBOX=' + $minx + ',' + $miny + '-' + $maxx + ',' + $maxy
$x0=[Math]::Max(0,$minx-60); $y0=[Math]::Max(0,$miny-40)
$w=[Math]::Min(400,$d.Width-$x0); $h=[Math]::Min(220,$d.Height-$y0)
$bb2=[System.Drawing.Bitmap]::FromFile($src)
$r2=New-Object System.Drawing.Rectangle($x0,$y0,$w,$h)
$c=$bb2.Clone($r2,$bb2.PixelFormat)
$o=New-Object System.Drawing.Bitmap(($w*2),($h*2))
$g=[System.Drawing.Graphics]::FromImage($o)
$g.InterpolationMode=[System.Drawing.Drawing2D.InterpolationMode]::NearestNeighbor
$g.DrawImage($c,0,0,($w*2),($h*2))
$o.Save((Join-Path $Dir 'VIEW-pink-f06.png'),[System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose();$o.Dispose();$c.Dispose();$bb2.Dispose()
'CROP_AT=' + $x0 + ',' + $y0 + ' ' + $w + 'x' + $h