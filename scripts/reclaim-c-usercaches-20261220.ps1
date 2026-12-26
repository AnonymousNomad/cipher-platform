# C: user-cache micro-reclamation (owner: make room on ANY drive, with discipline).
# ONLY: %TEMP% files untouched >30 days, pip download cache, user npm-cache. Standard safe tiers.
# System files, Windows dirs, recycle bin, anything uncertain: NOT touched.
$ErrorActionPreference='SilentlyContinue'
$log = 'E:\cipher-platform\evidence\reclamation-c-usercaches-20261220.log'
function Log($m) { ('[' + (Get-Date -Format 'HH:mm:ss') + '] ' + $m) | Out-File -FilePath $log -Append -Encoding utf8 }
function DirSize($p) { $s=0L; if (Test-Path -LiteralPath $p) { foreach ($f in [System.IO.Directory]::EnumerateFiles($p,'*',[System.IO.SearchOption]::AllDirectories)) { try { $s += (New-Object System.IO.FileInfo $f).Length } catch {} } }; return $s }
$freeBefore = (Get-PSDrive C).Free
Log '=== C: user-cache reclamation start ==='
$cutoff = (Get-Date).AddDays(-30)
$t = $env:TEMP
if ($t -and (Test-Path -LiteralPath $t)) {
  $old = @(Get-ChildItem -LiteralPath $t -Recurse -File -Force | Where-Object { $_.LastWriteTime -lt $cutoff })
  $s = 0; if ($old.Count -gt 0) { $s = ($old | Measure-Object Length -Sum).Sum }
  Log ('C: TEMP stale(>30d): ' + ('{0:N2}' -f ($s/1GB)) + ' GB in ' + $old.Count + ' files')
  foreach ($f in $old) { Remove-Item -LiteralPath $f.FullName -Force }
}
foreach ($p in @((Join-Path $env:LOCALAPPDATA 'pip\Cache'), (Join-Path $env:LOCALAPPDATA 'npm-cache'), (Join-Path $env:APPDATA 'npm-cache'))) {
  if ($p -and (Test-Path -LiteralPath $p)) {
    $s = DirSize $p
    Log ('BEFORE ' + $p + ': ' + ('{0:N2}' -f ($s/1GB)) + ' GB')
    Get-ChildItem -LiteralPath $p -Force | Remove-Item -Recurse -Force
    Log ('AFTER ' + $p + ': ' + ('{0:N2}' -f ((DirSize $p)/1GB)) + ' GB (regenerable cache)')
  }
}
$freeAfter = (Get-PSDrive C).Free
Log ('C: free before=' + ('{0:N2}' -f ($freeBefore/1GB)) + ' GB after=' + ('{0:N2}' -f ($freeAfter/1GB)) + ' GB')
Log '=== C: user-cache reclamation done ==='
