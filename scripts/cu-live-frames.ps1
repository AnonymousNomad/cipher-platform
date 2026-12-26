param([string]$OutDir = 'E:\cipher-platform\evidence\cu-live-approval-20261218-frames', [int]$Count = 18, [int]$IntervalMs = 220, [int]$X = 0, [int]$Y = 0, [int]$W = 1920, [int]$H = 1080)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition @"
using System;
using System.Drawing;
using System.Runtime.InteropServices;
public static class CuCap {
  [DllImport("user32.dll")] static extern IntPtr GetDC(IntPtr h);
  [DllImport("user32.dll")] static extern int ReleaseDC(IntPtr h, IntPtr dc);
  [DllImport("gdi32.dll")] static extern bool BitBlt(IntPtr d, int dx, int dy, int w, int h, IntPtr s, int sx, int sy, int rop);
  public static void Grab(int x, int y, int w, int h, string path) {
    using (var bmp = new Bitmap(w, h, System.Drawing.Imaging.PixelFormat.Format32bppArgb)) {
      using (var g = Graphics.FromImage(bmp)) {
        IntPtr dst = g.GetHdc();
        IntPtr src = GetDC(IntPtr.Zero);
        // SRCCOPY | CAPTUREBLT: CAPTUREBLT includes layered (UpdateLayeredWindow) windows.
        BitBlt(dst, 0, 0, w, h, src, x, y, unchecked((int)0x40CC0020));
        ReleaseDC(IntPtr.Zero, src);
        g.ReleaseHdc(dst);
      }
      bmp.Save(path, System.Drawing.Imaging.ImageFormat.Png);
    }
  }
}
"@ -ReferencedAssemblies System.Drawing
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
Get-ChildItem -LiteralPath $OutDir -Filter 'frame-*.png' -ErrorAction SilentlyContinue | Remove-Item -Force
for ($i = 0; $i -lt $Count; $i++) {
  $ts = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
  $p = Join-Path $OutDir ('frame-' + $i.ToString('00') + '-' + $ts + '.png')
  [CuCap]::Grab($X, $Y, $W, $H, $p)
  Start-Sleep -Milliseconds $IntervalMs
}
'WFRAMES_DONE ' + $Count
