$ErrorActionPreference = 'Continue'
$ProgressPreference = 'SilentlyContinue'
$hdrs = @{ 'User-Agent' = 'cipher-platform-research/1.0' }
Write-Output '=== LOCAL: coding/SE/agent candidates already in the sweep evidence ==='
try {
  $rows = Get-Content -LiteralPath 'E:\cipher-platform\research\hf-sweep-2026-12-07.json' -Raw | ConvertFrom-Json
  $sel = $rows | Where-Object { $_.id -match '(?i)coder|code|deepseek|agent|tool|debug|dev' -and $_.id -notmatch '(?i)qwen' }
  $sel | Sort-Object likes -Descending | Select-Object -First 45 | ForEach-Object {
    Write-Output ('  ' + $_.date + ' | ' + $_.id + ' | dl=' + $_.dl + ' | lk=' + $_.likes + ' | ' + $_.lic + ' | ' + $_.hint + ' | q=' + $_.quants)
  }
} catch { Write-Output ('LOCAL_FAIL ' + $_.Exception.Message) }

Write-Output '=== NETWORK: vision / audio / uncensored / omni GGUF repos ==='
$terms = @('vision','vl','multimodal','audio','speech','whisper','tts','voice','uncensored','abliterated','heretic','dolphin','omni')
foreach ($t in $terms) {
  try {
    $r = Invoke-RestMethod -Uri ('https://huggingface.co/api/models?filter=gguf&search=' + $t + '&sort=downloads&direction=-1&limit=40&full=true') -Headers $hdrs -TimeoutSec 120
    $out = @()
    foreach ($m in $r) {
      if ($m.id -match '(?i)qwen') { continue }
      $lic = 'none'; if ($m.tags) { $x = @($m.tags | Where-Object { $_ -like 'license:*' }); if ($x.Count -gt 0) { $lic = ($x -join ',') } }
      $date = '?'; if ($m.createdAt) { try { $date = ([datetime]$m.createdAt).ToString('yyyy-MM-dd') } catch { } }
      $out += ('  ' + $date + ' | ' + $m.id + ' | dl=' + $m.downloads + ' | lk=' + $m.likes + ' | ' + $lic)
    }
    Write-Output ('--- term:' + $t + ' (' + @($r).Count + ' fetched) ---')
    $out | Select-Object -First 12 | ForEach-Object { Write-Output $_ }
  } catch { Write-Output ('--- term:' + $t + ' FAILED ' + $_.Exception.Message) }
}