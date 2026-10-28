using System;
using System.Threading;
using System.Windows.Forms;

namespace CipherDesktop;

internal static class Program
{
    internal const string MutexName = @"Local\CipherDesktopApp";
    internal static readonly uint ShowMessage = Native.RegisterWindowMessage("CipherDesktopShowWindow");
    internal static readonly uint ExitMessage = Native.RegisterWindowMessage("CipherDesktopExit");

    [STAThread]
    private static void Main(string[] args)
    {
        if (Array.Exists(args, a => string.Equals(a, "--exit", StringComparison.OrdinalIgnoreCase)))
        {
            Native.PostMessage(new IntPtr(0xFFFF), ExitMessage, IntPtr.Zero, IntPtr.Zero);
            return;
        }

        using var mutex = new Mutex(true, MutexName, out bool created);
        if (!created)
        {
            Native.PostMessage(new IntPtr(0xFFFF), ShowMessage, IntPtr.Zero, IntPtr.Zero);
            return;
        }

        Application.SetHighDpiMode(HighDpiMode.PerMonitorV2);
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        try
        {
            Application.Run(new MainForm());
        }
        catch (Exception ex)
        {
            try
            {
                var dir = System.IO.Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Cipher");
                System.IO.Directory.CreateDirectory(dir);
                System.IO.File.AppendAllText(System.IO.Path.Combine(dir, "host-crash.log"),
                    $"{DateTime.UtcNow:O} {ex}{Environment.NewLine}");
            }
            catch { /* crash logging is best effort */ }
            throw;
        }
    }
}
