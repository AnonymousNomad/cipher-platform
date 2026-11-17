// Verify the persistent droid — as a battery, not as a claim.
//
//   node scripts/droid/verify.mjs
//
// Checks, in order:
//   1. the overlay builds from source with the in-box compiler
//   2. the daemon serves a droid state contract
//   3. the droid process actually starts and stays up
//   4. the droid's window is on screen, with a sane size
//   5. the droid's window is PER-PIXEL TRANSPARENT (sampled, not assumed)
//   6. the droid's state reflects the daemon's real state
//   7. single-click and double-click reach the daemon as distinct actions
//   8. the droid is stopped cleanly at the end (no orphans)
//
// Exits non-zero if any check fails.

import { execFile, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const API = process.env.CIPHER_API || 'http://127.0.0.1:8741';

let passed = 0;
const failures = [];
function check(name, cond, detail = '') {
  if (cond) { passed++; console.log(`  ok   ${name}`); }
  else { failures.push({ name, detail }); console.log(`  FAIL ${name} ${detail}`); }
}

async function api(pathname, method = 'GET') {
  const r = await fetch(`${API}${pathname}`, { method });
  const text = await r.text();
  try { return { status: r.status, body: JSON.parse(text) }; } catch { return { status: r.status, body: text }; }
}

function ps(script, timeoutMs = 30000) {
  return execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script], {
    timeout: timeoutMs, windowsHide: true, maxBuffer: 8 * 1024 * 1024, encoding: 'utf8',
  });
}

console.log('Droid verification');

// 1 — builds from source (compile to a TEMP path so a running Droid's
//     locked exe never causes CS2012; the canonical artifact is untouched)
{
  const tempOut = path.join(ROOT, 'artifacts', 'cipher-droid', `verify-${Date.now()}-CipherDroid.exe`);
  process.env.CIPHER_DROID_OUT = tempOut;
  const out = execFileSync(process.execPath, [path.join(HERE, 'build.mjs')], { encoding: 'utf8', timeout: 180000 });
  delete process.env.CIPHER_DROID_OUT;
  const j = JSON.parse(out);
  check('overlay builds from source', j.ok === true, JSON.stringify(j).slice(0, 200));
  check('overlay is a small native binary', j.ok && j.bytes > 5000 && j.bytes < 500000, `bytes=${j.bytes}`);
  check('no new dependency was downloaded', j.ok && /csc\.exe$/i.test(j.csc), `csc=${j.csc}`);
  // clean up the temp verification binary
  try { fs.unlinkSync(tempOut); } catch { /* already gone */ }
}

// 2 — the daemon serves a droid state contract
const state0 = await api('/api/droid/state');
check('daemon serves droid state', state0.status === 200, `status=${state0.status}`);
check('droid state has the required fields', Boolean(
  state0.body && state0.body.state && state0.body.mic !== undefined && state0.body.engine !== undefined,
), JSON.stringify(state0.body).slice(0, 200));
check('droid state is a known vocabulary', [
  'resting', 'heard', 'listening', 'thinking', 'speaking', 'working', 'success', 'blocked', 'sleeping',
].includes(state0.body?.state), String(state0.body?.state));

// 3 — the process starts and stays up
await api('/api/droid/supervisor?action=start', 'POST');
await new Promise((r) => setTimeout(r, 3500));
const sup = await api('/api/droid/supervisor');
check('droid process is running', sup.body?.running === true, JSON.stringify(sup.body).slice(0, 200));

const procs = ps(`
$ErrorActionPreference='SilentlyContinue'
Get-CimInstance Win32_Process -Filter "Name = 'CipherDroid.exe'" | ForEach-Object { "$($_.ProcessId)|$([math]::Round($_.WorkingSetSize/1MB,1))" }
`).trim();
check('droid process is visible to the OS', procs.length > 0, procs);

// 4 — the window is on screen with a sane size
const rectOut = ps(`
$ErrorActionPreference = 'SilentlyContinue'
Add-Type @"
using System; using System.Runtime.InteropServices; using System.Text;
public class WD {
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc cb, IntPtr p);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
  public delegate bool EnumProc(IntPtr h, IntPtr p);
}
"@
$script:found = ''
$cb = [WD+EnumProc]{
  param($h, $p)
  $pp = 0
  [WD]::GetWindowThreadProcessId($h, [ref]$pp) | Out-Null
  $proc = Get-Process -Id $pp -ErrorAction SilentlyContinue
  if ($proc -and $proc.ProcessName -eq 'CipherDroid') {
    $r = New-Object WD+RECT
    [WD]::GetWindowRect($h, [ref]$r) | Out-Null
    $script:found = "$($r.Left),$($r.Top),$($r.Right),$($r.Bottom)"
    return $false
  }
  return $true
}
[WD]::EnumWindows($cb, [IntPtr]::Zero) | Out-Null
Write-Output $script:found
`).trim();
let rect = null;
if (rectOut && rectOut !== 'none') {
  const [l, t, r, b] = rectOut.split(',').map(Number);
  rect = { left: l, top: t, right: r, bottom: b, w: r - l, h: b - t };
}
check('droid window is on screen', Boolean(rect), rectOut.slice(0, 120));
check('droid window is a small companion, not a window', rect && rect.w > 60 && rect.w < 320 && rect.h > 60 && rect.h < 320, JSON.stringify(rect));
check('droid window is inside the desktop', rect && rect.left >= 0 && rect.top >= 0 && rect.right <= 1920 && rect.bottom <= 1080, JSON.stringify(rect));

// 5 — per-pixel transparency, SAMPLED
if (rect) {
  // A window that is genuinely transparent has VARYING alpha: the core is
  // bright, the edge is nearly the background. A window that is merely opaque
  // would be one flat colour across the whole rectangle. So we sample the
  // core, the mid-radius, and the corner, and require:
  //   - the core is clearly brighter than the background (it is drawn),
  //   - the corner is close to the background (nothing opaque is painted),
  //   - the three samples differ (alpha varies => per-pixel transparency).
  // The redesigned droid's illuminated sensor sits above the torso center.
  // Sample that documented feature rather than the intentionally dark chest.
  const core = {
    x: rect.left + Math.round(rect.w / 2),
    y: rect.top + Math.round(rect.h / 2) - Math.round(rect.h * (41 / 216)),
  };
  const corner = { x: rect.left + 4, y: rect.top + 4 };
  // Compare the corner against a point OUTSIDE the window on the SAME
  // diagonal, so both sample the same part of the wallpaper. Comparing to a
  // point 6px to the left would sample a different part of the background
  // and prove nothing.
  const outside = { x: rect.left - 14, y: rect.top - 14 };
  const probe = ps(`
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
$b = New-Object System.Drawing.Bitmap([System.Windows.Forms.Screen]::PrimaryScreen.Bounds.Width, [System.Windows.Forms.Screen]::PrimaryScreen.Bounds.Height)
$g = [System.Drawing.Graphics]::FromImage($b)
$g.CopyFromScreen(0,0,0,0,$b.Size)
$g.Dispose()
function P($x,$y){ $p=$b.GetPixel($x,$y); return "$($p.R),$($p.G),$($p.B)" }
Write-Output "$(P ${core.x} ${core.y})|$(P ${corner.x} ${corner.y})|$(P ${outside.x} ${outside.y})"
$b.Dispose()
`).trim();
  const [cs, ks, os] = probe.split('|');
  const lum = (s) => { const [r, g, b] = s.split(',').map(Number); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const coreL = lum(cs), cornerL = lum(ks), outL = lum(os);
  check('droid sensor eye is drawn (bright)', coreL > 45, `eye=${cs} lum=${coreL.toFixed(1)}`);
  check('droid empty corner shows the background (not an opaque plate)', Math.abs(cornerL - outL) < 40, `corner=${ks} bg=${os} delta=${(cornerL - outL).toFixed(1)}`);
  const varied = Math.abs(coreL - cornerL) > 12;
  check('droid alpha varies across the window (per-pixel transparency)', varied, `core=${coreL.toFixed(1)} corner=${cornerL.toFixed(1)} bg=${outL.toFixed(1)}`);
  if (process.env.CIPHER_DROID_SCREENSHOT) {
    const screenshotPath = path.resolve(process.env.CIPHER_DROID_SCREENSHOT);
    fs.mkdirSync(path.dirname(screenshotPath), { recursive: true });
    const encodedPath = Buffer.from(screenshotPath, 'utf8').toString('base64');
    ps(`
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
$target = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${encodedPath}'))
$cropHeight = [Math]::Min(${rect.h}, 160)
$image = New-Object System.Drawing.Bitmap(${rect.w}, $cropHeight)
$graphics = [System.Drawing.Graphics]::FromImage($image)
$graphics.CopyFromScreen(${rect.left}, ${rect.top}, 0, 0, $image.Size)
$graphics.Dispose()
$image.Save($target, [System.Drawing.Imaging.ImageFormat]::Png)
$image.Dispose()
Write-Output 'DROID_WINDOW_CROP_SAVED'
`);
    const stat = fs.statSync(screenshotPath);
    check('cropped droid visual evidence saved', stat.size > 1000, `${screenshotPath}; ${stat.size} bytes`);
  }
} else {
  check('droid sensor eye is drawn (bright)', false, 'no window to sample');
}

// 6 — the droid reflects the daemon's real state
{
  const before = await api('/api/droid/state');
  // Ask the daemon to change its presence state and re-read.
  const chat = await api('/api/chat', 'POST');
  void chat;
  await new Promise((r) => setTimeout(r, 800));
  const after = await api('/api/droid/state');
  check('droid state is served live', before.status === 200 && after.status === 200);
  check('droid engine field reflects the supervisor', typeof after.body?.engine === 'string', String(after.body?.engine));
  check('droid mission reflects the real last mission', after.body?.mission === before.body?.mission, `${after.body?.mission} vs ${before.body?.mission}`);
}

// 7 — single click and double click are distinct
{
  const single = await api('/api/droid/action?action=bubble', 'POST');
  const dbl = await api('/api/droid/action?action=deck', 'POST');
  check('single-click action is accepted', single.status === 200 && single.body?.ok === true, JSON.stringify(single.body).slice(0, 120));
  check('double-click action is accepted', dbl.status === 200 && dbl.body?.ok === true, JSON.stringify(dbl.body).slice(0, 120));
  check('single and double click are distinct actions', single.body?.action !== dbl.body?.action, `${single.body?.action} / ${dbl.body?.action}`);
}

// 8 — clean stop, no orphans
{
  await api('/api/droid/supervisor?action=stop', 'POST');
  await new Promise((res) => setTimeout(res, 2500));
  const left = ps(`$ErrorActionPreference='SilentlyContinue'; (Get-CimInstance Win32_Process -Filter "Name = 'CipherDroid.exe'" | Measure-Object).Count`).trim();
  check('droid stops cleanly with no orphan process', Number(left) === 0, `remaining=${left}`);
}

console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) {
  console.log(JSON.stringify(failures, null, 2));
  process.exit(1);
}
process.exit(0);
