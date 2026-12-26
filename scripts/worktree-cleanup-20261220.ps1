# Disciplined worktree cleanup (owner instruction 2026-12-20: make plenty of room on any
# drive, with discipline; some stuff stays). RULES:
# - A git worktree checkout is only removed when NOTHING unique is lost: every tracked
#   change is committed (branch lives in the main repo) and the only untracked entries,
#   if any, are exclusively under node_modules (regenerable by npm install).
# - CLEAN worktrees: removed with plain 'git worktree remove'.
# - node_modules-only-untracked: removed with --force (evidence logged), regenerable junk only.
# - Anything dirty in tracked files or non-node_modules untracked content: KEPT and listed.
# - Main checkouts are NEVER touched. No force anywhere else. Every action logged.
$ErrorActionPreference='SilentlyContinue'
$log = 'E:\cipher-platform\evidence\worktree-cleanup-20261220.log'
function Log($m) { ('[' + (Get-Date -Format 'HH:mm:ss') + '] ' + $m) | Out-File -FilePath $log -Append -Encoding utf8 }
$freeBefore = (Get-PSDrive E).Free
Log '=== worktree cleanup start ==='
Log ('E: free before: ' + ('{0:N2}' -f ($freeBefore/1GB)) + ' GB')

$mains = @(Get-ChildItem 'E:\' -Directory -Force | Where-Object {
  (-not ($_.Attributes -band [System.IO.FileAttributes]::ReparsePoint)) -and
  (Test-Path -LiteralPath (Join-Path $_.FullName '.git') -PathType Container)
} | Select-Object -ExpandProperty FullName)
Log ('main repos found: ' + $mains.Count)

$removed = 0; $forced = 0; $kept = 0; $failed = 0
foreach ($m in $mains) {
  $listRaw = @(git -C $m worktree list --porcelain 2>$null)
  if ($LASTEXITCODE -ne 0 -or $listRaw.Count -eq 0) { Log ('SKIP (no worktree list): ' + $m); continue }
  $entries = @()
  foreach ($l in $listRaw) { if ($l -match '^worktree (.+)$') { $entries += $Matches[1] } }
  $entries = $entries | Select-Object -Unique
  $mNorm = $m.Replace('/', '\').TrimEnd('\').ToLower()
  foreach ($p in $entries) {
    $pNorm = $p.Replace('/', '\').TrimEnd('\').ToLower()
    if ($pNorm -eq $mNorm) { continue }
    if (-not (Test-Path -LiteralPath $p)) { Log ('GONE (prune candidate): ' + $p); git -C $m worktree prune 2>$null | Out-Null; continue }
    $stLines = @(git -C $p status --porcelain 2>$null) | Where-Object { $_ -ne '' }
    $verdict = 'CLEAN'
    if ($stLines.Count -gt 0) {
      $verdict = 'DIRTY'
      $allNM = $true
      foreach ($l in $stLines) {
        if (-not ($l -match '^\?\? ')) { $allNM = $false; break }
        $pp = $l.Substring(3)
        if ($pp -notmatch 'node_modules') { $allNM = $false; break }
      }
      if ($allNM) { $verdict = 'UNTRACKED_NODE_MODULES_ONLY' }
    }
    if ($verdict -eq 'CLEAN') {
      $out = @(git -C $m worktree remove $p 2>&1)
      if ($LASTEXITCODE -eq 0) { $removed++; Log ('REMOVED (clean): ' + $p) }
      else { $failed++; Log ('FAILED (' + ($out -join ' | ') + '): ' + $p) }
    } elseif ($verdict -eq 'UNTRACKED_NODE_MODULES_ONLY') {
      Log ('EVIDENCE (untracked node_modules only, ' + $stLines.Count + ' entries, first 5): ' + (($stLines | Select-Object -First 5) -join ' ; '))
      $out = @(git -C $m worktree remove --force $p 2>&1)
      if ($LASTEXITCODE -eq 0) { $forced++; Log ('REMOVED (--force, regenerable node_modules only): ' + $p) }
      else { $kept++; Log ('KEPT after force-refusal: ' + $p) }
    } else {
      $kept++
      Log ('KEPT (dirty, ' + $stLines.Count + ' entries, first 8): ' + $p + ' :: ' + (($stLines | Select-Object -First 8) -join ' ; '))
    }
  }
  git -C $m worktree prune 2>$null | Out-Null
}
$freeAfter = (Get-PSDrive E).Free
Log '=== worktree cleanup done ==='
Log ('removed clean=' + $removed + ' removed forced=' + $forced + ' kept dirty=' + $kept + ' failed=' + $failed)
Log ('E: free after: ' + ('{0:N2}' -f ($freeAfter/1GB)) + ' GB (delta ' + ('{0:N2}' -f (($freeAfter-$freeBefore)/1GB)) + ' GB)')
