param([string]$Signal = '', [string]$PidFile = '', [string]$Session = '')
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
using System.Drawing.Text;
using System.Windows.Forms;
using System.Runtime.InteropServices;

public sealed class CipherCuEdge : Form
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

    public CipherCuEdge()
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
        get
        {
            var cp = base.CreateParams;
            cp.ExStyle |= 0x80000 | 0x20 | 0x80 | 0x08000000;
            return cp;
        }
    }

    protected override void OnPaintBackground(PaintEventArgs e) { }
    protected override void OnPaint(PaintEventArgs e) { }

    public void Render(double pulse)
    {
        int W = Width, H = Height;
        if (W <= 0 || H <= 0) return;
        using (var bmp = new Bitmap(W, H, PixelFormat.Format32bppArgb))
        {
            using (var g = Graphics.FromImage(bmp))
            {
                g.Clear(Color.Transparent);
                g.SmoothingMode = SmoothingMode.AntiAlias;
                Color hot = Color.FromArgb(255, 255, 46, 168);
                int core = 4;
                using (var b = new SolidBrush(Color.FromArgb((int)(255 * pulse), hot)))
                {
                    g.FillRectangle(b, 0, 0, W, core);
                    g.FillRectangle(b, 0, H - core, W, core);
                    g.FillRectangle(b, 0, 0, core, H);
                    g.FillRectangle(b, W - core, 0, core, H);
                }
                int glow = 30;
                for (int i = core; i < core + glow; i++)
                {
                    double t = 1.0 - (double)(i - core) / glow;
                    int a = (int)Math.Round(150 * t * t * pulse);
                    if (a <= 0) continue;
                    using (var b = new SolidBrush(Color.FromArgb(a, hot)))
                    {
                        g.FillRectangle(b, i, i, W - 2 * i, 1);
                        g.FillRectangle(b, i, H - i - 1, W - 2 * i, 1);
                        g.FillRectangle(b, i, i, 1, H - 2 * i);
                        g.FillRectangle(b, W - i - 1, i, 1, H - 2 * i);
                    }
                }
                g.TextRenderingHint = TextRenderingHint.AntiAlias;
                using (var f = new Font("Segoe UI", 12f, FontStyle.Bold))
                {
                    const string label = "Cipher is using your computer";
                    var sz = g.MeasureString(label, f);
                    int bw = (int)Math.Ceiling(sz.Width) + 48, bh = 46;
                    int bx = (W - bw) / 2, by = 18;
                    using (var path = Rounded(bx, by, bw, bh, 14))
                    using (var fill = new SolidBrush(Color.FromArgb((int)(235 * Math.Min(1.0, pulse + 0.25)), 34, 8, 40)))
                    using (var pen = new Pen(Color.FromArgb((int)(255 * pulse), hot), 2f))
                    {
                        g.FillPath(fill, path);
                        g.DrawPath(pen, path);
                    }
                    using (var tb = new SolidBrush(Color.FromArgb(255, 246, 255)))
                        g.DrawString(label, f, tb, new PointF(bx + (bw - sz.Width) / 2f, by + (bh - sz.Height) / 2f));
                }
            }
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

    static GraphicsPath Rounded(int x, int y, int w, int h, int r)
    {
        var path = new GraphicsPath();
        path.AddArc(x, y, r * 2, r * 2, 180, 90);
        path.AddArc(x + w - r * 2, y, r * 2, r * 2, 270, 90);
        path.AddArc(x + w - r * 2, y + h - r * 2, r * 2, r * 2, 0, 90);
        path.AddArc(x, y + h - r * 2, r * 2, r * 2, 90, 90);
        path.CloseFigure();
        return path;
    }
}
"@
Add-Type -TypeDefinition $cs -ReferencedAssemblies System.Windows.Forms, System.Drawing

$form = New-Object CipherCuEdge
$null = $form.Handle

$script:started = [DateTime]::UtcNow
$script:lastSeen = [DateTime]::UtcNow
$script:shown = $false

$timer = New-Object System.Windows.Forms.Timer
$timer.Interval = 40
$timer.Add_Tick({
  $now = [DateTime]::UtcNow
  $fresh = $false
  try {
    $fi = Get-Item -LiteralPath $Signal -ErrorAction SilentlyContinue
    if ($fi -and (($now - $fi.LastWriteTimeUtc).TotalMilliseconds -lt 2600)) { $fresh = $true; $script:lastSeen = $now }
  } catch {}
  # THE SESSION IS THE AUTHORITY ON VISIBILITY. The signal is only a
  # heartbeat; the glow belongs to the whole action sequence, so it stays up
  # between two actions instead of blinking out after 2.6 s.
  $inSession = $false
  if ($Session) {
    try {
      $sj = Get-Content -LiteralPath $Session -Raw -ErrorAction SilentlyContinue | ConvertFrom-Json
      if ($sj -and $sj.active -eq $true) { $inSession = $true }
    } catch {}
  }
  if ($fresh -or $inSession) {
    if ($fresh) { $script:lastSeen = $now }
    if (-not $script:shown) { $form.Show(); $script:shown = $true }
    $el = ($now - $script:started).TotalMilliseconds
    $p = 0.4 + 0.6 * (0.5 - 0.5 * [Math]::Cos($el / 2400.0 * 2.0 * [Math]::PI))
    $form.Render($p)
  } elseif ($script:shown) {
    $form.Hide()
    $script:shown = $false
  }
  if (($now - $script:lastSeen).TotalSeconds -gt 60) { $timer.Stop(); $form.Close(); [System.Windows.Forms.Application]::Exit() }
})
$timer.Start()
[System.Windows.Forms.Application]::Run()
if ($PidFile) { try { Remove-Item -LiteralPath $PidFile -ErrorAction SilentlyContinue } catch {} }
