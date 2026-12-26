# Safe-tier reclamation (owner instruction 2026-12-20: make plenty of room on any drive, with discipline).
# ONLY regenerable caches and stale temp. Every action logged with before/after sizes.
# Uncertain data is NOT touched here - that is the named-list tier.
$ErrorActionPreference='SilentlyContinue'
$log = 'E:\cipher-platform\evidence\reclamation-safe-tier-20261220.log'
function Log($m) { ('[' + (Get-Date -Format 'HH:mm:ss') + '] ' + $m) | Out-File -FilePath $log -Append -Encoding utf8 }
function DirSize($p) { $s=0L; if (Test-Path -LiteralPath $p) { foreach ($f in [System.IO.Directory]::EnumerateFiles($p,'*',[System.IO.SearchOption]::AllDirectories)) { try { $s += (New-Object System.IO.FileInfo $f).Length } catch {} } }; return $s }
function Fmt($b) { '{0:N2}' -f ($b/1GB) }
Log '=== safe-tier reclamation start ==='

$p = 'E:\npm-cache'
if (Test-Path -LiteralPath $p) {
  $s = DirSize $p
  Log ('BEFORE npm-cache: ' + (Fmt $s) + ' GB')
  Get-ChildItem -LiteralPath $p -Force | Remove-Item -Recurse -Force
  Log ('AFTER npm-cache: ' + (Fmt (DirSize $p)) + ' GB - contents removed (regenerable; npm repopulates on demand)')
}

foreach ($p in @('E:\cargo-home\registry\cache','E:\gradle-home\caches\modules-2','E:\pip-cache','E:\cache\pip')) {
  if (Test-Path -LiteralPath $p) {
    $s = DirSize $p
    Log ('BEFORE cache ' + $p + ': ' + (Fmt $s) + ' GB')
    Get-ChildItem -LiteralPath $p -Force | Remove-Item -Recurse -Force
    Log ('AFTER cache ' + $p + ': ' + (Fmt (DirSize $p)) + ' GB - contents removed (regenerable)')
  }
}

foreach ($t in @('E:\Temp','E:\tmp')) {
  if (Test-Path -LiteralPath $t) {
    $cutoff = (Get-Date).AddDays(-30)
    $old = @(Get-ChildItem -LiteralPath $t -Recurse -File -Force | Where-Object { $_.LastWriteTime -lt $cutoff })
    $s = 0; if ($old.Count -gt 0) { $s = ($old | Measure-Object Length -Sum).Sum }
    Log ('STALE-TEMP ' + $t + ': ' + (Fmt $s) + ' GB in ' + $old.Count + ' files (>30 days untouched)')
    foreach ($f in $old) { Remove-Item -LiteralPath $f.FullName -Force }
    Get-ChildItem -LiteralPath $t -Recurse -Directory -Force | Sort-Object { $_.FullName.Length } -Descending | ForEach-Object { if (@(Get-ChildItem -LiteralPath $_.FullName -Force).Count -eq 0) { Remove-Item -LiteralPath $_.FullName -Force } }
    Log ('CLEANED ' + $t + ': stale files removed, empty dirs pruned')
  }
}

Log '--- L: top-level sizes (read-only; serves "any drive") ---'
Get-ChildItem 'L:\' -Directory -Force | ForEach-Object {
  if ($_.Attributes -band [System.IO.FileAttributes]::ReparsePoint) { Log ('L: JUNCTION-SKIP ' + $_.FullName); return }
  Log ('L: ' + (Fmt (DirSize $_.FullName)) + ' GB  ' + $_.FullName)
}
$rootS = 0L
foreach ($f in [System.IO.Directory]::EnumerateFiles('L:\')) { try { $rootS += (New-Object System.IO.FileInfo $f).Length } catch {} }
Log ('L: ROOTFILES ' + (Fmt $rootS) + ' GB')

Log '--- read-only measurements for the named-list tier (NOT touched) ---'
if (Test-Path -LiteralPath 'E:\$Recycle.Bin') { Log ('E: RECYCLE BIN: ' + (Fmt (DirSize 'E:\$Recycle.Bin')) + ' GB (measurement only)') }
foreach ($p in @((Join-Path $env:LOCALAPPDATA 'pip\Cache'), (Join-Path $env:LOCALAPPDATA 'npm-cache'), $env:TEMP)) {
  if ($p -and (Test-Path -LiteralPath $p)) { Log ('C: ' + $p + ': ' + (Fmt (DirSize $p)) + ' GB (measurement only)') }
}
Log '=== safe-tier reclamation done ==='