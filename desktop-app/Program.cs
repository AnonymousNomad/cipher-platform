using System.Threading;

namespace CipherDesktop;

internal static class Program
{
    [STAThread]
    private static void Main()
    {
        // ONE CIPHER WINDOW. A second launch brings the same single-instance rule
        // the daemon already keeps: no duplicate windows, no duplicate daemons.
        //
        // LIFECYCLE FIX (2026-12-20, owner-reported): the old check treated mutex
        // EXISTENCE as "running". createdNew is false whenever the named mutex
        // exists - including when its previous owner is gone (abandoned after an
        // unclean exit, or a handle leaked during teardown). A fresh launch then
        // refused with "Cipher is already running." while no Cipher window existed.
        // The rule is now OWNERSHIP: an existing but unowned mutex is taken over;
        // only a LIVE owner refuses the second window. Takedown is separately
        // guaranteed in MainForm (FormClosed -> Environment.Exit), so a closed
        // window can no longer leave a live process behind.
        using var mutex = new Mutex(true, "CipherDesktop.SingleInstance", out var first);
        var owned = first;
        if (!owned)
        {
            try { owned = mutex.WaitOne(TimeSpan.Zero); }
            catch (AbandonedMutexException) { owned = true; }
        }
        if (!owned)
        {
            MessageBox.Show("Cipher is already running.", "Cipher", MessageBoxButtons.OK, MessageBoxIcon.Information);
            return;
        }
        try
        {
            ApplicationConfiguration.Initialize();
            Application.Run(new MainForm());
        }
        finally
        {
            if (owned) { try { mutex.ReleaseMutex(); } catch { /* already released */ } }
        }
    }
}
