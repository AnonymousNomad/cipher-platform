using System.Diagnostics;
using System.Drawing;
using System.Net.Http;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace CipherDesktop;

// THE CIPHER WINDOWS APP. A native WinForms window with one WebView2 control:
// no browser chrome, its own icon and taskbar entry. On launch it checks the
// daemon health; if the daemon is down it starts the installed launcher
// (scripts/cipher-service.cmd) and waits, then loads the Cipher face.
public sealed class MainForm : Form
{
    private const string BaseUrl = "http://127.0.0.1:8741";
    private const string HealthUrl = BaseUrl + "/health";
    private const string FaceUrl = BaseUrl + "/desktop/index.html";
    private static readonly string Launcher = Path.Combine("E:\\", "pc-manager", "scripts", "cipher-service.cmd");

    private static readonly HttpClient Http = new HttpClient { Timeout = TimeSpan.FromSeconds(3) };

    private readonly WebView2 _web = new WebView2();
    private readonly Label _status = new Label();
    private readonly string _userDataFolder = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
        "CipherDesktop", "WebView2");

    public MainForm()
    {
        Text = "Cipher";
        StartPosition = FormStartPosition.CenterScreen;
        ClientSize = new Size(1440, 900);
        MinimumSize = new Size(960, 600);
        BackColor = Color.FromArgb(19, 23, 27);
        try
        {
            var ico = Path.Combine(AppContext.BaseDirectory, "cipher.ico");
            if (File.Exists(ico)) Icon = new Icon(ico);
        }
        catch { /* the window still opens with the default icon */ }

        _status.Dock = DockStyle.Fill;
        _status.TextAlign = ContentAlignment.MiddleCenter;
        _status.ForeColor = Color.FromArgb(200, 208, 216);
        _status.BackColor = Color.FromArgb(19, 23, 27);
        _status.Font = new Font("Segoe UI", 12f);
        _status.Text = "Starting Cipher...";
        _web.Dock = DockStyle.Fill;
        _web.Visible = false;
        Controls.Add(_web);
        Controls.Add(_status);
        Load += async (_, _) => await BootstrapAsync();
        // TAKEDOWN GUARANTEE (2026-12-20): closing the window must end the process.
        // A closed window that leaves a live process makes the next launch refuse
        // with "Cipher is already running." The daemon and the engine are separate
        // processes and stay running by the platform's resident design; only this
        // shell is guaranteed to die with its window.
        FormClosed += (_, _) => { Application.Exit(); Environment.Exit(0); };
    }

    private static async Task<bool> HealthyAsync()
    {
        try
        {
            using var res = await Http.GetAsync(HealthUrl);
            if (!res.IsSuccessStatusCode) return false;
            var body = await res.Content.ReadAsStringAsync();
            return body.Contains("\"service\":\"cipher\"", StringComparison.Ordinal);
        }
        catch { return false; }
    }

    private void StartLauncher()
    {
        try
        {
            var psi = new ProcessStartInfo
            {
                FileName = "cmd.exe",
                Arguments = "/c \"" + Launcher + "\"",
                WorkingDirectory = Path.GetDirectoryName(Launcher),
                CreateNoWindow = true,
                UseShellExecute = false,
                WindowStyle = ProcessWindowStyle.Hidden,
            };
            Process.Start(psi);
        }
        catch { /* the wait below reports what the health check sees */ }
    }

    private async Task BootstrapAsync()
    {
        try
        {
            Directory.CreateDirectory(_userDataFolder);
            var env = await CoreWebView2Environment.CreateAsync(null, _userDataFolder);
            await _web.EnsureCoreWebView2Async(env);
            _web.CoreWebView2.Settings.IsStatusBarEnabled = false;
            _web.CoreWebView2.NewWindowRequested += (_, e) => { e.Handled = true; };
        }
        catch (Exception ex)
        {
            _status.Text = "WebView2 could not start: " + ex.Message;
            return;
        }

        var healthy = await HealthyAsync();
        if (!healthy)
        {
            _status.Text = "Starting the Cipher daemon...";
            StartLauncher();
            var deadline = DateTime.UtcNow.AddSeconds(180);
            while (DateTime.UtcNow < deadline)
            {
                await Task.Delay(1500);
                if (await HealthyAsync()) { healthy = true; break; }
            }
        }
        if (!healthy)
        {
            _status.Text = "Cipher daemon did not answer on 127.0.0.1:8741.\r\nStart it with scripts\\cipher-service.cmd and reopen the app.";
            return;
        }

        _status.Text = "Loading Cipher...";
        _web.CoreWebView2.NavigationCompleted += (_, e) =>
        {
            if (e.IsSuccess) return;
            _web.Visible = false;
            _status.Visible = true;
            _status.Text = "Cipher face failed to load (" + e.WebErrorStatus + ").\r\nPress F5 or reopen the app.";
        };
        _status.Visible = false;
        _web.Visible = true;
        _web.CoreWebView2.Navigate(FaceUrl);
    }
}
