# node_modules sweep (safe tier - the biggest lever).
# RULE: only GIT WORKTREE checkouts qualify - .git must be a FILE (worktree link).
# Main repos (.git directory) are NEVER touched. node_modules is gitignored + regenerable
# (npm install rebuilds it); removing it changes no worktree's dirty/clean state and
# loses nothing unique. Covers E:\ top-level worktrees AND C:\CovertWorktrees\*.
# Every action logged with before/after. Locked files -> logged error, never forced past.
$ErrorActionPreference='SilentlyContinue'
$log = 'E:\cipher-platform\evidence\node-modules-sweep-20261220.log'
function Log($m) { ('[' + (Get-Date -Format 'HH:mm:ss') + '] ' + $m) | Out-File -FilePath $log -Append -Encoding utf8 }
function DirSize($p) { $s=0L; try { foreach ($f in [System.IO.Directory]::EnumerateFiles($p,'*',[System.IO.SearchOption]::AllDirectories)) { try { $s += (New-Object System.IO.FileInfo $f).Length } catch {} } } catch {}; return $s }
Log '=== node_modules sweep start (worktrees only; main repos untouched) ==='
$targets = @()
foreach ($root in @('E:\','C:\CovertWorktrees')) {
  if (-not (Test-Path -LiteralPath $root)) { continue }
  foreach ($d in Get-ChildItem -LiteralPath $root -Directory -Force) {
    if (Test-Path -LiteralPath (Join-Path $d.FullName '.git') -PathType Leaf) {
      if (Test-Path -LiteralPath (Join-Path $d.FullName 'node_modules') -PathType Container) { $targets += $d.FullName }
    }
  }
}
Log ('targets (worktree dirs carrying node_modules): ' + $targets.Count)
$freeBefore = (Get-PSDrive E).Free
$freeBeforeC = (Get-PSDrive C).Free
$total = 0L
foreach ($t in $targets) {
  $nm = Join-Path $t 'node_modules'
  if (-not (Test-Path -LiteralPath $nm)) { Log ('GONE (already removed): ' + $t); continue }
  $s = DirSize $nm
  $total += $s
  Log ('BEFORE ' + $nm + ': ' + ('{0:N2}' -f ($s/1GB)) + ' GB')
  try { Remove-Item -LiteralPath $nm -Recurse -Force -ErrorAction Stop; Log ('REMOVED: ' + $nm) }
  catch { Log ('ERROR (retry next pass): ' + $nm + ' :: ' + $_.Exception.Message) }
}
$freeAfter = (Get-PSDrive E).Free
$freeAfterC = (Get-PSDrive C).Free
Log ('=== done: ' + ('{0:N2}' -f ($total/1GB)) + ' GB targeted ===')
Log ('E: free ' + ('{0:N2}' -f ($freeBefore/1GB)) + ' -> ' + ('{0:N2}' -f ($freeAfter/1GB)) + ' GB | C: free ' + ('{0:N2}' -f ($freeBeforeC/1GB)) + ' -> ' + ('{0:N2}' -f ($freeAfterC/1GB)) + ' GB')
