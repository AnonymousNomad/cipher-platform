$ErrorActionPreference = 'Continue'
$ProgressPreference = 'SilentlyContinue'
$hdrs = @{ 'User-Agent' = 'cipher-platform-research/1.0' }
$terms = @('moe','A3B','A2B','A1B','gpt-oss','granitemoe','bailingmoe','seed-oss','dots1','ernie','hunyuan','sparse','olmoe','llama4')
$seen = @{}
$rows = @()
foreach ($t in $terms) {
  try {
    $r = Invoke-RestMethod -Uri ('https://huggingface.co/api/models?filter=gguf&search=' + $t + '&sort=downloads&direction=-1&limit=40&full=true') -Headers $hdrs -TimeoutSec 90
    foreach ($m in $r) {
      if ($m.id -match '(?i)qwen') { continue }
      if ($seen.ContainsKey($m.id)) { continue }
      $seen[$m.id] = $true
      $lic = 'none'
      if ($m.tags) { $x = @($m.tags | Where-Object { $_ -like 'license:*' }); if ($x.Count -gt 0) { $lic = ($x -join ',') } }
      $date = '?'
      if ($m.createdAt) { try { $date = ([datetime]$m.createdAt).ToString('yyyy-MM-dd') } catch { } }
      $rows += [pscustomobject]@{ id = $m.id; dl = $m.downloads; likes = $m.likes; lic = $lic; date = $date; term = $t }
    }
  } catch { Write-Output ('TERM_FAIL ' + $t + ' ' + $_.Exception.Message) }
}
Write-Output '=== MoE-relevant GGUF repos found (Qwen excluded), by downloads ==='
$rows | Sort-Object dl -Descending | Select-Object -First 60 | ForEach-Object { Write-Output ('  ' + $_.date + ' | ' + $_.id + ' | dl=' + $_.dl + ' | lk=' + $_.likes + ' | ' + $_.lic + ' | via:' + $_.term) }
Write-Output '=== gpt-oss-20b quant availability ==='
foreach ($id in @('unsloth/gpt-oss-20b-GGUF','bartowski/gpt-oss-20b-GGUF','ggml-org/gpt-oss-20b-GGUF')) {
  try {
    $t2 = Invoke-RestMethod -Uri ('https://huggingface.co/api/models/' + $id + '/tree/main?recursive=true') -Headers $hdrs -TimeoutSec 90
    $g = @($t2 | Where-Object { $_.type -eq 'file' -and $_.path -match '(?i)\.gguf$' })
    Write-Output ('--- ' + $id + ' (' + $g.Count + ' gguf files)')
    $g | Sort-Object size | ForEach-Object { Write-Output ('    {0,-60} {1,8} GiB' -f $_.path, [math]::Round($_.size / 1GB, 3)) }
  } catch { Write-Output ('--- ' + $id + ' FAIL ' + $_.Exception.Message) }
}
$rows | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath 'E:\cipher-platform\research\moe-sweep-2026-12-07.json' -Encoding UTF8
Write-Output 'WROTE moe-sweep-2026-12-07.json'
