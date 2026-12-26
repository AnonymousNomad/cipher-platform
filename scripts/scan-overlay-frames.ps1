param([string]$Dir='E:\cipher-platform\evidence\overlay-flash')
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
foreach($f in (Get-ChildItem $Dir -Filter '*.png' | Sort-Object Name)){
  $b=[System.Drawing.Bitmap]::FromFile($f.FullName)
  $rect=New-Object System.Drawing.Rectangle(0,0,$b.Width,$b.Height)
  $d=$b.LockBits($rect,[System.Drawing.Imaging.ImageLockMode]::ReadOnly,[System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $bytes=New-Object byte[] ($d.Stride*$d.Height)
  [System.Runtime.InteropServices.Marshal]::Copy($d.Scan0,$bytes,0,$bytes.Length)
  $b.UnlockBits($d)
  $pink=0; $violet=0; $minx=99999;$maxx=-1;$miny=99999;$maxy=-1
  for($y=0;$y -lt $d.Height;$y++){ $row=$y*$d.Stride
    for($x=0;$x -lt $d.Width;$x++){ $i=$row+$x*4
      $bb=$bytes[$i];$gg=$bytes[$i+1];$rr=$bytes[$i+2]
      if($rr -ge 225 -and $rr -le 255 -and $gg -le 95 -and $bb -ge 120 -and $bb -le 205){ $pink++; if($x -lt $minx){$minx=$x}; if($x -gt $maxx){$maxx=$x}; if($y -lt $miny){$miny=$y}; if($y -gt $maxy){$maxy=$y} }
      if($rr -ge 160 -and $rr -le 235 -and $gg -ge 85 -and $gg -le 165 -and $bb -ge 210 -and $bb -le 255){ $violet++ } } }
  $b.Dispose()
  $f.Name + ' PINK=' + $pink + ' VIOLET=' + $violet + ' BBOX=' + $minx + ',' + $miny + '-' + $maxx + ',' + $maxy
}