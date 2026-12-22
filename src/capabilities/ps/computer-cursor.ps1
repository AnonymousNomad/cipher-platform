param([string]$StateFile = '', [string]$PidFile = '', [string]$Session = '')
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

if ($PidFile -and (Test-Path -LiteralPath $PidFile)) {
  try { $old = [int](Get-Content -LiteralPath $PidFile -Raw); if (Get-Process -Id $old -ErrorAction SilentlyContinue) { exit 0 } } catch {}
}
if ($PidFile) { try { Set-Content -LiteralPath $PidFile -Value $PID -Encoding ASCII } catch {} }

$cs = @"
using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Windows.Forms;
using System.Runtime.InteropServices;

public sealed class CipherCuCursor : Form
{
    [StructLayout(LayoutKind.Sequential)] struct POINT { public int x, y; }
    [StructLayout(LayoutKind.Sequential)] struct SIZE { public int cx, cy; }
    [StructLayout(LayoutKind.Sequential, Pack = 1)] struct BLENDFUNCTION { public byte BlendOp, BlendFlags, SourceConstantAlpha, AlphaFormat; }
    [DllImport("user32.dll", SetLastError = true)] static extern bool UpdateLayeredWindow(IntPtr hwnd, IntPtr hdcDst, ref POINT pptDst, ref SIZE psize, IntPtr hdcSrc, ref POINT pptSrc, int crKey, ref BLENDFUNCTION pblend, int dwFlags);
    [DllImport("user32.dll")] static extern IntPtr GetDC(IntPtr hWnd);
    [DllImport("user32.dll")] static extern int ReleaseDC(IntPtr hWnd, IntPtr hDC);
    [DllImport("gdi32.dll")] static extern IntPtr CreateCompatibleDC(IntPtr hdc);
    [DllImport("gdi32.dll")] static extern bool DeleteDC(IntPtr hdc);
    [DllImport("gdi32.dll")] static extern IntPtr SelectObject(IntPtr hdc, IntPtr hgdiobj);
    [DllImport("gdi32.dll")] static extern bool DeleteObject(IntPtr hObject);

    public CipherCuCursor()
    {
        FormBorderStyle = FormBorderStyle.None;
        ShowInTaskbar = false;
        TopMost = true;
        StartPosition = FormStartPosition.Manual;
        Bounds = SystemInformation.VirtualScreen;
        SetStyle(ControlStyles.Opaque | ControlStyles.UserPaint | ControlStyles.AllPaintingInWmPaint, true);
    }
    protected override CreateParams CreateParams
    {
        get { var cp = base.CreateParams; cp.ExStyle |= 0x80000 | 0x20 | 0x80 | 0x08000000; return cp; }
    }
    protected override void OnPaintBackground(PaintEventArgs e) { }
    protected override void OnPaint(PaintEventArgs e) { }

    public void Render(double cx, double cy, double vis, double[] ripples)
    {
        int W = Width, H = Height;
        if (W <= 0 || H <= 0) return;
        using (var bmp = new Bitmap(W, H, PixelFormat.Format32bppArgb))
        using (var g = Graphics.FromImage(bmp))
        {
            g.Clear(Color.Transparent);
            g.SmoothingMode = SmoothingMode.AntiAlias;
            if (ripples != null)
            {
                for (int i = 0; i + 2 < ripples.Length; i += 3)
                {
                    double rx = ripples[i], ry = ripples[i + 1], age = ripples[i + 2];
                    double t = age / 520.0; if (t < 0) t = 0; if (t > 1) t = 1;
                    double rad = 9 + 46 * t;
                    int a = (int)(225 * (1 - t) * vis);
                    if (a <= 0) continue;
                    using (var pen = new Pen(Color.FromArgb(a, 186, 112, 255), 2.6f))
                        g.DrawEllipse(pen, (float)(rx - rad), (float)(ry - rad), (float)(rad * 2), (float)(rad * 2));
                }
            }
            if (vis > 0.01)
            {
                var pts = new PointF[] {
                    new PointF((float)cx, (float)cy),
                    new PointF((float)cx, (float)(cy + 25)),
                    new PointF((float)(cx + 6.4), (float)(cy + 18.9)),
                    new PointF((float)(cx + 10.6), (float)(cy + 28.6)),
                    new PointF((float)(cx + 14.9), (float)(cy + 26.7)),
                    new PointF((float)(cx + 10.8), (float)(cy + 17.2)),
                    new PointF((float)(cx + 18.0), (float)(cy + 17.2))
                };
                using (var path = new GraphicsPath())
                {
                    path.AddPolygon(pts);
                    for (int k = 3; k >= 1; k--)
                    {
                        using (var glow = new Pen(Color.FromArgb((int)(46 * vis), 173, 96, 255), 2f + k * 3.6f))
                            g.DrawPath(glow, path);
                    }
                    using (var fill = new SolidBrush(Color.FromArgb((int)(238 * vis), 197, 122, 255)))
                        g.FillPath(fill, path);
                    using (var pen = new Pen(Color.FromArgb((int)(255 * vis), 247, 232, 255), 1.6f))
                        g.DrawPath(pen, path);
                }
            }
            Push(bmp, W, H);
        }
    }

    void Push(Bitmap bmp, int W, int H)
    {
        IntPtr hScreen = GetDC(IntPtr.Zero);
        IntPtr hMem = CreateCompatibleDC(hScreen);
        IntPtr hBmp = bmp.GetHbitmap(Color.FromArgb(0));
        IntPtr old = SelectObject(hMem, hBmp);
        var size = new SIZE { cx = W, cy = H };
        var ptDst = new POINT { x = Left, y = Top };
        var ptSrc = new POINT { x = 0, y = 0 };
        var blend = new BLENDFUNCTION { BlendOp = 0, BlendFlags = 0, SourceConstantAlpha = 255, AlphaFormat = 1 };
        UpdateLayeredWindow(Handle, hScreen, ref ptDst, ref size, hMem, ref ptSrc, 0, ref blend, 2);
        SelectObject(hMem, old);
        DeleteObject(hBmp);
        DeleteDC(hMem);
        ReleaseDC(IntPtr.Zero, hScreen);
    }
}
"@
Add-Type -TypeDefinition $cs -ReferencedAssemblies System.Windows.Forms, System.Drawing

$form = New-Object CipherCuCursor
$null = $form.Handle

$script:startMs = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
$script:lastSeenMs = $script:startMs
$script:shown = $false
$script:cx = -1.0
$script:cy = -1.0
$script:lastSeq = -1
$script:ripples = New-Object System.Collections.ArrayList
$script:vsLeft = [System.Windows.Forms.SystemInformation]::VirtualScreen.Left
$script:vsTop = [System.Windows.Forms.SystemInformation]::VirtualScreen.Top

$timer = New-Object System.Windows.Forms.Timer
$timer.Interval = 33
$timer.Add_Tick({
  $nowMs = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
  $fresh = $false; $tx = 0.0; $ty = 0.0; $act = ''; $seq = -1
  try {
    if (Test-Path -LiteralPath $StateFile) {
      $fs = [System.IO.File]::Open($StateFile, 'Open', 'Read', 'ReadWrite,Delete')
      $sr = New-Object System.IO.StreamReader($fs)
      $txt = $sr.ReadToEnd()
      $sr.Close(); $fs.Close()
      $parts = ($txt.Trim() -split '\s+')
      if ($parts.Length -ge 5) {
        $tx = [double]$parts[0]; $ty = [double]$parts[1]; $act = [string]$parts[2]; $seq = [long]$parts[3]; $at = [long]$parts[4]
        if (($nowMs - $at) -lt 2600) { $fresh = $true }
      }
    }
  } catch {}
  # THE SESSION KEEPS THE CURSOR ALIVE for the whole action sequence. The
  # state file is a heartbeat; the session is the sequence.
  $inSession = $false
  if ($Session) {
    try {
      $sj = Get-Content -LiteralPath $Session -Raw -ErrorAction SilentlyContinue | ConvertFrom-Json
      if ($sj -and $sj.active -eq $true) { $inSession = $true }
    } catch {}
  }
  if ($fresh -or $inSession) {
    if (-not $script:shown) { $form.Show(); $script:shown = $true }
    $script:lastSeenMs = $nowMs
    $lx = $tx - $script:vsLeft
    $ly = $ty - $script:vsTop
    if ($seq -ne $script:lastSeq) {
      if ($act -eq 'click') { [void]$script:ripples.Add(@{ x = $lx; y = $ly; t = $nowMs }) }
      $script:lastSeq = $seq
    }
    if ($script:cx -lt 0) { $script:cx = $lx; $script:cy = $ly }
    $script:cx = $script:cx + ($lx - $script:cx) * 0.35
    $script:cy = $script:cy + ($ly - $script:cy) * 0.35
    $arr = New-Object System.Collections.Generic.List[double]
    for ($i = $script:ripples.Count - 1; $i -ge 0; $i--) {
      $rp = $script:ripples[$i]
      $age = $nowMs - $rp.t
      if ($age -gt 540) { $script:ripples.RemoveAt($i) } else { $arr.Add([double]$rp.x); $arr.Add([double]$rp.y); $arr.Add([double]$age) }
    }
    $el = ($nowMs - $script:startMs) % 1200
    $pulse = 0.8 + 0.2 * (0.5 + 0.5 * [Math]::Sin($el / 1200.0 * 2.0 * [Math]::PI))
    $form.Render($script:cx, $script:cy, $pulse, $arr.ToArray())
  } elseif ($script:shown) {
    $form.Hide(); $script:shown = $false
  }
  if (($nowMs - $script:lastSeenMs) -gt 60000) { $timer.Stop(); $form.Close(); [System.Windows.Forms.Application]::Exit() }
})
$timer.Start()
[System.Windows.Forms.Application]::Run()
if ($PidFile) { try { Remove-Item -LiteralPath $PidFile -ErrorAction SilentlyContinue } catch {} }