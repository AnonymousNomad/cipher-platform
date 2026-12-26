param([string]$Dir='E:\cipher-platform\evidence\cu-live-approval-20261218-frames')
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
function Crop($src,$dst,$x,$y,$w,$h,$scale){
  $b=[System.Drawing.Bitmap]::FromFile($src)
  $r=New-Object System.Drawing.Rectangle($x,$y,$w,$h)
  $c=$b.Clone($r,$b.PixelFormat)
  $nw=$w*$scale; $nh=$h*$scale
  $o=New-Object System.Drawing.Bitmap($nw,$nh)
  $g=[System.Drawing.Graphics]::FromImage($o)
  $g.InterpolationMode=[System.Drawing.Drawing2D.InterpolationMode]::NearestNeighbor
  $g.DrawImage($c,0,0,$nw,$nh)
  $o.Save($dst,[System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose(); $o.Dispose(); $c.Dispose(); $b.Dispose()
}
Crop "$Dir\frame-06-1797653209918.png" "E:\cipher-platform\evidence\cu-live-approval-20261218-frames\VIEW-cursor-f06.png" 1380 450 240 200 3
Crop "$Dir\frame-06-1797653209918.png" "E:\cipher-platform\evidence\cu-live-approval-20261218-frames\VIEW-edge-f06.png" 0 0 520 140 2
Crop "$Dir\frame-07-1797653210250.png" "E:\cipher-platform\evidence\cu-live-approval-20261218-frames\VIEW-cursor-f07.png" 1400 480 180 150 4
'CROP_OK'
