// Sample screen pixels, to prove (not assume) that the droid's window is
// genuinely per-pixel transparent.
//
//   node scripts/screen-pixels.mjs x,y x,y ...
//   node scripts/screen-pixels.mjs --rect x y w h

import { execFile } from 'node:child_process';

const args = process.argv.slice(2);
const points = [];
let rect = null;
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--rect') {
    rect = [Number(args[i + 1]), Number(args[i + 2]), Number(args[i + 3]), Number(args[i + 4])];
    i += 4;
  } else {
    const [x, y] = args[i].split(',').map(Number);
    points.push([x, y]);
  }
}

const ps = `
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
$bmp = New-Object System.Drawing.Bitmap([System.Windows.Forms.Screen]::PrimaryScreen.Bounds.Width, [System.Windows.Forms.Screen]::PrimaryScreen.Bounds.Height)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.CopyFromScreen(0,0,0,0, $bmp.Size)
$g.Dispose()
$out = @()
${points.map(([x, y]) => `$out += "$x,$y=$($bmp.GetPixel(${x},${y}).R),$($bmp.GetPixel(${x},${y}).G),$($bmp.GetPixel(${x},${y}).B)"`).join('\n')}
${rect ? `
$bmp2 = New-Object System.Drawing.Bitmap(${rect[2]}, ${rect[3]})
$g2 = [System.Drawing.Graphics]::FromImage($bmp2)
$g2.DrawImage($bmp, (New-Object System.Drawing.Rectangle(0,0,${rect[2]},${rect[3]})), (New-Object System.Drawing.Rectangle(${rect[0]},${rect[1]},${rect[2]},${rect[3]})), [System.Drawing.GraphicsUnit]::Pixel)
$g2.Dispose()
$ms = New-Object System.IO.MemoryStream
$bmp2.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
$out += "RECT=$([Convert]::ToBase64String($ms.ToArray()))"
` : ''}
Write-Output ($out -join ";")
$bmp.Dispose()
`;

execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', ps], { timeout: 30000, windowsHide: true, maxBuffer: 8 * 1024 * 1024 }, (err, stdout, stderr) => {
  if (err) { console.error(String(err.message || err).slice(0, 300), String(stderr || '').slice(0, 300)); process.exit(1); }
  console.log(String(stdout || '').trim().slice(0, 4000));
});
