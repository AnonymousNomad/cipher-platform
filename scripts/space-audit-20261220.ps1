# Read-only space audit of every E: top-level directory (owner ask 2026-12-20: make plenty of room, with discipline).
# Writes one result line per directory AS SOON AS measured (incremental, per project rules).
# Skips top-level reparse points (no junction cycles). Touches nothing.
$ErrorActionPreference = 'SilentlyContinue'
$out = 'E:\cipher-platform\evidence\space-audit-20261220.txt'
'=== E: top-level audit started ' + (Get-Date -Format 'yyyy-MM-dd HH:mm:ss') + ' ===' | Out-File -FilePath $out -Encoding utf8
$dirs = Get-ChildItem 'E:\' -Directory -Force | Sort-Object Name
foreach ($d in $dirs) {
  if ($d.Attributes -band [System.IO.FileAttributes]::ReparsePoint) {
    ('JUNCTION-SKIP | ' + $d.FullName) | Out-File -FilePath $out -Append -Encoding utf8
    continue
  }
  $sw = [System.Diagnostics.Stopwatch]::StartNew()
  $sum = 0L
  $count = 0
  try {
    foreach ($f in [System.IO.Directory]::EnumerateFiles($d.FullName, '*', [System.IO.SearchOption]::AllDirectories)) {
      try { $sum += (New-Object System.IO.FileInfo $f).Length; $count++ } catch {}
    }
  } catch {}
  $sw.Stop()
  ($sum.ToString('N0') + ' bytes | ' + $count + ' files | ' + [math]::Round($sw.Elapsed.TotalSeconds, 1) + ' s | ' + $d.FullName) | Out-File -FilePath $out -Append -Encoding utf8
}
$sum = 0L
$count = 0
try {
  foreach ($f in [System.IO.Directory]::EnumerateFiles('E:\')) {
    try { $sum += (New-Object System.IO.FileInfo $f).Length; $count++ } catch {}
  }
} catch {}
('ROOTFILES | ' + $sum.ToString('N0') + ' bytes | ' + $count + ' files | E:\') | Out-File -FilePath $out -Append -Encoding utf8
'=== E: audit DONE ' + (Get-Date -Format 'yyyy-MM-dd HH:mm:ss') + ' ===' | Out-File -FilePath $out -Append -Encoding utf8
