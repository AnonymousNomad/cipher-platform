// Capture the screen (or a region) with a real screenshot, so UI claims are
// backed by an image rather than an assumption.
//
//   node scripts/screen-shot.mjs <out.png> [x] [y] [w] [h]
//
// Uses .NET's Graphics.CopyFromScreen via PowerShell — no extra downloads.

import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const [out, x = '0', y = '0', w = '0', h = '0'] = process.argv.slice(2);
if (!out) {
  console.error('usage: node scripts/screen-shot.mjs <out.png> [x y w h]');
  process.exit(2);
}

const ps = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
$x = ${x}; $y = ${y}
if ($w -le 0) { $w = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds.Width }
if ($h -le 0) { $h = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds.Height }
$bmp = New-Object System.Drawing.Bitmap($w, $h)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.CopyFromScreen($x, $y, 0, 0, (New-Object System.Drawing.Size($w, $h)))
$g.Dispose()
$dir = Split-Path -Parent '${out.replace(/'/g, "''")}'
if ($dir -and -not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
$bmp.Save('${out.replace(/'/g, "''")}', [System.Drawing.Imaging.ImageFormat]::Png)
$bmp.Dispose()
Write-Output "ok $w x $h"
`;

execFile(
  'powershell.exe',
  ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', ps],
  { timeout: 30000, windowsHide: true, maxBuffer: 2 * 1024 * 1024 },
  (err, stdout, stderr) => {
    if (err) {
      console.error('screen-shot failed:', String(err.message || err).slice(0, 300), String(stderr || '').slice(0, 300));
      process.exit(1);
    }
    if (!fs.existsSync(out)) {
      console.error('no image produced:', String(stdout || '').slice(0, 200));
      process.exit(1);
    }
    console.log(JSON.stringify({ out, bytes: fs.statSync(out).size, result: String(stdout || '').trim() }));
  },
);
