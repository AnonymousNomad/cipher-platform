// Cipher Droid — native overlay (WPF).
//
// A small, always-on-top, per-pixel-transparent companion that lives on the
// desktop and never steals focus.
//
// Why native WPF:
//   - a browser window cannot be transparent or reliably always-on-top;
//   - a WPF layered window gives per-pixel alpha, hardware compositing, and
//     WS_EX_NOACTIVATE (no focus steal);
//   - it costs one small process and zero downloads.
//
// The droid is drawn natively: a sensor lens with a liquid core, a soft
// glacial halo, and a fluid aperture that responds to speech. It is NOT the
// control-deck orb — it is a different silhouette on purpose.
//
// It has NO authority. It reads state from the Cipher daemon and posts
// interactions back. It cannot act on the machine.
//
// Build:  csc /nologo /target:winexe /r:PresentationCore.dll /r:PresentationFramework.dll
//         /r:WindowsBase.dll /r:System.Xaml.dll /out:CipherDroid.exe CipherDroid.cs
//
// Run:    CipherDroid.exe --api http://127.0.0.1:8741
//
// Single click  -> open the chat bubble (the daemon shows it)
// Double click  -> open the full control deck
// Drag          -> move the droid; the position is persisted by the daemon
// Right click   -> open the quick menu (native context menu)

using System;
using System.Collections.Generic;
using System.IO;
using System.Net;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Shapes;
using System.Windows.Threading;

// `Path` is ambiguous between System.IO.Path and the WPF shape; the shape is
// what the droid draws, so it wins.
using Path = System.Windows.Shapes.Path;
using IoPath = System.IO.Path;

public static class Native
{
    [DllImport("user32.dll")] public static extern int GetWindowLong(IntPtr hWnd, int nIndex);
    [DllImport("user32.dll")] public static extern int SetWindowLong(IntPtr hWnd, int nIndex, int dwNewLong);
    [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
    [DllImport("user32.dll")] public static extern IntPtr MonitorFromWindow(IntPtr hwnd, int dwFlags);
    [DllImport("user32.dll")] public static extern bool GetMonitorInfo(IntPtr hMonitor, ref MONITORINFO lpmi);
    [DllImport("user32.dll")] public static extern bool GetCursorPos(out POINT pt);
    [DllImport("user32.dll")] public static extern int GetSystemMetrics(int nIndex);

    [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X; public int Y; }
    [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
    [StructLayout(LayoutKind.Sequential)]
    public struct MONITORINFO { public int cbSize; public RECT rcMonitor; public RECT rcWork; public int dwFlags; }

    public const int GWL_EXSTYLE = -20;
    public const int WS_EX_LAYERED = 0x00080000;
    public const int WS_EX_TRANSPARENT = 0x00000020;
    public const int WS_EX_TOOLWINDOW = 0x00000080;
    public const int WS_EX_NOACTIVATE = 0x08000000;
    public const int SM_CXSCREEN = 0;
    public const int SM_CYSCREEN = 1;
}

public class DroidState
{
    public string state = "resting";
    public string mic = "muted";
    public string engine = "offline";
    public string mission;
    public string detail;
    public double voice = 0;
    public bool failed = false;
    public string error;
}

public partial class DroidWindow : Window
{
    public static string Api = "http://127.0.0.1:8741";

    // --- geometry ---------------------------------------------------------
    // The droid's BODY is Size_ across. The WINDOW is larger than the body so
    // that the soft halo can fade to zero alpha INSIDE the window — otherwise
    // the window paints a faint rectangular plate over whatever is behind it,
    // which is exactly what a transparent overlay must not do.
    const double Size_ = 132;          // the droid's body, in DIP
    const double Pad = 42;             // transparent margin around the body
    const double HaloScale = 1.52;     // halo diameter as a multiple of Size_
    string api = "http://127.0.0.1:8741";
    double cx, cy;                     // centre in DIP
    double workLeft, workTop, workRight, workBottom;   // the working area, in DIP

    // --- animation --------------------------------------------------------
    DispatcherTimer clock = new DispatcherTimer();
    DateTime start = DateTime.Now;
    double phase = 0;

    DroidState state = new DroidState();

    // --- drawing ----------------------------------------------------------
    Ellipse halo = new Ellipse();
    Path limbs = new Path();
    Path body = new Path();
    Path headShell = new Path();
    Path chestPanel = new Path();
    Path antenna = new Path();
    Ellipse lensGlow = new Ellipse();
    Ellipse lens = new Ellipse();
    Ellipse antennaTip = new Ellipse();
    Ellipse statusLight = new Ellipse();
    Path aperture = new Path();
    Path ring = new Path();
    TextBlock caption = new TextBlock();
    TextBlock status = new TextBlock();

    RadialGradientBrush haloBrush;
    RadialGradientBrush lensBrush;

    // --- interaction ------------------------------------------------------
    enum DragMode { None, Move, }
    DragMode drag = DragMode.None;
    System.Windows.Point dragStartScreen;
    double dragStartCx, dragStartCy;
    DateTime lastClick = DateTime.MinValue;
    bool movedDuringPress = false;

    public DroidWindow()
    {
        WindowStyle = WindowStyle.None;
        AllowsTransparency = true;
        Background = Brushes.Transparent;
        Topmost = true;
        ShowInTaskbar = false;
        ResizeMode = ResizeMode.NoResize;
        Width = Size_ + Pad * 2;
        Height = Size_ + Pad * 2;
        Title = "Cipher";

        var root = new Canvas();
        Content = root;

        haloBrush = new RadialGradientBrush();
        haloBrush.GradientStops.Add(new GradientStop(Color.FromArgb(0, 127, 212, 230), 0.0));
        haloBrush.GradientStops.Add(new GradientStop(Color.FromArgb(46, 127, 212, 230), 0.45));
        haloBrush.GradientStops.Add(new GradientStop(Color.FromArgb(0, 127, 212, 230), 1.0));
        halo.Fill = haloBrush;
        halo.Width = Size_ * HaloScale;
        halo.Height = Size_ * HaloScale;
        halo.Opacity = 0.24;
        root.Children.Add(halo);

        // A compact field-service droid silhouette. The head, torso, joints,
        // legs, antenna, and chest plate are separate so this reads as a
        // physical machine rather than a floating chat orb.
        limbs.Fill = new LinearGradientBrush(
            Color.FromArgb(230, 23, 48, 61), Color.FromArgb(235, 56, 91, 103), 90);
        limbs.Stroke = new SolidColorBrush(Color.FromArgb(190, 148, 194, 204));
        limbs.StrokeThickness = 1.0;
        root.Children.Add(limbs);

        body.Fill = new LinearGradientBrush(
            Color.FromArgb(238, 11, 34, 50), Color.FromArgb(245, 30, 70, 87), 90);
        body.Stroke = new SolidColorBrush(Color.FromArgb(120, 169, 236, 247));
        body.StrokeThickness = 1.2;
        root.Children.Add(body);

        chestPanel.Fill = new LinearGradientBrush(
            Color.FromArgb(235, 8, 24, 37), Color.FromArgb(230, 20, 53, 66), 90);
        chestPanel.Stroke = new SolidColorBrush(Color.FromArgb(125, 154, 207, 218));
        chestPanel.StrokeThickness = 0.8;
        root.Children.Add(chestPanel);

        headShell.Fill = new LinearGradientBrush(
            Color.FromArgb(242, 34, 67, 80), Color.FromArgb(242, 13, 37, 53), 90);
        headShell.Stroke = new SolidColorBrush(Color.FromArgb(220, 171, 215, 223));
        headShell.StrokeThickness = 1.25;
        root.Children.Add(headShell);

        antenna.Stroke = new SolidColorBrush(Color.FromArgb(210, 177, 218, 226));
        antenna.StrokeThickness = 2.0;
        antenna.StrokeStartLineCap = PenLineCap.Round;
        antenna.StrokeEndLineCap = PenLineCap.Round;
        root.Children.Add(antenna);
        antennaTip.Fill = new SolidColorBrush(Color.FromArgb(220, 126, 220, 235));
        antennaTip.Stroke = new SolidColorBrush(Color.FromArgb(190, 206, 245, 249));
        antennaTip.StrokeThickness = 0.8;
        root.Children.Add(antennaTip);

        lensBrush = new RadialGradientBrush();
        lensBrush.GradientStops.Add(new GradientStop(Color.FromArgb(0, 200, 245, 255), 0.0));
        lensBrush.GradientStops.Add(new GradientStop(Color.FromArgb(190, 120, 220, 240), 0.55));
        lensBrush.GradientStops.Add(new GradientStop(Color.FromArgb(40, 60, 150, 180), 1.0));
        lens.Fill = lensBrush;
        lens.Stroke = new SolidColorBrush(Color.FromArgb(230, 216, 249, 251));
        lens.StrokeThickness = 1.0;
        root.Children.Add(lens);

        lensGlow.Fill = new RadialGradientBrush(
            Color.FromArgb(140, 220, 250, 255),
            Color.FromArgb(0, 220, 250, 255));
        root.Children.Add(lensGlow);

        ring.Stroke = new SolidColorBrush(Color.FromArgb(90, 169, 236, 247));
        ring.StrokeThickness = 1.6;
        root.Children.Add(ring);

        statusLight.Fill = new SolidColorBrush(Color.FromArgb(220, 110, 226, 202));
        statusLight.Stroke = new SolidColorBrush(Color.FromArgb(130, 214, 250, 240));
        statusLight.StrokeThickness = 0.7;
        root.Children.Add(statusLight);

        aperture.Stroke = new SolidColorBrush(Color.FromArgb(210, 200, 245, 255));
        aperture.StrokeThickness = 2.0;
        aperture.StrokeLineJoin = PenLineJoin.Round;
        root.Children.Add(aperture);

        caption.Text = "CIPHER";
        caption.Foreground = new SolidColorBrush(Color.FromArgb(200, 214, 240, 248));
        caption.FontFamily = new FontFamily("Segoe UI");
        caption.FontSize = 8.5;
        caption.FontWeight = FontWeights.Light;
        caption.Opacity = 0.0;
        root.Children.Add(caption);

        status.Text = "";
        status.Foreground = new SolidColorBrush(Color.FromArgb(170, 160, 205, 220));
        status.FontFamily = new FontFamily("Segoe UI");
        status.FontSize = 8;
        status.Opacity = 0.0;
        root.Children.Add(status);

        Loaded += OnLoaded;
        clock.Interval = TimeSpan.FromMilliseconds(33);
        clock.Tick += (s, e) => { phase += clock.Interval.TotalSeconds; Draw(); };
    }

    // ---------------------------------------------------------------- setup
    void OnLoaded(object sender, RoutedEventArgs e)
    {
        api = Api;
        var hwnd = new WindowInteropHelper(this).Handle;
        int ex = Native.GetWindowLong(hwnd, Native.GWL_EXSTYLE);
        ex |= Native.WS_EX_LAYERED | Native.WS_EX_TOOLWINDOW | Native.WS_EX_NOACTIVATE;
        Native.SetWindowLong(hwnd, Native.GWL_EXSTYLE, ex);

        // Place the droid at the bottom-right of the working area by default.
        var mi = new Native.MONITORINFO();
        mi.cbSize = Marshal.SizeOf(mi);
        IntPtr mon = Native.MonitorFromWindow(hwnd, 2 /*MONITOR_DEFAULTTONEAREST*/);
        Native.GetMonitorInfo(mon, ref mi);
        workLeft = mi.rcWork.Left; workTop = mi.rcWork.Top;
        workRight = mi.rcWork.Right; workBottom = mi.rcWork.Bottom;

        LoadPosition();

        clock.Start();
        new Thread(PollLoop) { IsBackground = true }.Start();
    }

    double dipScale = 1.0;
    void LoadPosition()
    {
        string path = IoPath.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "cipher", "droid-position.json");
        try
        {
            if (File.Exists(path))
            {
                string raw = File.ReadAllText(path).Trim();
                var parts = raw.Split(',');
                if (parts.Length == 2)
                {
                    double x, y;
                    if (double.TryParse(parts[0], out x) && double.TryParse(parts[1], out y))
                    {
                        // The position is stored RELATIVE to the work area so it
                        // survives a monitor change; it must be converted back
                        // to an absolute origin here.
                        cx = workLeft + x;
                        cy = workTop + y;
                        ApplyPosition();
                        return;
                    }
                }
            }
        }
        catch { /* fall through to the default */ }
        cx = workRight - Size_ - 24;
        cy = workBottom - Size_ - 24;
        ApplyPosition();
    }

    void SavePosition()
    {
        try
        {
            string dir = IoPath.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "cipher");
            Directory.CreateDirectory(dir);
            File.WriteAllText(IoPath.Combine(dir, "droid-position.json"),
                ((int)(cx - workLeft)).ToString() + "," + ((int)(cy - workTop)).ToString());
        }
        catch { /* position is a convenience, not a requirement */ }
    }

    void ApplyPosition()
    {
        Left = cx - Width / 2;
        Top = cy - Height / 2;
    }

    // ------------------------------------------------------------- painting
    // The droid's visual vocabulary:
    //   a small service droid with a sensor eye and quiet state lighting.
    void Draw()
    {
        double t = (DateTime.Now - start).TotalSeconds;
        string s = state.state;
        double glow, coreR, apOpen, apAmp, ringAlpha, haloOp, lensHue;

        switch (s)
        {
            case "listening":
                glow = 0.95; coreR = 0.30; apOpen = 0.35; apAmp = 0.55; ringAlpha = 0.55; haloOp = 0.85; lensHue = 189; break;
            case "heard":
                glow = 1.00; coreR = 0.36; apOpen = 0.18; apAmp = 0.30; ringAlpha = 0.95; haloOp = 1.00; lensHue = 186; break;
            case "thinking":
                glow = 0.80; coreR = 0.27; apOpen = 0.14; apAmp = 0.32; ringAlpha = 0.40; haloOp = 0.70; lensHue = 196; break;
            case "speaking":
                glow = 1.00; coreR = 0.32; apOpen = 0.55 + state.voice * 0.45; apAmp = 0.60 + state.voice * 0.8; ringAlpha = 0.35; haloOp = 0.95; lensHue = 186; break;
            case "working":
                glow = 0.82; coreR = 0.26; apOpen = 0.12; apAmp = 0.24; ringAlpha = 0.85; haloOp = 0.75; lensHue = 197; break;
            case "success":
                glow = 0.88; coreR = 0.30; apOpen = 0.30; apAmp = 0.40; ringAlpha = 0.50; haloOp = 0.80; lensHue = 172; break;
            case "blocked":
                glow = 0.50; coreR = 0.22; apOpen = 0.26; apAmp = 0.30; ringAlpha = 0.20; haloOp = 0.45; lensHue = 22; break;
            case "sleeping":
                glow = 0.26; coreR = 0.16; apOpen = 0.02; apAmp = 0.10; ringAlpha = 0.10; haloOp = 0.28; lensHue = 205; break;
            default: // resting
                glow = 0.58; coreR = 0.24; apOpen = 0.06; apAmp = 0.18; ringAlpha = 0.16; haloOp = 0.55; lensHue = 194; break;
        }

        // Slow idle breath, faster when busy.
        double rate = (s == "resting" || s == "sleeping") ? 0.5 : 1.6;
        double breath = 1.0 + 0.035 * Math.Sin(t * rate * Math.PI * 2);

        // The droid is centred in the WINDOW; the window is bigger than the
        // body so the subtle halo can fade out without painting a plate.
        double c = Width / 2;
        double unit = Size_ / 132.0;
        Func<double, double, Point> At = delegate(double x, double y)
        {
            return new Point(c + x * unit * breath, c + y * unit * breath);
        };

        halo.Opacity = haloOp;
        halo.SetValue(Canvas.LeftProperty, c - halo.Width / 2);
        halo.SetValue(Canvas.TopProperty, c - halo.Height / 2);

        // Legs, feet and articulated side arms form the lower chassis.
        var limbGeometry = new GeometryGroup();
        limbGeometry.Children.Add(Polygon(At(-18, 24), At(-7, 25), At(-8, 45), At(-17, 45)));
        limbGeometry.Children.Add(Polygon(At(7, 25), At(18, 24), At(17, 45), At(8, 45)));
        limbGeometry.Children.Add(Polygon(At(-23, 43), At(-6, 43), At(-4, 51), At(-25, 51)));
        limbGeometry.Children.Add(Polygon(At(6, 43), At(23, 43), At(25, 51), At(4, 51)));
        limbGeometry.Children.Add(Polygon(At(-29, -16), At(-37, -11), At(-39, 9), At(-31, 13), At(-26, 4)));
        limbGeometry.Children.Add(Polygon(At(29, -16), At(37, -11), At(39, 9), At(31, 13), At(26, 4)));
        limbGeometry.Children.Add(Polygon(At(-42, 5), At(-36, 6), At(-34, 12), At(-39, 15)));
        limbGeometry.Children.Add(Polygon(At(36, 6), At(42, 5), At(39, 15), At(34, 12)));
        limbs.Data = limbGeometry;

        // Tapered, repairable torso with a protected chest panel.
        body.Data = Polygon(
            At(-27, -23), At(-32, -13), At(-30, 10), At(-24, 28),
            At(-15, 34), At(15, 34), At(24, 28), At(30, 10), At(32, -13), At(27, -23));
        var panel = new PathGeometry();
        var panelFigure = new PathFigure { StartPoint = At(-18, -12), IsClosed = true, IsFilled = true };
        panelFigure.Segments.Add(new LineSegment(At(18, -12), true));
        panelFigure.Segments.Add(new LineSegment(At(16, 17), true));
        panelFigure.Segments.Add(new LineSegment(At(-16, 17), true));
        panel.Figures.Add(panelFigure);
        chestPanel.Data = panel;

        // Raised domed head, single optical sensor, and short service antenna.
        headShell.Data = Polygon(
            At(-23, -36), At(-21, -47), At(-14, -54), At(-5, -57),
            At(5, -57), At(14, -54), At(21, -47), At(23, -36),
            At(19, -26), At(-19, -26));
        var antennaGeometry = new PathGeometry();
        var antennaFigure = new PathFigure { StartPoint = At(14, -52), IsClosed = false, IsFilled = false };
        antennaFigure.Segments.Add(new LineSegment(At(18, -65), true));
        antennaGeometry.Figures.Add(antennaFigure);
        antenna.Data = antennaGeometry;
        double tip = 4.2 * unit;
        antennaTip.Width = antennaTip.Height = tip * 2;
        antennaTip.SetValue(Canvas.LeftProperty, At(18, -65).X - tip);
        antennaTip.SetValue(Canvas.TopProperty, At(18, -65).Y - tip);

        double eyeX = c;
        double eyeY = c - 41 * unit * breath;
        double eyeW = 17 * unit * breath, eyeH = 12 * unit * breath;
        lens.Opacity = 0.96;
        lens.Width = eyeW; lens.Height = eyeH;
        lens.SetValue(Canvas.LeftProperty, eyeX - eyeW / 2);
        lens.SetValue(Canvas.TopProperty, eyeY - eyeH / 2);
        lensBrush.GradientStops[1].Color = Color.FromArgb((byte)(120 + 120 * glow), (byte)(200 + 40 * glow), 240, 255);
        // The center is a real sensor lens now, not the transparent core of
        // the former orb. Keep it bright enough to remain legible on light
        // wallpapers as well as dark ones.
        lensBrush.GradientStops[0].Color = Color.FromArgb((byte)(220 * glow), 230, 252, 255);

        double gr = Size_ * (0.045 + 0.025 * coreR) * (1 + 0.10 * Math.Sin(t * 2.1));
        lensGlow.Width = gr * 2.4; lensGlow.Height = gr * 2.4;
        lensGlow.SetValue(Canvas.LeftProperty, eyeX - gr * 1.2);
        lensGlow.SetValue(Canvas.TopProperty, eyeY - gr * 1.2);
        lensGlow.Opacity = 0.35 + 0.5 * glow;

        // A compact scan arc around the eye; no orbiting orb or full-body ring.
        double rr = 13 * unit * breath;
        double sweep = 0.7 + 1.0 * (s == "working" ? 1 : 0.25);
        double ang = t * (s == "thinking" ? 2.4 : 0.65);
        var seg = new PathGeometry();
        var fig = new PathFigure { IsClosed = false, IsFilled = false };
        bool first = true;
        int steps = 40;
        for (int i = 0; i <= steps; i++)
        {
            double a = ang + sweep * i / steps;
            double x = eyeX + Math.Cos(a) * rr, y = eyeY + Math.Sin(a) * rr;
            if (first) { fig.StartPoint = new Point(x, y); first = false; }
            else fig.Segments.Add(new LineSegment(new Point(x, y), true));
        }
        seg.Figures.Add(fig);
        ring.Data = seg;
        ring.Stroke = new SolidColorBrush(Color.FromArgb((byte)(220 * ringAlpha), 169, 236, 247));

        // Three fixed service-grille slots replace the old liquid mouth effect.
        var grille = new PathGeometry();
        for (int i = 0; i < 3; i++)
        {
            var slot = new PathFigure { StartPoint = At(-7, 5 + i * 4), IsClosed = false, IsFilled = false };
            slot.Segments.Add(new LineSegment(At(7, 5 + i * 4), true));
            grille.Figures.Add(slot);
        }
        aperture.Data = grille;
        aperture.Fill = null;
        aperture.Stroke = new SolidColorBrush(Color.FromArgb(150, 170, 213, 220));
        aperture.StrokeThickness = 1.2;
        aperture.StrokeStartLineCap = PenLineCap.Round;
        aperture.StrokeEndLineCap = PenLineCap.Round;

        statusLight.Width = statusLight.Height = 5.5 * unit;
        statusLight.SetValue(Canvas.LeftProperty, c - statusLight.Width / 2);
        statusLight.SetValue(Canvas.TopProperty, c + 22 * unit * breath);
        statusLight.Fill = new SolidColorBrush(s == "blocked"
            ? Color.FromArgb(230, 246, 164, 93)
            : s == "success" ? Color.FromArgb(230, 111, 228, 174) : Color.FromArgb(220, 110, 226, 202));
        statusLight.Opacity = s == "sleeping" ? 0.35 : 0.9;

        // Caption: only shown while there is something to say.
        bool showStatus = !string.IsNullOrEmpty(state.detail) || s == "blocked" || s == "speaking";
        caption.Opacity = showStatus ? 0.85 : 0.0;
        status.Opacity = showStatus ? 0.7 : 0.0;
        caption.Text = s.ToUpperInvariant();
        status.Text = state.detail ?? "";
        double capW = 150;
        caption.Measure(new Size(capW, 20));
        caption.SetValue(Canvas.LeftProperty, c - caption.DesiredSize.Width / 2);
        caption.SetValue(Canvas.TopProperty, c + Size_ * 0.47 - 2);
        status.Measure(new Size(capW, 20));
        status.SetValue(Canvas.LeftProperty, c - status.DesiredSize.Width / 2);
        status.SetValue(Canvas.TopProperty, c + Size_ * 0.47 + 12);
    }

    static PathGeometry Polygon(params Point[] points)
    {
        var geometry = new PathGeometry();
        if (points == null || points.Length < 3) return geometry;
        var figure = new PathFigure { StartPoint = points[0], IsClosed = true, IsFilled = true };
        for (int i = 1; i < points.Length; i++) figure.Segments.Add(new LineSegment(points[i], true));
        geometry.Figures.Add(figure);
        return geometry;
    }

    // ----------------------------------------------------------------- poll
    void PollLoop()
    {
        while (true)
        {
            try
            {
                var req = (HttpWebRequest)WebRequest.Create(api + "/api/droid/state");
                req.Method = "GET";
                req.Timeout = 2500;
                req.ReadWriteTimeout = 2500;
                using (var resp = (HttpWebResponse)req.GetResponse())
                using (var sr = new StreamReader(resp.GetResponseStream(), Encoding.UTF8))
                {
                    string body = sr.ReadToEnd();
                    var st = ParseState(body);
                    Dispatcher.Invoke(new Action(() => { state = st; }));
                }
            }
            catch (Exception ex)
            {
                var st = new DroidState();
                st.failed = true;
                st.error = ex.Message;
                st.state = "sleeping";
                Dispatcher.Invoke(new Action(() => { state = st; }));
            }
            Thread.Sleep(400);
        }
    }

    // A deliberately small JSON reader: the droid only needs a handful of
    // flat fields, and pulling in a parser for that would be silly.
    static DroidState ParseState(string json)
    {
        var st = new DroidState();
        string Pick(string key)
        {
            string needle = "\"" + key + "\"";
            int i = json.IndexOf(needle, StringComparison.Ordinal);
            if (i < 0) return null;
            int c = json.IndexOf(':', i + needle.Length);
            if (c < 0) return null;
            int q1 = json.IndexOf('"', c);
            if (q1 < 0) return null;
            int q2 = json.IndexOf('"', q1 + 1);
            if (q2 < 0) return null;
            return json.Substring(q1 + 1, q2 - q1 - 1);
        }
        st.state = Pick("state") ?? "resting";
        st.mic = Pick("mic") ?? "muted";
        st.engine = Pick("engine") ?? "offline";
        st.mission = Pick("mission");
        st.detail = Pick("detail");
        string v = Pick("voice_level");
        double d;
        if (v != null && double.TryParse(v, System.Globalization.NumberStyles.Float,
            System.Globalization.CultureInfo.InvariantCulture, out d)) st.voice = d;
        return st;
    }

    void Post(string path)
    {
        try
        {
            var req = (HttpWebRequest)WebRequest.Create(api + path);
            req.Method = "POST";
            req.ContentLength = 0;
            req.Timeout = 2000;
            using (var resp = (HttpWebResponse)req.GetResponse()) { }
        }
        catch { /* the droid is a view; a failed action post is not fatal */ }
    }

    // ----------------------------------------------------------- interaction
    protected override void OnMouseDown(MouseButtonEventArgs e)
    {
        base.OnMouseDown(e);
        if (e.ChangedButton == MouseButton.Right)
        {
            ShowQuickMenu();
            return;
        }
        drag = DragMode.Move;
        movedDuringPress = false;
        dragStartScreen = PointToScreen(e.GetPosition(this));
        dragStartCx = cx; dragStartCy = cy;
        CaptureMouse();
    }

    protected override void OnMouseMove(MouseEventArgs e)
    {
        base.OnMouseMove(e);
        if (drag == DragMode.Move && e.LeftButton == MouseButtonState.Pressed)
        {
            var now = PointToScreen(e.GetPosition(this));
            double dx = now.X - dragStartScreen.X;
            double dy = now.Y - dragStartScreen.Y;
            // Use the system drag threshold (SM_CXDRAG/SM_CYDRAG, default 4px)
            // rather than a tight 3px: touchpad jitter during a deliberate
            // click must not reclassify the click as a move.
            double dragPx = Math.Max(
                SystemParameters.MinimumHorizontalDragDistance,
                SystemParameters.MinimumVerticalDragDistance);
            if (Math.Abs(dx) > dragPx || Math.Abs(dy) > dragPx) movedDuringPress = true;
            cx = dragStartCx + dx;
            cy = dragStartCy + dy;
            ApplyPosition();
        }
    }

    protected override void OnMouseUp(MouseButtonEventArgs e)
    {
        base.OnMouseUp(e);
        if (drag == DragMode.Move)
        {
            drag = DragMode.None;
            ReleaseMouseCapture();
            if (movedDuringPress)
            {
                SavePosition();
                Post("/api/droid/action?action=move");
                return;
            }
            // A click, not a drag.
            var now = DateTime.Now;
            if ((now - lastClick).TotalMilliseconds < 350)
            {
                lastClick = DateTime.MinValue;
                Post("/api/droid/action?action=deck");     // double click -> full deck
            }
            else
            {
                lastClick = now;
                // The single-tap bubble is delayed briefly so a double tap is
                // not preceded by a bubble flash.
                var timer = new DispatcherTimer();
                timer.Interval = TimeSpan.FromMilliseconds(320);
                timer.Tick += (s, args) => { timer.Stop(); Post("/api/droid/action?action=bubble"); };
                timer.Start();
            }
        }
    }

    void ShowQuickMenu()
    {
        var menu = new ContextMenu();
        menu.Background = new SolidColorBrush(Color.FromArgb(235, 10, 32, 51));
        menu.Foreground = Brushes.White;
        menu.BorderBrush = new SolidColorBrush(Color.FromArgb(120, 127, 212, 230));
        AddMenu(menu, "Open Cipher", () => Post("/api/droid/action?action=deck"));
        AddMenu(menu, "Chat bubble", () => Post("/api/droid/action?action=bubble"));
        AddMenu(menu, state.mic == "muted" ? "Enable microphone" : "Mute microphone",
            () => Post("/api/droid/action?action=" + (state.mic == "muted" ? "mic_on" : "mic_off")));
        AddMenu(menu, "Pause work", () => Post("/api/droid/action?action=pause"));
        AddMenu(menu, "Hide droid", () => Dispatcher.Invoke(new Action(() => Hide())));
        menu.IsOpen = true;
    }

    void AddMenu(ContextMenu menu, string label, Action action)
    {
        var mi = new MenuItem();
        mi.Header = label;
        mi.Foreground = Brushes.White;
        mi.FontFamily = new FontFamily("Segoe UI");
        mi.FontSize = 12;
        mi.Click += (s, e) => { action(); };
        menu.Items.Add(mi);
    }
}

public class Program
{
    [STAThread]
    public static void Main(string[] args)
    {
        string api = "http://127.0.0.1:8741";
        for (int i = 0; i < args.Length - 1; i++)
            if (args[i] == "--api") api = args[i + 1];

        var app = new Application();
        app.ShutdownMode = ShutdownMode.OnExplicitShutdown;
        DroidWindow.Api = api;
        var win = new DroidWindow();
        win.Show();
        app.Run();
    }
}
