using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net.Http;
using System.Text;
using System.Text.Json;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace CipherDesktop;

internal sealed class MainForm : Form
{
    private readonly CipherSettings _settings;
    private readonly HttpClient _http = new() { Timeout = TimeSpan.FromSeconds(4) };
    private readonly WebView2 _web = new();
    private readonly Panel _overlay = new();
    private readonly Label _overlayTitle = new();
    private readonly Label _overlayDetail = new();
    private readonly Button _retry = new();
    private readonly FlowLayoutPanel _overlayBox = new();
    private readonly StatusStrip _status = new();
    private readonly ToolStripStatusLabel _backendLabel = new("Backend: starting");
    private readonly ToolStripStatusLabel _modelLabel = new("Model: starting");
    private readonly ToolStripStatusLabel _versionLabel = new();
    // WORK SURFACE (Covert Coder integration): navigation chrome + lifecycle.
    // Cipher never launches the IDE window on startup; the WORK control is the
    // explicit operator action (probe -> navigate, or headless boot first).
    private readonly ToolStrip _nav = new();
    private readonly ToolStripButton _chatNav = new("CHAT");
    private readonly ToolStripButton _workNav = new("WORK");
    private bool _workBusy;
    private const string WorkbenchUrl = "http://127.0.0.1:4173/";
    private readonly NotifyIcon _tray = new();
    private readonly System.Windows.Forms.Timer _poll = new() { Interval = 4000 };
    private readonly object _logLock = new();

    private Process? _backend;
    private bool _allowClose;
    private bool _webReady;
    private bool _navigated;
    private bool _initializing;
    private bool _polling;
    private bool _trayHintShown;
    private bool _restoring = true;
    private DateTime _suppressMinimizeUntil = DateTime.UtcNow.AddSeconds(5);
    private bool? _wasReady;
    // Set when the startup wait expired and the retry overlay is up; the
    // monitor loop self-heals from it when the service becomes reachable.
    private bool _awaitingRetry;

    public MainForm()
    {
        _settings = CipherSettings.Load();
        BindOperatorCredential();

        Text = "Cipher";
        StartPosition = FormStartPosition.CenterScreen;
        MinimumSize = new Size(900, 640);
        Size = new Size(1240, 840);
        BackColor = Color.FromArgb(5, 13, 24);

        try { Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); }
        catch { /* system default */ }

        BuildOverlay();
        BuildStatus();
        BuildTray();
        BuildRoot();

        _poll.Tick += async (_, _) => await PollAsync();
        _poll.Start();
        Shown += async (_, _) => await InitializeAsync();
        Resize += OnResize;
        FormClosing += OnClosing;
        Application.ThreadException += (_, e) => AppendLog("thread-ex", e.Exception.ToString());
        AppDomain.CurrentDomain.UnhandledException += (_, e) =>
            AppendLog("app-ex", e.ExceptionObject?.ToString() ?? "unknown");
        AppendLog("life", $"MainForm constructed closeToTray={_settings.CloseToTray} minimizeToTray={_settings.MinimizeToTray} backend={_settings.BackendUrl} home={_settings.CipherHome}");
    }

    protected override void OnShown(EventArgs e)
    {
        base.OnShown(e);
        _restoring = true;
        try
        {
            // A GUI process launched from a hidden automation host can inherit
            // a minimized show state. First launch must still be a real,
            // visible application window.
            if (WindowState != FormWindowState.Normal) WindowState = FormWindowState.Normal;
            PerformLayout();
            if (_web.CoreWebView2 != null) _web.Invalidate();
            _suppressMinimizeUntil = DateTime.UtcNow.AddSeconds(5);
        }
        finally
        {
            _restoring = false;
        }
    }

    private async Task LogDomStateAsync(CoreWebView2 core)
    {
        try
        {
            await Task.Delay(2500);
            const string expression = "JSON.stringify({" +
                "ready:document.readyState,title:document.title," +
                "text:(document.body&&document.body.innerText||'').slice(0,300)," +
                "chamber:!!document.getElementById('chamber')," +
                "chamberDisplay:document.getElementById('chamber')?getComputedStyle(document.getElementById('chamber')).display:null," +
                "chamberOpacity:document.getElementById('chamber')?getComputedStyle(document.getElementById('chamber')).opacity:null," +
                "modal:!!document.getElementById('commission')," +
                "modalHidden:document.getElementById('commission')?document.getElementById('commission').hidden:null," +
                "modalDisplay:document.getElementById('commission')?getComputedStyle(document.getElementById('commission')).display:null," +
                "bodyBg:getComputedStyle(document.body).backgroundColor," +
                "innerW:window.innerWidth,innerH:window.innerHeight," +
                "scrollW:document.documentElement.scrollWidth,scrollH:document.documentElement.scrollHeight," +
                "scripts:[...document.scripts].map(s=>s.src)});";
            var request = JsonSerializer.Serialize(new { expression, returnByValue = true });
            var result = await core.CallDevToolsProtocolMethodAsync("Runtime.evaluate", request);
            AppendLog("dom", result);
        }
        catch (Exception ex)
        {
            AppendLog("dom-error", ex.Message);
        }
    }

    private void BuildRoot()
    {
        var root = new TableLayoutPanel { Dock = DockStyle.Fill, ColumnCount = 1, RowCount = 3 };
        root.RowStyles.Add(new RowStyle(SizeType.AutoSize));
        root.RowStyles.Add(new RowStyle(SizeType.Percent, 100));
        root.RowStyles.Add(new RowStyle(SizeType.AutoSize));

        BuildNav();

        var content = new Panel { Dock = DockStyle.Fill, BackColor = Color.FromArgb(5, 13, 24) };
        _web.Dock = DockStyle.Fill;
        _web.Visible = false;
        content.Controls.Add(_web);
        _overlay.Dock = DockStyle.Fill;
        content.Controls.Add(_overlay);
        _overlay.BringToFront();

        root.Controls.Add(_nav, 0, 0);
        root.Controls.Add(content, 0, 1);
        root.Controls.Add(_status, 0, 2);
        Controls.Add(root);
    }

    private void BuildNav()
    {
        _nav.Dock = DockStyle.Top;
        _nav.GripStyle = ToolStripGripStyle.Hidden;
        _nav.BackColor = Color.FromArgb(8, 20, 32);
        _nav.ForeColor = Color.FromArgb(190, 220, 230);
        _nav.Padding = new Padding(6, 3, 6, 3);

        void Style(ToolStripButton b, string subtitle)
        {
            b.Text = b.Name + "   " + subtitle;
            b.Font = new Font("Segoe UI", 9F, FontStyle.Bold);
            b.ForeColor = Color.FromArgb(140, 165, 180);
            b.Margin = new Padding(2, 1, 10, 1);
            b.DisplayStyle = ToolStripItemDisplayStyle.Text;
        }
        _chatNav.Name = "CHAT";
        Style(_chatNav, "Cipher");
        _chatNav.Click += (_, _) => NavigateTo(Url("/"));
        _workNav.Name = "WORK";
        Style(_workNav, "Covert Coder IDE");
        _workNav.Click += async (_, _) => await WorkClickAsync();
        _nav.Items.Add(_chatNav);
        _nav.Items.Add(_workNav);
        HighlightNav("chat");
    }

    private void HighlightNav(string which)
    {
        _chatNav.ForeColor = which == "chat" ? Color.FromArgb(169, 236, 247) : Color.FromArgb(140, 165, 180);
        _workNav.ForeColor = which == "work" ? Color.FromArgb(220, 180, 254) : Color.FromArgb(140, 165, 180);
    }

    private void NavigateTo(string url)
    {
        if (!_webReady) return;
        _web.Source = new Uri(url);
        _navigated = true;
        HighlightNav(url == WorkbenchUrl ? "work" : "chat");
    }

    private async Task<bool> WorkbenchUpAsync()
    {
        try
        {
            using var request = new HttpRequestMessage(HttpMethod.Get, WorkbenchUrl);
            using var cts = new CancellationTokenSource(TimeSpan.FromSeconds(2));
            using var response = await _http.SendAsync(request, cts.Token);
            return (int)response.StatusCode >= 200;
        }
        catch { return false; }
    }

    private void SpawnWorkbench()
    {
        // Headless boot: the service stack only (no vite rebuild; existing
        // dist is served). The window never appears. Covert's own watchdog
        // tears the stack down when this shell exits - coherent lifecycle.
        var node = _settings.NodePath ?? "";
        if (string.IsNullOrWhiteSpace(node) || !File.Exists(node)) node = "node.exe";
        var workbenchDir = string.IsNullOrWhiteSpace(_settings.WorkbenchDir)
            ? @"E:\covert-nightshift-integration" : _settings.WorkbenchDir;
        if (!Directory.Exists(workbenchDir)) throw new DirectoryNotFoundException($"workbench not installed: {workbenchDir}");
        var start = new ProcessStartInfo
        {
            FileName = node,
            Arguments = "scripts/start.mjs --frontend=typed",
            WorkingDirectory = workbenchDir,
            UseShellExecute = false,
            CreateNoWindow = true,
            WindowStyle = ProcessWindowStyle.Hidden,
        };
        Process.Start(start);
    }

    private async Task WorkClickAsync()
    {
        if (_workBusy) return;
        _workBusy = true;
        _workNav.Enabled = false;
        try
        {
            if (!await WorkbenchUpAsync())
            {
                ShowOverlay("Starting the work surface…",
                    "Booting the Covert Coder services (headless - no IDE window). First boot can take about a minute; after that it is seconds.",
                    false);
                try { SpawnWorkbench(); }
                catch (Exception ex)
                {
                    ShowOverlay("Work surface not installed",
                        $"Covert Coder was not found. Install it, or set WorkbenchDir in {CipherSettings.FilePath}. ({ex.Message})", true);
                    return;
                }
                var deadline = DateTime.UtcNow + TimeSpan.FromSeconds(150);
                while (DateTime.UtcNow < deadline)
                {
                    if (await WorkbenchUpAsync()) break;
                    await Task.Delay(2000);
                }
                if (!await WorkbenchUpAsync())
                {
                    ShowOverlay("Work surface offline",
                        "The Covert Coder services did not become reachable at 127.0.0.1:4173. Nothing was left half-started - press WORK to try again.", true);
                    return;
                }
            }
            // STANDALONE IDE (operator decision 2026-11-20, VS Code class):
            // the IDE is its OWN application window, never a pane inside
            // Cipher. Launch it app-styled (no browser chrome); the embedded
            // view stays on Cipher.
            LaunchStandaloneIde();
        }
        finally
        {
            _workNav.Enabled = true;
            _workBusy = false;
        }
    }

    private void LaunchStandaloneIde()
    {
        var candidates = new[]
        {
            "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
            "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
            "C:/Program Files/Google/Chrome/Application/chrome.exe",
            "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
        };
        var browser = candidates.FirstOrDefault(File.Exists);
        if (browser != null)
        {
            Process.Start(new ProcessStartInfo
            {
                FileName = browser,
                Arguments = $"--app={WorkbenchUrl} --new-window --window-size=1440,900",
                UseShellExecute = true,
                WindowStyle = ProcessWindowStyle.Normal,
            });
            return;
        }
        // No Chromium found: the OS default browser still gives the full IDE.
        Process.Start(new ProcessStartInfo(WorkbenchUrl) { UseShellExecute = true });
    }

    private void BuildOverlay()
    {
        _overlay.BackColor = Color.FromArgb(5, 13, 24);
        _overlay.Visible = true;

        _overlayBox.FlowDirection = FlowDirection.TopDown;
        _overlayBox.WrapContents = false;
        _overlayBox.AutoSize = true;
        _overlayBox.AutoSizeMode = AutoSizeMode.GrowAndShrink;
        _overlayBox.Anchor = AnchorStyles.None;

        _overlayTitle.Text = "Cipher";
        _overlayTitle.Font = new Font("Segoe UI", 26F, FontStyle.Bold);
        _overlayTitle.ForeColor = Color.FromArgb(225, 245, 250);
        _overlayTitle.AutoSize = true;
        _overlayTitle.Margin = new Padding(0, 0, 0, 10);

        _overlayDetail.Text = "Starting the local service…";
        _overlayDetail.Font = new Font("Segoe UI", 10.5F);
        _overlayDetail.ForeColor = Color.FromArgb(165, 195, 210);
        _overlayDetail.AutoSize = true;
        _overlayDetail.MaximumSize = new Size(640, 0);
        _overlayDetail.Margin = new Padding(0, 0, 0, 18);

        _retry.Text = "Retry";
        _retry.AutoSize = true;
        _retry.Padding = new Padding(16, 5, 16, 5);
        _retry.FlatStyle = FlatStyle.Flat;
        _retry.BackColor = Color.FromArgb(18, 70, 84);
        _retry.ForeColor = Color.FromArgb(220, 250, 255);
        _retry.Visible = false;
        _retry.Click += async (_, _) => await InitializeAsync();

        _overlayBox.Controls.Add(_overlayTitle);
        _overlayBox.Controls.Add(_overlayDetail);
        _overlayBox.Controls.Add(_retry);
        _overlay.Controls.Add(_overlayBox);
        _overlay.Resize += (_, _) => CenterOverlay();
    }

    private void CenterOverlay()
    {
        _overlayBox.Left = Math.Max(0, (_overlay.ClientSize.Width - _overlayBox.Width) / 2);
        _overlayBox.Top = Math.Max(0, (_overlay.ClientSize.Height - _overlayBox.Height) / 2);
    }

    private void BuildStatus()
    {
        _status.Dock = DockStyle.Fill;
        _status.SizingGrip = false;
        _status.BackColor = Color.FromArgb(8, 20, 32);
        _status.ForeColor = Color.FromArgb(190, 220, 230);
        _versionLabel.Text = $"Cipher {Application.ProductVersion}";
        _versionLabel.Spring = true;
        _versionLabel.TextAlign = ContentAlignment.MiddleRight;

        _status.Items.AddRange(new ToolStripItem[]
        {
            _backendLabel,
            new ToolStripStatusLabel("   |   "),
            _modelLabel,
            _versionLabel,
        });
    }

    private void BuildTray()
    {
        _tray.Icon = Icon ?? SystemIcons.Application;
        _tray.Text = "Cipher";
        _tray.Visible = true;
        _tray.BalloonTipIcon = ToolTipIcon.Info;

        var menu = new ContextMenuStrip();
        var open = new ToolStripMenuItem("Open Cipher", null, (_, _) => ShowFromTray()) { Font = new Font("Segoe UI", 9F, FontStyle.Bold) };
        var restart = new ToolStripMenuItem("Restart model provider", null, async (_, _) => await RestartModelAsync());
        var home = new ToolStripMenuItem("Open Cipher home", null, (_, _) => OpenPath(_settings.CipherHome));
        var logs = new ToolStripMenuItem("Open logs", null, (_, _) => OpenPath(Path.Combine(_settings.CipherHome, "state")));
        var about = new ToolStripMenuItem("About Cipher", null, (_, _) => ShowAbout());
        var exit = new ToolStripMenuItem("Exit Cipher", null, (_, _) => ExitApp());
        menu.Items.AddRange(new ToolStripItem[]
        {
            open, new ToolStripSeparator(), restart, home, logs, about, new ToolStripSeparator(), exit,
        });
        _tray.ContextMenuStrip = menu;
        _tray.DoubleClick += (_, _) => ShowFromTray();
    }

    // The transport gates every /api route behind the native bearer (the
    // 2026-11-16 hardening). The shell is the operator's own desktop process,
    // so it reads the SAME operator token file the daemon does and presents
    // it on every health/API probe. Without this the shell's BackendUpAsync
    // could never return true and the "not answering" overlay was terminal.
    private void BindOperatorCredential()
    {
        try
        {
            var tokenPath = Path.Combine(_settings.CipherHome, "state", "http-auth", "operator.token");
            if (!File.Exists(tokenPath)) return;
            var token = File.ReadAllText(tokenPath).Trim();
            if (token.Length < 40) return;
            _http.DefaultRequestHeaders.Authorization =
                new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", token);
        }
        catch
        {
            // No readable credential: the probes fail honestly and the retry
            // overlay says so. Nothing is invented.
        }
    }

    private async Task InitializeAsync()
    {
        if (_initializing) return;
        _initializing = true;
        _retry.Enabled = false;
        try
        {
            ShowOverlay("Cipher", "Starting the local service…", false);
            await EnsureBackendAsync();

            if (!await WaitForBackendAsync(TimeSpan.FromSeconds(45)))
            {
                ShowOverlay(
                    "Cipher is not answering",
                    $"The local service did not start. Check {Path.Combine(_settings.CipherHome, "state")} and retry.",
                    true);
                UpdateStatus(false, "backend offline");
                // The backend may simply need longer than the wait (cold
                // start measured at 84 s on 2026-11-20). The monitor loop
                // self-heals from this state once /api/status answers.
                _awaitingRetry = true;
                return;
            }
            _awaitingRetry = false;

            if (!_webReady)
            {
                // Browser profile state (including localStorage's first-run
                // flags) is scoped to the Cipher home + backend, not shared by
                // every test/install on the machine.
                var profileKey = Convert.ToHexString(
                    System.Security.Cryptography.SHA256.HashData(
                        System.Text.Encoding.UTF8.GetBytes($"{_settings.CipherHome}|{_settings.BackendUrl}".ToLowerInvariant())))
                    .Substring(0, 16).ToLowerInvariant();
                var userData = Path.Combine(CipherSettings.DirectoryPath, "WebView2", profileKey);
                Directory.CreateDirectory(userData);
                AppendLog("web", $"profile={profileKey} userData={userData}");
                var env = await CoreWebView2Environment.CreateAsync(null, userData);
                await _web.EnsureCoreWebView2Async(env);
                await ConfigureWebViewAsync();
                _webReady = true;
            }

            _overlay.Visible = false;
            _web.Visible = true;
            if (!_navigated)
            {
                _web.Source = new Uri(Url("/nextgen/chat-ui.html"));
                _navigated = true;
            }
            else
            {
                _web.Reload();
            }
            await PollAsync();
        }
        catch (Exception ex)
        {
            ShowOverlay("Cipher could not start", ex.Message, true);
            UpdateStatus(false, "startup error");
        }
        finally
        {
            _initializing = false;
            _retry.Enabled = true;
        }
    }

    private async Task ConfigureWebViewAsync()
    {
        var core = _web.CoreWebView2;
        core.Settings.AreDefaultContextMenusEnabled = false;
        core.Settings.AreDevToolsEnabled = false;
        core.Settings.IsStatusBarEnabled = false;
        core.Settings.IsZoomControlEnabled = true;

        core.WebMessageReceived += (_, e) =>
        {
            try { AppendLog("webmsg", e.TryGetWebMessageAsString()); } catch { /* non-string message */ }
        };
        await core.AddScriptToExecuteOnDocumentCreatedAsync(@"
window.addEventListener('error', function (e) {
  try { window.chrome.webview.postMessage('JS_ERROR: ' + (e.message || e.error) + ' @ ' + (e.filename || '') + ':' + (e.lineno || 0)); } catch (_) {}
});
window.addEventListener('unhandledrejection', function (e) {
  try { window.chrome.webview.postMessage('JS_REJECTION: ' + (e.reason && (e.reason.stack || e.reason.message) || e.reason)); } catch (_) {}
});");

        core.NewWindowRequested += (_, e) =>
        {
            try
            {
                if (Uri.TryCreate(e.Uri, UriKind.Absolute, out var uri) &&
                    (uri.Scheme == Uri.UriSchemeHttp || uri.Scheme == Uri.UriSchemeHttps))
                {
                    Process.Start(new ProcessStartInfo(uri.AbsoluteUri) { UseShellExecute = true });
                }
            }
            catch { /* external navigation is best-effort */ }
            e.Handled = true;
        };

        core.NavigationStarting += (_, e) => AppendLog("nav", $"starting {e.Uri}");
        core.DOMContentLoaded += (_, _) => AppendLog("nav", "DOMContentLoaded");
        core.NavigationCompleted += (_, e) =>
        {
            AppendLog("nav", $"completed success={e.IsSuccess} status={e.WebErrorStatus}");
            if (e.IsSuccess)
            {
                if (_web.Visible) _overlay.Visible = false;
                _ = LogDomStateAsync(core);
                return;
            }
            ShowOverlay("Cipher's interface did not load",
                $"The window could not load ({e.WebErrorStatus}). The local service is still running; retry.",
                true);
        };

        core.ProcessFailed += (_, e) =>
        {
            ShowOverlay("Cipher's interface crashed",
                $"{e.ProcessFailedKind}. Your identity and memory are unaffected. Retry to reload the window.",
                true);
        };
    }

    private async Task EnsureBackendAsync()
    {
        var status = await GetJsonAsync("/api/status");
        if (status.HasValue)
        {
            var actualHome = S(status, "home");
            if (!SamePath(actualHome, _settings.CipherHome))
            {
                throw new InvalidOperationException(
                    $"A different Cipher backend is already listening at {_settings.BackendUrl} with home " +
                    $"'{actualHome ?? "unknown"}'. This window expects '{_settings.CipherHome}'. " +
                    "Stop that backend or correct CipherHome in settings; Cipher will not attach to another identity.");
            }
            return;
        }
        if (!_settings.StartBackend)
        {
            throw new InvalidOperationException(
                $"Cipher's backend is not running and auto-start is disabled. Settings: {CipherSettings.FilePath}");
        }

        var node = _settings.ResolveNode();
        var main = Path.Combine(_settings.BackendDir, "src", "main.mjs");
        if (!File.Exists(main))
        {
            throw new FileNotFoundException(
                $"Cipher backend not found at {main}. Set BackendDir in {CipherSettings.FilePath}.");
        }
        if (node != "node.exe" && !File.Exists(node))
        {
            throw new FileNotFoundException($"Node runtime not found: {node}. Set NodePath in {CipherSettings.FilePath}.");
        }

        var psi = new ProcessStartInfo
        {
            FileName = node,
            Arguments = "src/main.mjs",
            WorkingDirectory = _settings.BackendDir,
            UseShellExecute = false,
            CreateNoWindow = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
        };
        psi.Environment["CIPHER_HOME"] = _settings.CipherHome;
        psi.Environment["CIPHER_EDITION"] = string.IsNullOrWhiteSpace(_settings.Edition) ? "operator" : _settings.Edition;
        psi.Environment["CIPHER_HOST"] = "127.0.0.1";
        psi.Environment["CIPHER_PORT"] = _settings.Port.ToString();
        psi.Environment["CIPHER_PRODUCTION"] = "1";
        psi.Environment["CIPHER_RESIDENT_PROVIDER"] = "covert";
        psi.Environment["CIPHER_LEAN_PROJECTION"] = "1";
        psi.Environment["CIPHER_BACKEND_ROOT"] = _settings.BackendDir;
        if (_settings.DiscoveryRoots is { Length: > 0 })
            psi.Environment["CIPHER_DISCOVERY_ROOTS"] = string.Join(';', _settings.DiscoveryRoots);
        psi.Environment["COVERT_PORT"] = (_settings.EnginePort > 0 ? _settings.EnginePort : 8788).ToString();
        if (!string.IsNullOrWhiteSpace(_settings.EnginePath))
            psi.Environment["COVERT_ENGINE_EXE"] = _settings.EnginePath;
        if (!string.IsNullOrWhiteSpace(_settings.ModelPath))
            psi.Environment["COVERT_ENGINE_MODEL"] = _settings.ModelPath;
        if (!string.IsNullOrWhiteSpace(_settings.ModelSha256))
            psi.Environment["CIPHER_MODEL_SHA256"] = _settings.ModelSha256;
        if (!string.IsNullOrWhiteSpace(_settings.TemplatePath))
            psi.Environment["COVERT_ENGINE_TEMPLATE"] = _settings.TemplatePath;

        _backend = new Process { StartInfo = psi, EnableRaisingEvents = true };
        _backend.OutputDataReceived += (_, e) => AppendLog("out", e.Data);
        _backend.ErrorDataReceived += (_, e) => AppendLog("err", e.Data);
        _backend.Start();
        _backend.BeginOutputReadLine();
        _backend.BeginErrorReadLine();
        await Task.Delay(1200);
    }

    private async Task<bool> WaitForBackendAsync(TimeSpan timeout)
    {
        var deadline = DateTime.UtcNow + timeout;
        while (DateTime.UtcNow < deadline)
        {
            if (await BackendUpAsync()) return true;
            await Task.Delay(1000);
        }
        return false;
    }

    private async Task<bool> BackendUpAsync()
    {
        var status = await GetJsonAsync("/api/status");
        if (!status.HasValue) return false;
        return SamePath(S(status, "home"), _settings.CipherHome);
    }

    private static bool SamePath(string? a, string? b)
    {
        if (string.IsNullOrWhiteSpace(a) || string.IsNullOrWhiteSpace(b)) return false;
        try
        {
            var left = Path.GetFullPath(a).TrimEnd('\\', '/');
            var right = Path.GetFullPath(b).TrimEnd('\\', '/');
            return string.Equals(left, right, StringComparison.OrdinalIgnoreCase);
        }
        catch
        {
            return string.Equals(a.TrimEnd('\\', '/'), b.TrimEnd('\\', '/'), StringComparison.OrdinalIgnoreCase);
        }
    }

    private async Task PollAsync()
    {
        if (_polling) return;
        _polling = true;
        try
        {
            var status = await GetJsonAsync("/api/status");
            var engine = await GetJsonAsync("/api/engine");
            var backendOk = status.HasValue;

            var provider = S(engine, "provider") ?? S(engine, "system", "service") ?? "provider";
            // Readiness is strict: the backend's certified-gate + loaded-model
            // check decides. A reachable port or a stale supervisor flag is
            // not evidence that the configured model is serving.
            var ready = B(engine, "ready");
            var model = S(engine, "models", "loaded", "model_path")
                ?? S(engine, "system", "engine", "model")
                ?? S(engine, "supervisor", "model")
                ?? "model";
            var reason = S(engine, "reason")
                ?? S(engine, "gate_reason")
                ?? S(engine, "supervisor", "reason")
                ?? (ready ? "" : "NOT_READY");
            var shortModel = ShortModel(model);

            UpdateStatus(backendOk, ready
                ? $"{shortModel} · ready"
                : backendOk ? $"{provider} · {reason}" : "unavailable");

            var trayText = ready
                ? $"Cipher — {shortModel} ready"
                : backendOk
                    ? $"Cipher — model {reason}"
                    : "Cipher — backend offline";
            _tray.Text = trayText.Length > 63 ? trayText[..60] + "..." : trayText;

            if (backendOk && _wasReady is bool previous)
            {
                if (previous && !ready) Balloon("Cipher model interrupted", $"Recovering: {reason}");
                else if (!previous && ready) Balloon("Cipher model ready", $"{shortModel} is serving.");
            }
            if (backendOk) _wasReady = ready;

            // SELF-HEAL: a backend that starts later than the initial 45 s
            // wait must not need a human. When the retry overlay is showing
            // and the service has become reachable, re-run the startup.
            // MEASURED (2026-11-20): the daemon came online 84 s after launch
            // and the "not answering" overlay sat there anyway.
            if (_awaitingRetry && backendOk)
            {
                _awaitingRetry = false;
                _ = InitializeAsync();
            }

            if (backendOk && _webReady && !_web.Visible && _overlay.Visible)
            {
                _overlay.Visible = false;
                _web.Visible = true;
                if (!_navigated)
                {
                    _web.Source = new Uri(Url("/nextgen/chat-ui.html"));
                    _navigated = true;
                }
                else
                {
                    _web.Reload();
                }
            }
        }
        catch { /* status is best-effort; the UI still runs */ }
        finally { _polling = false; }
    }

    private void UpdateStatus(bool backendOk, string modelText)
    {
        _backendLabel.Text = backendOk ? "Backend: online" : "Backend: offline";
        _backendLabel.ForeColor = backendOk ? Color.FromArgb(130, 230, 180) : Color.FromArgb(255, 125, 125);
        _modelLabel.Text = $"Model: {modelText}";
        _modelLabel.ForeColor = modelText.Contains("ready", StringComparison.OrdinalIgnoreCase)
            ? Color.FromArgb(130, 230, 180)
            : Color.FromArgb(255, 210, 125);
    }

    private async Task<JsonElement?> GetJsonAsync(string path)
    {
        try
        {
            using var res = await _http.GetAsync(Url(path), HttpCompletionOption.ResponseHeadersRead);
            if (!res.IsSuccessStatusCode) return null;
            var text = await res.Content.ReadAsStringAsync();
            using var doc = JsonDocument.Parse(text);
            return doc.RootElement.Clone();
        }
        catch
        {
            return null;
        }
    }

    private static JsonElement? Get(JsonElement? root, params string[] path)
    {
        var current = root;
        foreach (var key in path)
        {
            if (current is not JsonElement element ||
                element.ValueKind != JsonValueKind.Object ||
                !element.TryGetProperty(key, out var next))
            {
                return null;
            }
            current = next;
        }
        return current;
    }

    private static string? S(JsonElement? root, params string[] path)
    {
        var e = Get(root, path);
        return e?.ValueKind == JsonValueKind.String ? e.Value.GetString() : null;
    }

    private static bool B(JsonElement? root, params string[] path)
    {
        var e = Get(root, path);
        return e?.ValueKind == JsonValueKind.True;
    }

    private static string ShortModel(string model)
    {
        try
        {
            var name = Path.GetFileName(model);
            if (name.EndsWith(".gguf", StringComparison.OrdinalIgnoreCase)) name = name[..^5];
            return name.Length > 32 ? name[..29] + "..." : name;
        }
        catch { return "model"; }
    }

    private string Url(string path) => _settings.BackendUrl.TrimEnd('/') + path;

    private void AppendLog(string stream, string? line)
    {
        if (string.IsNullOrWhiteSpace(line)) return;
        try
        {
            lock (_logLock)
            {
                var state = Path.Combine(_settings.CipherHome, "state");
                Directory.CreateDirectory(state);
                File.AppendAllText(Path.Combine(state, "cipher-desktop.log"),
                    $"{DateTime.Now:O} [{stream}] {line}{Environment.NewLine}");
            }
        }
        catch { /* logs are best-effort */ }
    }

    private void ShowOverlay(string title, string detail, bool retry)
    {
        _overlayTitle.Text = title;
        _overlayDetail.Text = detail;
        _retry.Visible = retry;
        _overlay.Visible = true;
        _web.Visible = false;
        CenterOverlay();
    }

    private void Balloon(string title, string text)
    {
        try
        {
            _tray.BalloonTipTitle = title;
            _tray.BalloonTipText = text;
            _tray.ShowBalloonTip(2500);
        }
        catch { /* notifications may be disabled */ }
    }

    private void ShowTrayHint(string title, string text)
    {
        if (_trayHintShown) return;
        _trayHintShown = true;
        Balloon(title, text);
    }

    private void ShowFromTray()
    {
        AppendLog("life", $"ShowFromTray visible={Visible} state={WindowState}");
        _restoring = true;
        try
        {
            // Restore the window state BEFORE showing. Otherwise Show() can
            // raise a Minimized resize event, and the tray handler hides the
            // window again during the programmatic restore.
            if (WindowState == FormWindowState.Minimized) WindowState = FormWindowState.Normal;
            if (!Visible) Show();
            Activate();
            Native.SetForegroundWindow(Handle);
            Native.ShowWindow(Handle, Native.SwRestore);
            PerformLayout();
            if (_web.CoreWebView2 != null) _web.Invalidate();
            _suppressMinimizeUntil = DateTime.UtcNow.AddSeconds(3);
        }
        finally
        {
            _restoring = false;
        }
    }

    private async Task RestartModelAsync()
    {
        try
        {
            using var res = await _http.PostAsync(
                Url("/api/engine/restart"),
                new StringContent("{}", Encoding.UTF8, "application/json"));
            Balloon("Restart requested", res.IsSuccessStatusCode
                ? "The provider supervisor is restarting the local model."
                : $"The service refused the restart (HTTP {(int)res.StatusCode}).");
            await Task.Delay(800);
            await PollAsync();
        }
        catch (Exception ex)
        {
            Balloon("Restart failed", ex.Message);
        }
    }

    private void OpenPath(string path)
    {
        try
        {
            if (Directory.Exists(path) || File.Exists(path))
            {
                Process.Start(new ProcessStartInfo(path) { UseShellExecute = true });
            }
            else
            {
                MessageBox.Show(this, $"Not found: {path}", "Cipher", MessageBoxButtons.OK, MessageBoxIcon.Information);
            }
        }
        catch (Exception ex)
        {
            MessageBox.Show(this, ex.Message, "Cipher", MessageBoxButtons.OK, MessageBoxIcon.Warning);
        }
    }

    private void ShowAbout()
    {
        var build = Path.Combine(AppContext.BaseDirectory, "BUILD.json");
        var buildText = "";
        try
        {
            if (File.Exists(build))
            {
                buildText = File.ReadAllText(build);
                if (buildText.Length > 1800) buildText = buildText[..1800] + "\n…";
            }
        }
        catch { /* optional */ }

        MessageBox.Show(
            this,
            $"Cipher {Application.ProductVersion}\n\n" +
            $"Backend: {_settings.BackendUrl}\n" +
            $"Backend dir: {_settings.BackendDir}\n" +
            $"Cipher home: {_settings.CipherHome}\n" +
            $"Settings: {CipherSettings.FilePath}\n\n" +
            "Exit Cipher closes this window; the background Cipher service continues by design.\n" +
            (string.IsNullOrEmpty(buildText) ? "" : $"\nBuild:\n{buildText}"),
            "About Cipher",
            MessageBoxButtons.OK,
            MessageBoxIcon.Information);
    }

    private void ExitApp()
    {
        AppendLog("life", "ExitApp requested");
        _allowClose = true;
        _poll.Stop();
        _tray.Visible = false;
        Close();
    }

    private void OnResize(object? sender, EventArgs e)
    {
        AppendLog("life", $"Resize state={WindowState} minimizeToTray={_settings.MinimizeToTray} restoring={_restoring}");
        if (_restoring) return;
        if (WindowState == FormWindowState.Minimized && _settings.MinimizeToTray)
        {
            // Ignore the shell/automation-induced minimize that can arrive just
            // after startup or a programmatic restore. A real user minimize
            // after this short grace window still goes to the tray.
            if (DateTime.UtcNow < _suppressMinimizeUntil)
            {
                _restoring = true;
                try { WindowState = FormWindowState.Normal; }
                finally { _restoring = false; }
                return;
            }
            Hide();
            ShowTrayHint("Cipher is still running", "Right-click the tray icon to reopen or exit.");
        }
    }

    private void OnClosing(object? sender, FormClosingEventArgs e)
    {
        AppendLog("life", $"Closing allow={_allowClose} closeToTray={_settings.CloseToTray} reason={e.CloseReason}");
        if (!_allowClose && _settings.CloseToTray && e.CloseReason == CloseReason.UserClosing)
        {
            e.Cancel = true;
            Hide();
            AppendLog("life", "Close cancelled; hidden to tray");
            ShowTrayHint("Cipher is still running", "Right-click the tray icon to reopen or exit.");
            return;
        }

        AppendLog("life", "Closing accepted; disposing tray/http and allowing process exit");
        _poll.Stop();
        _tray.Visible = false;
        _tray.Dispose();
        _http.Dispose();
    }

    protected override void OnFormClosed(FormClosedEventArgs e)
    {
        AppendLog("life", $"FormClosed reason={e.CloseReason}");
        base.OnFormClosed(e);
    }

    protected override void WndProc(ref Message m)
    {
        if (m.Msg == (int)Program.ShowMessage)
        {
            ShowFromTray();
            return;
        }
        if (m.Msg == (int)Program.ExitMessage)
        {
            AppendLog("life", "Exit message received");
            ExitApp();
            return;
        }
        base.WndProc(ref m);
    }
}
