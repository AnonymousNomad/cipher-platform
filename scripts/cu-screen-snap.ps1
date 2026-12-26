param([string]$Out='E:\cipher-platform\evidence\cu-visible-target.png')
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition @"
using System;
using System.Drawing;
using System.Runtime.InteropServices;
public static class Snap {
  [DllImport("user32.dll")] static extern IntPtr GetDC(IntPtr h);
  [DllImport("user32.dll")] static extern int ReleaseDC(IntPtr h, IntPtr dc);
  [DllImport("gdi32.dll")] static extern bool BitBlt(IntPtr d,int dx,int dy,int w,int h,IntPtr s,int sx,int sy,int rop);
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
  public static void Grab(string path){
    using(var bmp=new Bitmap(1920,1080,System.Drawing.Imaging.PixelFormat.Format32bppArgb)){
      using(var g=Graphics.FromImage(bmp)){
        IntPtr dst=g.GetHdc(); IntPtr src=GetDC(IntPtr.Zero);
        BitBlt(dst,0,0,1920,1080,src,0,0,unchecked((int)0x40CC0020));
        ReleaseDC(IntPtr.Zero,src); g.ReleaseHdc(dst);
        bmp.Save(path,System.Drawing.Imaging.ImageFormat.Png);
      }
    }
  }
}
"@ -ReferencedAssemblies System.Drawing
[Snap]::Grab($Out)
'SNAP ' + $Out