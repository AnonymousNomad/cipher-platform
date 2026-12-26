param([string]$Dir = 'E:\cipher-platform\evidence\cu-phaseb\20261219\nightshift-frames', [string]$Out = 'E:\cipher-platform\evidence\cu-phaseb\20261219\nightshift-colorscan.jsonl')
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition @"
using System;
public static class CuCount {
  public static long[] Count(byte[] b, int stride, int w, int h) {
    long pinkTop=0, pinkBottom=0, pinkLeft=0, pinkRight=0, purple=0, banner=0; int px=-1, py=-1;
    for (int y=0; y<h; y++) {
      int row = y*stride;
      for (int x=0; x<w; x++) {
        int i = row + x*4;
        int bl=b[i], g=b[i+1], r=b[i+2];
        if (r>=190 && g<=160 && bl>=110 && bl<=240 && r-g>=60) {
          if (y<45) pinkTop++; else if (y>=h-45) pinkBottom++;
          if (x<45) pinkLeft++; else if (x>=w-45) pinkRight++;
        }
        if (r>=150 && r<=240 && g>=80 && g<=175 && bl>=200 && bl<=255 && bl>r && g<r) { purple++; if (px<0){px=x;py=y;} }
        if (y>=48 && y<150 && x>=640 && x<1280 && r>=200 && g>=200 && bl>=200) banner++;
      }
    }
    return new long[] { pinkTop, pinkBottom, pinkLeft, pinkRight, purple, banner, px, py };
  }
}
"@
$files = Get-ChildItem -LiteralPath $Dir -Filter 'frame-*.png' | Sort-Object Name
foreach ($f in $files) {
  $bmp = New-Object System.Drawing.Bitmap($f.FullName)
  $rect = New-Object System.Drawing.Rectangle(0,0,$bmp.Width,$bmp.Height)
  $data = $bmp.LockBits($rect,[System.Drawing.Imaging.ImageLockMode]::ReadOnly,[System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $bytes = New-Object byte[] ($data.Stride * $data.Height)
  [System.Runtime.InteropServices.Marshal]::Copy($data.Scan0,$bytes,0,$bytes.Length)
  $bmp.UnlockBits($data)
  $bmp.Dispose()
  $c = [CuCount]::Count($bytes, $data.Stride, $data.Width, $data.Height)
  $o = [ordered]@{ file = $f.Name; pinkTop = $c[0]; pinkBottom = $c[1]; pinkLeft = $c[2]; pinkRight = $c[3]; purple = $c[4]; bannerWhite = $c[5]; purpleFirst = if ($c[6] -ge 0) { ('' + $c[6] + ',' + $c[7]) } else { '' } }
  Add-Content -LiteralPath $Out -Value ($o | ConvertTo-Json -Compress)
}
Write-Output ('FASTSCAN_DONE ' + $files.Count)
