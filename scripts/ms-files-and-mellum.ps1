$ErrorActionPreference = 'Continue'
$ProgressPreference = 'SilentlyContinue'
$hdrs = @{ 'User-Agent' = 'cipher-platform-research/1.0' }
Write-Output '=== ModelScope file listing, verbatim ==='
foreach ($r in @('ibm-granite/granite-4.2-3b-GGUF','openbmb/MiniCPM5-1B-GGUF','PowerInfer/SmallThinker-4BA0.6B-Instruct-GGUF')) {
  Write-Output ('--- ' + $r)
  foreach ($suffix in @('/repo/files?Recursive=true&Revision=master','/repo/files?Revision=master')) {
    try {
      $fl = Invoke-RestMethod -Uri ('https://modelscope.cn/api/v1/models/' + $r + $suffix) -Headers $hdrs -TimeoutSec 60
      $files = @($fl.Data.Files)
      Write-Output ('    ' + $suffix + ' -> entries=' + $files.Count)
      $byType = $files | Group-Object Type | ForEach-Object { $_.Name + ':' + $_.Count }
      Write-Output ('    types=' + ($byType -join ' '))
      $gg = @($files | Where-Object { $_.Name -match '\.gguf$' })
      Write-Output ('    ggufNamed=' + $gg.Count)
      foreach ($x in ($files | Select-Object -First 8)) { Write-Output ('      ' + $x.Type + ' | ' + $x.Name + ' | ' + $x.Size) }
    } catch { Write-Output ('    FAIL ' + $suffix + ' :: ' + $_.Exception.Message) }
  }
}

Write-Output '=== Mellum GGUF repos (HF) ==='
try {
  $mm = Invoke-RestMethod -Uri 'https://huggingface.co/api/models?filter=gguf&search=mellum&limit=25&full=true' -Headers $hdrs -TimeoutSec 90
  foreach ($m in $mm) {
    $lic = 'none'; if ($m.tags) { $t = @($m.tags | Where-Object { $_ -like 'license:*' }); if ($t.Count -gt 0) { $lic = ($t -join ',') } }
    Write-Output ('  ' + ([datetime]$m.createdAt).ToString('yyyy-MM-dd') + ' | ' + $m.id + ' | dl=' + $m.downloads + ' | lk=' + $m.likes + ' | ' + $lic)
  }
} catch { Write-Output ('MELLUM_SEARCH_FAIL ' + $_.Exception.Message) }
try {
  $t3 = Invoke-RestMethod -Uri 'https://huggingface.co/api/models/tarekfurthy/Mellum2.1-12B-A2.5B-Thinking-trnr-Q2/tree/main?recursive=true' -Headers $hdrs -TimeoutSec 90
  foreach ($f in $t3) { if ($f.path -match '\.gguf$') { Write-Output ('    ' + $f.path + '=' + [math]::Round($f.size/1GB,3)) } }
} catch { Write-Output ('MELLUM_TREE_FAIL ' + $_.Exception.Message) }