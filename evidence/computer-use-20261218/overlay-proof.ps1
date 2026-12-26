
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
$sig  = 'E:\CipherHome\state\computer-use-overlay.signal'
$pidf = 'E:\CipherHome\state\computer-use-overlay.pid'
$out  = 'E:\cipher-platform\evidence\computer-use-20261218'

Set-Content -LiteralPath $sig -Value ([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()) -Encoding ASCII
if (Test-Path -LiteralPath $pidf) {
  $old = 0; try { $old = [int](Get-Content -LiteralPath $pidf -Raw) } catch {}
  if ($old -le 0 -or -not (Get-Process -Id $old -ErrorAction SilentlyContinue)) { Remove-Item -LiteralPath $pidf -ErrorAction SilentlyContinue }
}
$p = Start-Process powershell.exe -ArgumentList '-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-WindowStyle','Hidden','-File','E:\pc-manager\src\capabilities\ps\computer-overlay.ps1','-Signal',$sig,'-PidFile',$pidf -PassThru -WindowStyle Hidden
Start-Sleep -Milliseconds 2600
Set-Content -LiteralPath $sig -Value ([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()) -Encoding ASCII
Start-Sleep -Milliseconds 300

$sw = [System.Diagnostics.Stopwatch]::StartNew()
$bounds = [System.Windows.Forms.SystemInformation]::VirtualScreen
$W = $bounds.Width; $H = $bounds.Height
$samples = New-Object System.Collections.Generic.List[object]
$shotSaved = $false
for ($i = 0; $i -lt 14; $i++) {
  Set-Content -LiteralPath $sig -Value ([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()) -Encoding ASCII
  $bmp = New-Object System.Drawing.Bitmap $W, $H
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.CopyFromScreen($bounds.Left, $bounds.Top, 0, 0, (New-Object System.Drawing.Size $W, $H))
  $g.Dispose()
  $c  = $bmp.GetPixel(1400, 2)
  $c2 = $bmp.GetPixel(2, 600)
  $samples.Add([pscustomobject]@{ t = $sw.ElapsedMilliseconds; topR = $c.R; topG = $c.G; topB = $c.B; leftR = $c2.R })
  if ($i -eq 6) {
    $bmp.Save((Join-Path $out '03-edges-centered.png'), [System.Drawing.Imaging.ImageFormat]::Png)
    $shotSaved = $true
  }
  $bmp.Dispose()
  Start-Sleep -Milliseconds 150
}
Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue
Start-Sleep -Milliseconds 250
if (Test-Path -LiteralPath $pidf) { Remove-Item -LiteralPath $pidf -ErrorAction SilentlyContinue }
$alive = @(Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" | Where-Object { $_.CommandLine -like '*computer-overlay.ps1*' })
$result = [pscustomobject]@{
  overlayPid = $p.Id
  shotSaved  = $shotSaved
  topR       = ($samples | ForEach-Object { $_.topR }) -join ','
  topR_min   = ($samples | Measure-Object -Property topR -Minimum).Minimum
  topR_max   = ($samples | Measure-Object -Property topR -Maximum).Maximum
  leftR_min  = ($samples | Measure-Object -Property leftR -Minimum).Minimum
  leftR_max  = ($samples | Measure-Object -Property leftR -Maximum).Maximum
  lingering  = $alive.Count
}
$result | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $out 'overlay-proof-20261218.json') -Encoding UTF8
$result | ConvertTo-Json
