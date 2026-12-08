$ErrorActionPreference = 'Stop'
$code = @'
using System;
using System.Runtime.InteropServices;
public class LlmProbe {
  [DllImport("kernel32.dll", CharSet=CharSet.Ansi, SetLastError=true)]
  public static extern IntPtr LoadLibraryA(string path);
  [DllImport("kernel32.dll", CharSet=CharSet.Unicode, SetLastError=true)]
  public static extern bool SetDllDirectoryW(string path);
  public static bool SetDir(string d) { return SetDllDirectoryW(d); }
  public delegate void BackendInit();
  public static bool InitBackend(string dllPath) {
    IntPtr h = LoadLibraryA(dllPath);
    if (h == IntPtr.Zero) return false;
    IntPtr p = GetProcAddress(h, "llama_backend_init");
    if (p == IntPtr.Zero) return false;
    BackendInit f = (BackendInit)Marshal.GetDelegateForFunctionPointer(p, typeof(BackendInit));
    f();
    return true;
  }
  [DllImport("kernel32.dll", CharSet=CharSet.Ansi, SetLastError=true)]
  public static extern IntPtr GetProcAddress(IntPtr h, string name);
  [StructLayout(LayoutKind.Sequential)]
  public struct Msg { public IntPtr role; public IntPtr content; }
  public delegate int ApplyTemplate(IntPtr tmpl, IntPtr msgs, UIntPtr nMsg, [MarshalAs(UnmanagedType.I1)] bool addAss, IntPtr buf, int len);
  public static string Run(string dllPath, string tmpl, string role, string content, bool addAss, out int rc) {
    IntPtr h = LoadLibraryA(dllPath);
    if (h == IntPtr.Zero) { rc = -100; return "LOADLIBRARY_FAILED win32err=" + Marshal.GetLastWin32Error(); }
    IntPtr p = GetProcAddress(h, "llama_chat_apply_template");
    if (p == IntPtr.Zero) { rc = -101; return "GETPROCADDRESS_FAILED"; }
    ApplyTemplate f = (ApplyTemplate)Marshal.GetDelegateForFunctionPointer(p, typeof(ApplyTemplate));
    IntPtr pTmpl = Marshal.StringToHGlobalAnsi(tmpl);
    IntPtr pRole = Marshal.StringToHGlobalAnsi(role);
    IntPtr pContent = Marshal.StringToHGlobalAnsi(content);
    Msg m = new Msg(); m.role = pRole; m.content = pContent;
    int mSize = Marshal.SizeOf(typeof(Msg));
    IntPtr pMsgs = Marshal.AllocHGlobal(mSize);
    Marshal.StructureToPtr(m, pMsgs, false);
    int len = 16384;
    IntPtr pBuf = Marshal.AllocHGlobal(len);
    int n = f(pTmpl, pMsgs, (UIntPtr)1, addAss, pBuf, len);
    rc = n;
    string outp = n > 0 ? Marshal.PtrToStringAnsi(pBuf, n) : "";
    return outp;
  }
}
'@
Add-Type -TypeDefinition $code

$dllDir = 'E:\covert-engine-r7'
$dll = Join-Path $dllDir 'llama.dll'
$env:PATH = $dllDir + ';' + $env:PATH
Write-Output ('SetDllDirectory ok=' + [LlmProbe]::SetDir($dllDir))
Write-Output ('llama_backend_init ok=' + [LlmProbe]::InitBackend($dll))

$jinjaTurn = @'
{% for message in messages %}<|turn>{{ message.role }}
{{ message.content }}<turn|>
{% endfor %}{% if add_generation_prompt %}<|turn>model
{% endif %}
'@

$jinjaBracket = @'
{% for message in messages %}[ROLE={{ message.role }}]{{ message.content }}[/ROLE]
{% endfor %}{% if add_generation_prompt %}[ROLE=model]{% endif %}
'@

$prepend = '{%- set enable_thinking = false -%}'

function Probe([string]$label, [string]$tmpl) {
  $rc = 0
  $out = [LlmProbe]::Run($dll, $tmpl, 'user', 'hello', $true, [ref]$rc)
  $vis = $out.Replace([string][char]13, '\r').Replace([string][char]10, '\n')
  Write-Output ('--- ' + $label)
  Write-Output ('    rc=' + $rc)
  Write-Output ('    out=' + $vis)
  Write-Output ('    has_turn_marker=' + $out.Contains('<|turn>') + '  has_bracket_marker=' + $out.Contains('[ROLE='))
  Write-Output ('    fell_back_to_chatml=' + $out.Contains('<|im_start|>'))
}

Probe 'A: Jinja emitting <|turn|> markers (gemma-style)' $jinjaTurn
Probe 'B: Jinja emitting [ROLE=] markers (unmistakable)' $jinjaBracket
Probe 'C: engine prepend + Jinja <|turn|>' ($prepend + $jinjaTurn)
Probe 'D: builtin name chatml' 'chatml'
Probe 'E: Jinja arithmetic only, no messages' 'HELLO{{ 1 + 1 }}WORLD'
Probe 'F: deliberately broken Jinja' '{% for %}'
Probe 'G: plain text, no Jinja at all' 'PLAINMARKER'
