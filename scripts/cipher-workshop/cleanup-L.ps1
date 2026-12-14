# Cipher resource recovery — L: cleanup.
# Every item here was authorized for deletion. pagefile.sys, System Volume
# Information and the recycle bin are handled separately (system-owned).

$ErrorActionPreference = 'SilentlyContinue'
$log = 'E:\pc-manager\artifacts\cipher-workshop\cleanup-L.log'
function Write-Log($m) { "$(Get-Date -Format o) $m" | Tee-Object -FilePath $log -Append }

$before = (Get-CimInstance Win32_LogicalDisk -Filter "DeviceID='L:'").FreeSpace
Write-Log ("L free BEFORE = {0:N2} GB" -f ($before / 1GB))

$empty = 'E:\pip_temp\opencode\empty'
New-Item -ItemType Directory -Path $empty -Force | Out-Null

$targets = @(
  'L:\gradle-home',
  'L:\llama-cpp',
  'L:\minimax Desk',
  'L:\models',
  'L:\modelscope',
  'L:\storage-hold',
  'L:\tmp',
  'L:\Program Files',
  'L:\WindowsApps',
  'L:\GTA 5'
)

foreach ($t in $targets) {
  if (-not (Test-Path -LiteralPath $t)) { continue }
  $sw = [Diagnostics.Stopwatch]::StartNew()
  # robocopy /MIR from an empty source is the fastest way to empty a large tree.
  cmd /c "robocopy `"$empty`" `"$t`" /MIR /NFL /NDL /NJH /NJS /NC /NS /NP /R:0 /W:0 >nul 2>&1"
  Remove-Item -LiteralPath $t -Recurse -Force -ErrorAction SilentlyContinue
  $sw.Stop()
  $free = (Get-CimInstance Win32_LogicalDisk -Filter "DeviceID='L:'").FreeSpace
  Write-Log ("cleared {0} in {1:N1}s -> free {2:N2} GB" -f $t, $sw.Elapsed.TotalSeconds, ($free / 1GB))
}

foreach ($f in @(
  'L:\DeepSeek-V4-Pro-Qwen3.5-4B.Q4_K_M.gguf',
  'L:\wsl_ubuntu_backup.tar',
  'L:\Network - Shortcut.lnk',
  'L:\.GamingRoot'
)) {
  if (Test-Path -LiteralPath $f) {
    Remove-Item -LiteralPath $f -Force -ErrorAction SilentlyContinue
    Write-Log "cleared $f"
  }
}

$after = (Get-CimInstance Win32_LogicalDisk -Filter "DeviceID='L:'").FreeSpace
Write-Log ("L free AFTER = {0:N2} GB (reclaimed {1:N2} GB)" -f ($after / 1GB), (($after - $before) / 1GB))
Write-Log 'DONE'
