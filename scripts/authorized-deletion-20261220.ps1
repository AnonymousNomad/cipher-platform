# Owner-authorized deletion (2026-12-20, voice directive verbatim): "The training corpus can be
# deleted ... anything that's gonna do with models that we're not going to use inside the cipher
# platform could be deleted ... You'll find out what's safe to delete and delete it."
# KEEP LIST (hard guard - NEVER touched): gemma4-e4b (resident), lfm3-omni-2b (certified sensory),
# qwen4-35b-a3b (owner-elevated verified Qwen4 + fallback), swift-qwen4-35b-a3b (game-dev brain).
# Premises verified from MODEL_QUALIFICATION_TRACKER before deletion (recovery-archive lesson).
# Every action logged with drive-free deltas. Nothing outside these explicit lists is touched.
$ErrorActionPreference='SilentlyContinue'
$log = 'E:\cipher-platform\evidence\authorized-deletion-20261220.log'
function Log($m) { ('[' + (Get-Date -Format 'HH:mm:ss') + '] ' + $m) | Out-File -FilePath $log -Append -Encoding utf8 }
function FreeE { return (Get-PSDrive E).Free }
Log '=== authorized deletion start (owner room-making directive 2026-12-20) ==='
$free0 = FreeE
Log ('E: free before: ' + ('{0:N2}' -f ($free0/1GB)) + ' GB')

$keep = @('gemma4-e4b','lfm3-omni-2b','qwen4-35b-a3b','swift-qwen4-35b-a3b')
Log ('KEEP LIST (hard guard): ' + ($keep -join ', '))
$deleteModels = @(
  'gemma4-12b',
  'north-mini-code',
  'lfm2-2.6b-distill',
  'lfm2.5-1.2b-instruct',
  'aide-house',
  'deepseek-coder-1.3b-instruct',
  'deepseek-coder-v2-lite',
  'deepseek-r1-distill-qwen-1.5b',
  'edge-lab',
  'house-model',
  'lfm2.5-2.6b-qad-q4_0',
  'lfm2.5-230m-hf',
  'lfm2.5-thinking',
  'lfm3-1.7b',
  'mini-coder-4b-Q8',
  'official',
  'runtime'
)
foreach ($name in $deleteModels) {
  if ($keep -contains $name) { Log ('REFUSED (keep-list guard): ' + $name); continue }
  $p = Join-Path 'E:\models' $name
  if (Test-Path -LiteralPath $p) {
    Remove-Item -LiteralPath $p -Recurse -Force
    if (Test-Path -LiteralPath $p) { Log ('PARTIAL/FAILED: ' + $name) }
    else { Log ('DELETED model dir: ' + $name + '   (E: free now ' + ('{0:N2}' -f ((FreeE)/1GB)) + ' GB)') }
  } else { Log ('ALREADY GONE: ' + $name) }
}
foreach ($p in @('E:\training_pipeline','E:\colony_teacher','E:\colony_venv','E:\kimi train files')) {
  if (Test-Path -LiteralPath $p) {
    Remove-Item -LiteralPath $p -Recurse -Force
    if (Test-Path -LiteralPath $p) { Log ('PARTIAL/FAILED: ' + $p) }
    else { Log ('DELETED training corpus: ' + $p + '   (E: free now ' + ('{0:N2}' -f ((FreeE)/1GB)) + ' GB)') }
  } else { Log ('ALREADY GONE: ' + $p) }
}
if (Test-Path -LiteralPath 'E:\npm-cache') {
  Remove-Item -LiteralPath 'E:\npm-cache' -Recurse -Force
  Log ('DELETED npm-cache (regenerable; E: free now ' + ('{0:N2}' -f ((FreeE)/1GB)) + ' GB)')
}
foreach ($t in @('E:\Temp','E:\tmp')) {
  if (Test-Path -LiteralPath $t) {
    $cutoff = (Get-Date).AddDays(-30)
    $old = @(Get-ChildItem -LiteralPath $t -Recurse -File -Force | Where-Object { $_.LastWriteTime -lt $cutoff })
    foreach ($f in $old) { Remove-Item -LiteralPath $f.FullName -Force }
    Get-ChildItem -LiteralPath $t -Recurse -Directory -Force | Sort-Object { $_.FullName.Length } -Descending | ForEach-Object { if (@(Get-ChildItem -LiteralPath $_.FullName -Force).Count -eq 0) { Remove-Item -LiteralPath $_.FullName -Force } }
    Log ('CLEANED stale temp >30d in ' + $t + '   (E: free now ' + ('{0:N2}' -f ((FreeE)/1GB)) + ' GB)')
  }
}
$free1 = FreeE
Log ('=== done. E: free ' + ('{0:N2}' -f ($free0/1GB)) + ' -> ' + ('{0:N2}' -f ($free1/1GB)) + ' GB (delta ' + ('{0:N2}' -f (($free1-$free0)/1GB)) + ' GB) ===')
