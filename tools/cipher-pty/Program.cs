// cipher-pty - a tiny ConPTY relay for Cipher's terminals (slice 3).
//
// One process inside a Windows pseudo console; bytes relayed as JSON lines:
//   in : {"type":"write","data":"<base64>"} | {"type":"resize","cols":N,"rows":M} | {"type":"close"}
//   out: {"type":"output","data":"<base64>"} | {"type":"exit","code":N} | {"type":"error","message":"...","code":N?}
// argv: cipher-pty --cols 80 --rows 24 --cwd <dir> -- <program> [args...]
//
// No NuGet dependencies: Windows console API through P/Invoke only.
using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.Json;
using System.Threading;
using Microsoft.Win32.SafeHandles;

namespace CipherPty;

internal static class Program
{
    [StructLayout(LayoutKind.Sequential)] private struct COORD { public short X; public short Y; }
    [StructLayout(LayoutKind.Sequential)] private struct SECURITY_ATTRIBUTES { public int nLength; public IntPtr lpSecurityDescriptor; public bool bInheritHandle; }
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct STARTUPINFO
    {
        public int cb; public string lpReserved; public string lpDesktop; public string lpTitle;
        public int dwX, dwY, dwXSize, dwYSize, dwXCountChars, dwYCountChars, dwFillAttribute, dwFlags;
        public short wShowWindow, cbReserved2; public IntPtr lpReserved2, hStdInput, hStdOutput, hStdError;
    }
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct STARTUPINFOEX { public STARTUPINFO StartupInfo; public IntPtr lpAttributeList; }
    [StructLayout(LayoutKind.Sequential)]
    private struct PROCESS_INFORMATION { public IntPtr hProcess, hThread; public int dwProcessId, dwThreadId; }

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool CreatePipe(out IntPtr hReadPipe, out IntPtr hWritePipe, ref SECURITY_ATTRIBUTES lpPipeAttributes, int nSize);
    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern int CreatePseudoConsole(COORD size, IntPtr hInput, IntPtr hOutput, uint dwFlags, out IntPtr phPC);
    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern void ClosePseudoConsole(IntPtr hPC);
    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool CloseHandle(IntPtr h);
    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern int ResizePseudoConsole(IntPtr hPC, COORD size);
    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool InitializeProcThreadAttributeList(IntPtr lpAttributeList, int dwAttributeCount, int dwFlags, ref IntPtr lpSize);
    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool UpdateProcThreadAttribute(IntPtr lpAttributeList, uint dwFlags, IntPtr attribute, IntPtr lpValue, IntPtr cbSize, IntPtr lpPreviousValue, IntPtr lpReturnSize);
    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern void DeleteProcThreadAttributeList(IntPtr lpAttributeList);
    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    private static extern bool CreateProcessW(string lpApplicationName, StringBuilder lpCommandLine, IntPtr lpProcessAttributes, IntPtr lpThreadAttributes, bool bInheritHandles, uint dwCreationFlags, IntPtr lpEnvironment, string lpCurrentDirectory, ref STARTUPINFOEX lpStartupInfo, out PROCESS_INFORMATION lpProcessInformation);
    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern uint WaitForSingleObject(IntPtr hHandle, uint dwMilliseconds);
    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool GetExitCodeProcess(IntPtr hProcess, out uint lpExitCode);
    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool WriteFile(IntPtr hFile, byte[] lpBuffer, int nNumberOfBytesToWrite, out int lpNumberOfBytesWritten, IntPtr lpOverlapped);
    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool SetConsoleCtrlHandler(IntPtr handlerRoutine, bool add);

    private const uint EXTENDED_STARTUPINFO_PRESENT = 0x00080000;
    private const int STARTF_USESTDHANDLES = 0x00000100;
    private const uint CREATE_UNICODE_ENVIRONMENT = 0x00000400;
    private static readonly IntPtr PROC_THREAD_ATTRIBUTE_PSEUDOCONSOLE = new IntPtr(0x00020016);
    private static readonly object OutGate = new object();
    private static Stream _stdout;
    private static IntPtr _hpc;

    // Closing the pseudo console ends every process attached to it. Guarded so
    // the close message, the normal exit path and startup failures never close twice.
    private static void ClosePseudoConsoleOnce()
    {
        var h = Interlocked.Exchange(ref _hpc, IntPtr.Zero);
        if (h != IntPtr.Zero) ClosePseudoConsole(h);
    }

    private static void Emit(object payload)
    {
        lock (OutGate)
        {
            try
            {
                var line = Encoding.UTF8.GetBytes(JsonSerializer.Serialize(payload) + "\n");
                _stdout.Write(line, 0, line.Length);
                _stdout.Flush();
            }
            catch { /* the parent went away - nothing left to tell */ }
        }
    }

    private static short ParseDim(string raw, short fallback, short max)
    {
        if (!short.TryParse(raw, out var v)) return fallback;
        if (v < 1) return fallback;
        if (v > max) return max;
        return v;
    }

    private static string QuoteArg(string a)
    {
        if (a.Length == 0) return "\"\"";
        var needsQuote = a.IndexOf(' ') >= 0 || a.IndexOf('\t') >= 0 || a.IndexOf('"') >= 0;
        if (!needsQuote) return a;
        return "\"" + a.Replace("\"", "\\\"") + "\"";
    }

    private static int Main(string[] args)
    {
        _stdout = Console.OpenStandardOutput();
        short cols = 80, rows = 24;
        var cwd = Environment.CurrentDirectory;
        var i = 0;
        while (i < args.Length && args[i] != "--")
        {
            if (args[i] == "--cols" && i + 1 < args.Length) cols = ParseDim(args[++i], cols, 500);
            else if (args[i] == "--rows" && i + 1 < args.Length) rows = ParseDim(args[++i], rows, 300);
            else if (args[i] == "--cwd" && i + 1 < args.Length) cwd = args[++i];
            i++;
        }
        var parts = new List<string>();
        for (var k = i + 1; k < args.Length; k++) parts.Add(args[k]);
        if (parts.Count == 0) { Emit(new { type = "error", message = "NO_PROGRAM" }); return 2; }
        var commandLine = new StringBuilder();
        for (var k = 0; k < parts.Count; k++)
        {
            if (k > 0) commandLine.Append(' ');
            commandLine.Append(QuoteArg(parts[k]));
        }

        var sa = new SECURITY_ATTRIBUTES { nLength = Marshal.SizeOf(typeof(SECURITY_ATTRIBUTES)), bInheritHandle = true };
        if (!CreatePipe(out var inRead, out var inWrite, ref sa, 0)) { Emit(new { type = "error", message = "PIPE_IN_FAILED" }); return 3; }
        if (!CreatePipe(out var outRead, out var outWrite, ref sa, 0)) { Emit(new { type = "error", message = "PIPE_OUT_FAILED" }); return 3; }
        var hr = CreatePseudoConsole(new COORD { X = cols, Y = rows }, inRead, outWrite, 0, out var hPC);
        CloseHandle(inRead); CloseHandle(outWrite);
        if (hr != 0) { Emit(new { type = "error", message = "CREATEPSEUDOCONSOLE_FAILED", code = hr }); return 4; }
        _hpc = hPC;

        var attrSize = IntPtr.Zero;
        InitializeProcThreadAttributeList(IntPtr.Zero, 1, 0, ref attrSize);
        var attrList = Marshal.AllocHGlobal(attrSize);
        if (!InitializeProcThreadAttributeList(attrList, 1, 0, ref attrSize)) { Emit(new { type = "error", message = "ATTR_INIT_FAILED" }); return 5; }
        if (!UpdateProcThreadAttribute(attrList, 0, PROC_THREAD_ATTRIBUTE_PSEUDOCONSOLE, hPC, new IntPtr(IntPtr.Size), IntPtr.Zero, IntPtr.Zero)) { Emit(new { type = "error", message = "ATTR_UPDATE_FAILED" }); return 5; }

        // STARTF_USESTDHANDLES with null handles: when the parent's stdio is redirected
        // (it always is - the daemon spawns us with pipes), Windows otherwise copies the
        // parent's handles into the child and the child writes past the pseudo console.
        var si = new STARTUPINFOEX
        {
            StartupInfo = new STARTUPINFO
            {
                cb = Marshal.SizeOf(typeof(STARTUPINFOEX)),
                dwFlags = STARTF_USESTDHANDLES,
                hStdInput = IntPtr.Zero,
                hStdOutput = IntPtr.Zero,
                hStdError = IntPtr.Zero
            },
            lpAttributeList = attrList
        };
        // An ancestor launched with CREATE_NEW_PROCESS_GROUP (MSYS/Git bash, a detached
        // host) leaves an ignore-Ctrl+C flag that every descendant inherits: the ^C byte
        // then reaches the pseudo console but the child ignores CTRL_C_EVENT. Clearing
        // the flag here (the call node-pty's ConPTY path makes) restores normal Ctrl+C.
        SetConsoleCtrlHandler(IntPtr.Zero, false);
        if (!CreateProcessW(null, commandLine, IntPtr.Zero, IntPtr.Zero, false, EXTENDED_STARTUPINFO_PRESENT | CREATE_UNICODE_ENVIRONMENT, IntPtr.Zero, cwd, ref si, out var pi))
        {
            Emit(new { type = "error", message = "CREATEPROCESS_FAILED", code = Marshal.GetLastWin32Error() });
            ClosePseudoConsoleOnce(); return 6;
        }
        DeleteProcThreadAttributeList(attrList); Marshal.FreeHGlobal(attrList);

        // output pump: pseudo console -> stdout JSON lines
        var outThread = new Thread(() =>
        {
            var buffer = new byte[8192];
            using var fs = new FileStream(new SafeFileHandle(outRead, true), FileAccess.Read);
            while (true)
            {
                int n;
                try { n = fs.Read(buffer, 0, buffer.Length); } catch { break; }
                if (n <= 0) break;
                var chunk = new byte[n]; Buffer.BlockCopy(buffer, 0, chunk, 0, n);
                Emit(new { type = "output", data = Convert.ToBase64String(chunk) });
            }
        }) { IsBackground = true };
        outThread.Start();

        // input pump: stdin JSON lines -> pseudo console
        var inThread = new Thread(() =>
        {
            var stdin = Console.OpenStandardInput();
            var buffer = new byte[65536];
            var pending = new List<byte>(65536);
            while (true)
            {
                int n;
                try { n = stdin.Read(buffer, 0, buffer.Length); } catch { break; }
                if (n <= 0) break;
                for (var k = 0; k < n; k++)
                {
                    if (buffer[k] != (byte)'\n') { pending.Add(buffer[k]); continue; }
                    var line = Encoding.UTF8.GetString(pending.ToArray()).Trim();
                    pending.Clear();
                    if (line.Length == 0) continue;
                    try
                    {
                        using var doc = JsonDocument.Parse(line);
                        var root = doc.RootElement;
                        var type = root.TryGetProperty("type", out var t) ? t.GetString() : null;
                        if (type == "write" && root.TryGetProperty("data", out var d))
                        {
                            var bytes = Convert.FromBase64String(d.GetString() ?? "");
                            if (bytes.Length > 0) WriteFile(inWrite, bytes, bytes.Length, out _, IntPtr.Zero);
                        }
                        else if (type == "resize" && root.TryGetProperty("cols", out var c) && root.TryGetProperty("rows", out var r))
                        {
                            var cc = Math.Clamp(c.GetInt32(), 1, 500);
                            var rr = Math.Clamp(r.GetInt32(), 1, 300);
                            var h = Volatile.Read(ref _hpc);
                            if (h != IntPtr.Zero) ResizePseudoConsole(h, new COORD { X = (short)cc, Y = (short)rr });
                        }
                        else if (type == "close") { ClosePseudoConsoleOnce(); return; }
                    }
                    catch { /* a malformed line is ignored, never fatal */ }
                }
            }
        }) { IsBackground = true };
        inThread.Start();

        WaitForSingleObject(pi.hProcess, 0xFFFFFFFF);
        GetExitCodeProcess(pi.hProcess, out var code);
        // Closing the pseudo console flushes the remaining output into the pipe and
        // makes the pump finish; join it briefly so the last bytes precede the exit line.
        ClosePseudoConsoleOnce();
        try { outThread.Join(1500); } catch { }
        Emit(new { type = "exit", code = (int)code });
        CloseHandle(pi.hProcess); CloseHandle(pi.hThread); CloseHandle(inWrite);
        return 0;
    }
}
