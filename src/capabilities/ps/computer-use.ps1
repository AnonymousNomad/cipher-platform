param([string]$Op = '', [string]$ArgsB64 = '')
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

$a = @{}
if ($ArgsB64 -and $ArgsB64.Trim().Length -gt 0) {
  $json = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($ArgsB64))
  if ($json.Trim().Length -gt 0) { $a = $json | ConvertFrom-Json }
}
function GetArg($name, $default) {
  if ($a -and ($a.PSObject.Properties.Name -contains $name)) { $v = $a.$name; if ($null -ne $v) { return $v } }
  return $default
}
function Out-Json($obj) { [Console]::Out.WriteLine(($obj | ConvertTo-Json -Compress -Depth 8)) }

$cs = @"
using System;
using System.Text;
using System.Collections.Generic;
using System.Runtime.InteropServices;

public static class CipherCu
{
    [DllImport("user32.dll")] public static extern bool SetCursorPos(int X, int Y);
    [DllImport("user32.dll")] public static extern void mouse_event(uint dwFlags, uint dx, uint dy, uint dwData, UIntPtr dwExtraInfo);
    [DllImport("user32.dll")] public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);
    [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
    [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
    [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr hWnd, StringBuilder sb, int max);
    [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
    [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT r);
    [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr hWnd, IntPtr after, int X, int Y, int cx, int cy, uint flags);
    [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc cb, IntPtr lParam);
    public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);
    [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
    [StructLayout(LayoutKind.Sequential)] struct KEYBDINPUT { public ushort wVk; public ushort wScan; public uint dwFlags; public uint time; public IntPtr dwExtraInfo; }
    [StructLayout(LayoutKind.Explicit, Size = 40)] struct INPUT { [FieldOffset(0)] public uint type; [FieldOffset(8)] public KEYBDINPUT ki; }
    [DllImport("user32.dll", SetLastError = true)] static extern uint SendInput(uint nInputs, INPUT[] pInputs, int cbSize);
    const uint INPUT_KEYBOARD = 1;
    const uint KEYEVENTF_KEYUP = 0x0002;
    const uint KEYEVENTF_UNICODE = 0x0004;

    public static void Click(int x, int y, string button, int count)
    {
        SetCursorPos(x, y);
        uint down = 0x0002, up = 0x0004;
        if (button == "right") { down = 0x0008; up = 0x0010; }
        else if (button == "middle") { down = 0x0020; up = 0x0040; }
        for (int i = 0; i < count; i++) { mouse_event(down, 0, 0, 0, UIntPtr.Zero); mouse_event(up, 0, 0, 0, UIntPtr.Zero); System.Threading.Thread.Sleep(50); }
    }
    public static void Drag(int x1, int y1, int x2, int y2, int steps)
    {
        SetCursorPos(x1, y1); System.Threading.Thread.Sleep(80);
        mouse_event(0x0002, 0, 0, 0, UIntPtr.Zero); System.Threading.Thread.Sleep(80);
        for (int i = 1; i <= steps; i++) { int x = x1 + (x2 - x1) * i / steps; int y = y1 + (y2 - y1) * i / steps; SetCursorPos(x, y); System.Threading.Thread.Sleep(20); }
        System.Threading.Thread.Sleep(60);
        mouse_event(0x0004, 0, 0, 0, UIntPtr.Zero);
    }
    public static void Scroll(int x, int y, int delta)
    {
        SetCursorPos(x, y); System.Threading.Thread.Sleep(50);
        mouse_event(0x0800, 0, 0, unchecked((uint)delta), UIntPtr.Zero);
    }
    public static void TypeText(string text)
    {
        foreach (char ch in text)
        {
            INPUT[] down = new INPUT[1]; down[0].type = INPUT_KEYBOARD; down[0].ki.wScan = ch; down[0].ki.wVk = 0; down[0].ki.dwFlags = KEYEVENTF_UNICODE;
            INPUT[] up = new INPUT[1]; up[0].type = INPUT_KEYBOARD; up[0].ki.wScan = ch; up[0].ki.wVk = 0; up[0].ki.dwFlags = KEYEVENTF_UNICODE | KEYEVENTF_KEYUP;
            SendInput(1, down, Marshal.SizeOf(typeof(INPUT)));
            SendInput(1, up, Marshal.SizeOf(typeof(INPUT)));
            System.Threading.Thread.Sleep(8);
        }
    }
    public static void KeyDown(byte vk) { keybd_event(vk, 0, 0, UIntPtr.Zero); }
    public static void KeyUp(byte vk) { keybd_event(vk, 0, 2, UIntPtr.Zero); }

    public static string[] ListWindows()
    {
        var list = new List<string>();
        EnumWindows((h, l) =>
        {
            if (!IsWindowVisible(h)) return true;
            var sb = new StringBuilder(512);
            GetWindowText(h, sb, 512);
            string title = sb.ToString();
            if (title.Trim().Length == 0) return true;
            uint pid = 0; GetWindowThreadProcessId(h, out pid);
            RECT r; if (!GetWindowRect(h, out r)) return true;
            int w = r.Right - r.Left, ht = r.Bottom - r.Top;
            if (w < 60 || ht < 30) return true;
            list.Add(h.ToInt64() + "|" + pid + "|" + title.Replace("|", "/") + "|" + r.Left + "|" + r.Top + "|" + w + "|" + ht);
            return true;
        }, IntPtr.Zero);
        return list.ToArray();
    }
    public static void Focus(IntPtr hWnd)
    {
        ShowWindow(hWnd, 9);
        SetForegroundWindow(hWnd);
    }
}
"@
Add-Type -TypeDefinition $cs

function Get-Windows {
  $out = @()
  foreach ($w in [CipherCu]::ListWindows()) {
    $p = $w.Split('|')
    $out += @{ hwnd = [int64]$p[0]; pid = [int]$p[1]; title = $p[2]; x = [int]$p[3]; y = [int]$p[4]; width = [int]$p[5]; height = [int]$p[6] }
  }
  return $out
}
function Resolve-Vk([string]$name) {
  $n = $name.Trim().ToLower()
  $map = @{ 'ctrl'=0x11; 'control'=0x11; 'shift'=0x10; 'alt'=0x12; 'win'=0x5B; 'enter'=0x0D; 'return'=0x0D; 'esc'=0x1B; 'escape'=0x1B; 'tab'=0x09; 'space'=0x20; 'backspace'=0x08; 'delete'=0x2E; 'insert'=0x2D; 'home'=0x24; 'end'=0x23; 'pageup'=0x21; 'pagedown'=0x22; 'up'=0x26; 'down'=0x28; 'left'=0x25; 'right'=0x27; 'f1'=0x70; 'f2'=0x71; 'f3'=0x72; 'f4'=0x73; 'f5'=0x74; 'f6'=0x75; 'f7'=0x76; 'f8'=0x77; 'f9'=0x78; 'f10'=0x79; 'f11'=0x7A; 'f12'=0x7B }
  if ($map.ContainsKey($n)) { return [byte]$map[$n] }
  if ($n.Length -eq 1) { return [byte][int][char]::ToUpper($n[0]) }
  throw ('UNKNOWN_KEY: ' + $name)
}

try {
  switch ($Op) {
    'display_list' {
      $screens = @()
      foreach ($s in [System.Windows.Forms.Screen]::AllScreens) {
        $screens += @{ name = $s.DeviceName; primary = $s.Primary; x = $s.Bounds.X; y = $s.Bounds.Y; width = $s.Bounds.Width; height = $s.Bounds.Height }
      }
      $vs = [System.Windows.Forms.SystemInformation]::VirtualScreen
      Out-Json @{ ok = $true; op = 'display_list'; screens = $screens; virtual = @{ x = $vs.X; y = $vs.Y; width = $vs.Width; height = $vs.Height } }
    }
    'window_list' {
      $wins = Get-Windows
      Out-Json @{ ok = $true; op = 'window_list'; count = $wins.Count; windows = $wins }
    }
    'window_set_frame' {
      $h = [IntPtr]([int64](GetArg 'hwnd' 0))
      if ($h -eq [IntPtr]::Zero) { Out-Json @{ ok = $false; op = 'window_set_frame'; error = 'HWND_REQUIRED' } }
      else {
        $x = [int](GetArg 'x' 0); $y = [int](GetArg 'y' 0)
        $w = [int](GetArg 'width' 0); $ht = [int](GetArg 'height' 0)
        $ok = [CipherCu]::SetWindowPos($h, [IntPtr]::Zero, $x, $y, $w, $ht, 0x0004 -bor 0x0010)
        Out-Json @{ ok = $ok; op = 'window_set_frame'; hwnd = $h.ToInt64(); x = $x; y = $y; width = $w; height = $ht }
      }
    }
    'app_list' {
      $apps = @()
      foreach ($p in (Get-Process | Where-Object { $_.MainWindowTitle } | Sort-Object ProcessName)) {
        $apps += @{ pid = $p.Id; name = $p.ProcessName; title = $p.MainWindowTitle }
      }
      Out-Json @{ ok = $true; op = 'app_list'; count = $apps.Count; apps = $apps }
    }
    'app_launch' {
      $file = [string](GetArg 'path' '')
      $argList = [string](GetArg 'args' '')
      if (-not $file) { Out-Json @{ ok = $false; op = 'app_launch'; error = 'PATH_REQUIRED' } }
      else {
        if ($argList) { $p = Start-Process -FilePath $file -ArgumentList $argList -PassThru }
        else { $p = Start-Process -FilePath $file -PassThru }
        Out-Json @{ ok = $true; op = 'app_launch'; pid = $p.Id; name = $file }
      }
    }
    'app_activate' {
      $h = [IntPtr]([int64](GetArg 'hwnd' 0))
      $targetPid = [int](GetArg 'pid' 0)
      $title = [string](GetArg 'title' '')
      if ($h -eq [IntPtr]::Zero -and ($targetPid -gt 0 -or $title)) {
        # pid is what app_launch returns; a window can take a second to exist,
        # so poll briefly instead of failing on the first empty enumeration.
        $deadline = (Get-Date).AddMilliseconds(4000)
        $found = $null
        do {
          $wins = @(Get-Windows | Where-Object { $_.title })
          if ($targetPid -gt 0) { $found = @($wins | Where-Object { $_.pid -eq $targetPid })[0] }
          elseif ($title) { $found = @($wins | Where-Object { $_.title.ToLower().Contains($title.ToLower()) })[0] }
          if ($found) { break }
          Start-Sleep -Milliseconds 250
        } while ((Get-Date) -lt $deadline)
        if ($found) { $h = [IntPtr]([int64]$found.hwnd) }
      }
      if ($h -eq [IntPtr]::Zero) {
        # The error must say what the machine could see, or the model just guesses.
        $visible = @(Get-Windows | Where-Object { $_.title })
        $sample = @($visible | Select-Object -First 8 | ForEach-Object { '"' + $_.title + '" (pid ' + $_.pid + ')' })
        Out-Json @{ ok = $false; op = 'app_activate'; error = 'WINDOW_NOT_FOUND'; detail = ('no window matched (pid=' + $targetPid + ' title=' + $title + '); ' + $visible.Count + ' titled windows visible, e.g.: ' + ($sample -join '; ')) }
      }
      else { [CipherCu]::Focus($h); Out-Json @{ ok = $true; op = 'app_activate'; hwnd = $h.ToInt64() } }
    }
    'click' {
      $x = [int](GetArg 'x' 0); $y = [int](GetArg 'y' 0)
      $vs = [System.Windows.Forms.SystemInformation]::VirtualScreen
      if ($x -lt $vs.Left -or $x -ge ($vs.Left + $vs.Width) -or $y -lt $vs.Top -or $y -ge ($vs.Top + $vs.Height)) {
        Out-Json @{ ok = $false; op = 'click'; error = 'COORDS_OUT_OF_BOUNDS'; detail = ('virtual screen x ' + $vs.Left + '..' + ($vs.Left + $vs.Width - 1) + ', y ' + $vs.Top + '..' + ($vs.Top + $vs.Height - 1) + '; asked ' + $x + ',' + $y) }
      }
      else {
        $button = [string](GetArg 'button' 'left'); $count = [int](GetArg 'count' 1)
        [CipherCu]::Click($x, $y, $button, $count)
        Out-Json @{ ok = $true; op = 'click'; x = $x; y = $y; button = $button; count = $count }
      }
    }
    'drag' {
      $x1 = [int](GetArg 'x1' 0); $y1 = [int](GetArg 'y1' 0); $x2 = [int](GetArg 'x2' 0); $y2 = [int](GetArg 'y2' 0)
      $steps = [int](GetArg 'steps' 12)
      [CipherCu]::Drag($x1, $y1, $x2, $y2, $steps)
      Out-Json @{ ok = $true; op = 'drag'; from = @($x1, $y1); to = @($x2, $y2) }
    }
    'scroll' {
      $x = [int](GetArg 'x' 0); $y = [int](GetArg 'y' 0); $delta = [int](GetArg 'delta' -120)
      [CipherCu]::Scroll($x, $y, $delta)
      Out-Json @{ ok = $true; op = 'scroll'; x = $x; y = $y; delta = $delta }
    }
    'type' {
      $text = [string](GetArg 'text' '')
      [CipherCu]::TypeText($text)
      Out-Json @{ ok = $true; op = 'type'; length = $text.Length }
    }
    'key' {
      $combo = [string](GetArg 'keys' '')
      if (-not $combo) { Out-Json @{ ok = $false; op = 'key'; error = 'KEYS_REQUIRED' } }
      else {
        $parts = $combo.Split('+') | ForEach-Object { $_.Trim() } | Where-Object { $_ }
        $vks = @($parts | ForEach-Object { Resolve-Vk $_ })
        foreach ($vk in $vks) { [CipherCu]::KeyDown([byte]$vk); Start-Sleep -Milliseconds 25 }
        [array]::Reverse($vks)
        foreach ($vk in $vks) { [CipherCu]::KeyUp([byte]$vk); Start-Sleep -Milliseconds 25 }
        Out-Json @{ ok = $true; op = 'key'; keys = $combo }
      }
    }
    'verify_state' {
      # THE TITLE IS THE CONTRACT (schema: required 'title'). A misnamed or
      # missing title used to answer found:false with an empty title - a
      # silent false negative no model can self-correct from (night mission
      # attempt #3, 2026-12-20: { pattern: 'Google' } twice, run stopped).
      # It is now a named, correctable error in the KEYS_REQUIRED style.
      $title = [string](GetArg 'title' '')
      if (-not $title) {
        $provided = @(); if ($a) { $provided = @($a.PSObject.Properties.Name) }
        Out-Json @{ ok = $false; op = 'verify_state'; error = 'TITLE_REQUIRED'; expected = @('title', 'timeoutMs'); provided = $provided }
      }
      else {
        $timeoutMs = [int](GetArg 'timeoutMs' 3000)
        $deadline = (Get-Date).AddMilliseconds($timeoutMs)
        $found = $false; $match = $null
        do {
          foreach ($w in (Get-Windows)) {
            if ($title -and $w.title.ToLower().Contains($title.ToLower())) { $found = $true; $match = $w; break }
          }
          if ($found) { break }
          Start-Sleep -Milliseconds 200
        } while ((Get-Date) -lt $deadline)
        Out-Json @{ ok = $true; op = 'verify_state'; found = $found; window = $match; title = $title }
      }
    }
    'desktop_state' {
      $file = [string](GetArg 'path' '')
      $vs = [System.Windows.Forms.SystemInformation]::VirtualScreen
      $bmp = New-Object System.Drawing.Bitmap($vs.Width, $vs.Height)
      $g = [System.Drawing.Graphics]::FromImage($bmp)
      $g.CopyFromScreen($vs.Left, $vs.Top, 0, 0, $vs.Size)
      $g.Dispose()
      if ($file) { $bmp.Save($file, [System.Drawing.Imaging.ImageFormat]::Png) }
      $bmp.Dispose()
      $bytes = 0; if ($file -and (Test-Path -LiteralPath $file)) { $bytes = (Get-Item -LiteralPath $file).Length }
      Out-Json @{ ok = $true; op = 'desktop_state'; path = $file; width = $vs.Width; height = $vs.Height; bytes = $bytes }
    }
    default { Out-Json @{ ok = $false; op = $Op; error = 'UNKNOWN_OP' } }
  }
} catch {
  Out-Json @{ ok = $false; op = $Op; error = $_.Exception.Message }
}
