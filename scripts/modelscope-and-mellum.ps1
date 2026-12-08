$ErrorActionPreference = 'Continue'
$ProgressPreference = 'SilentlyContinue'
$H = @{ 'User-Agent' = 'cipher-platform-research/1.0' }
Write-Output '=== ModelScope direct repo probes ==='
$ms = @(
  'unsloth/granite-4.2-3b-GGUF','ibm-granite/granite-4.2-3b-GGUF','LLM-Research/granite-4.2-3b-GGUF',
  'unsloth/SmolLM3-3B-GGUF','LLM-Research/SmolLM3-3B-GGUF','ggml-org/SmolLM3-3B-GGUF',
  'ai21labs/AI21-Jamba-Reasoning-3B-GGUF','unsloth/AI21-Jamba-Reasoning-3B-GGUF',
  'openbmb/MiniCPM5-1B-GGUF','LLM-Research/MiniCPM5-1B-GGUF',
  'PowerInfer/SmallThinker-4BA0.6B-Instruct-GGUF','Tiiny/SmallThinker-4BA0.6B-Instruct-GGUF','unsloth/SmallThinker-4BA0.6B-Instruct-GGUF',
  'openbmb/MiniCPM5-15B-A2.5B-GGUF','unsloth/MiniCPM5-15B-A2.5B-GGUF'
)
foreach ($r in $ms) {
  try {
    $d = Invoke-RestMethod -Uri ('https://modelscope.cn/api/v1/models/' + $r) -Headers $H -TimeoutSec 45
    if ($d.Code -eq 200 -and $d.Data) {
      $n = 0; $tot = 0
      try {
        $f = Invoke-RestMethod -Uri ('https://modelscope.cn/api/v1/models/' + $r + '/repo/files?Recursive=true&Revision=master') -Headers $H -TimeoutSec 60
        foreach ($x in $f.Data.Files) { if ($x.Name -match '\.gguf$' -and $x.Type -eq 'file') { $n++; $tot += $x.Size } }
      } catch { }
      Write-Output ('MS_OK ' + $r + ' | ggufFiles=' + $n + ' | ggufTotal=' + [math]::Round($tot/1GB,2) + 'GB | lic=' + $d.Data.License)
    } else { Write-Output ('MS_NO ' + $r) }
  } catch { Write-Output ('MS_MISS ' + $r) }
}

Write-Output '=== ModelScope HTML search probe ==='
foreach ($q in @('granite-4.2','SmolLM3','SmallThinker')) {
  try {
    $h = (Invoke-WebRequest -Uri ('https://modelscope.cn/search?search=' + $q) -Headers $H -TimeoutSec 60 -UseBasicParsing).Content
    $ids = [regex]::Matches($h, 'models/([A-Za-z0-9_.\-]+/[A-Za-z0-9_.\-]+)') | ForEach-Object { $_.Groups[1].Value } | Sort-Object -Unique | Select-Object -First 12
    Write-Output ('MSSEARCH[' + $q + '] len=' + $h.Length + ' ids=' + ($ids -join ' '))
  } catch { Write-Output ('MSSEARCH_FAIL[' + $q + '] ' + $_.Exception.Message) }
}

Write-Output '=== Mellum (JetBrains code model) GGUF repos ==='
try {
  $mm = Invoke-RestMethod -Uri 'https://huggingface.co/api/models?filter=gguf&search=mellum&limit=25&full=true' -Headers $H -TimeoutSec 90
  foreach ($m in $mm) {
    $lic = 'none'; if ($m.tags) { $t = @($m.tags | Where-Object { $_ -like 'license:*' }); if ($t.Count -gt 0) { $lic = ($t -join ',') } }
    Write-Output ('  ' + ([datetime]$m.createdAt).ToString('yyyy-MM-dd') + ' | ' + $m.id + ' | dl=' + $m.downloads + ' | lk=' + $m.likes + ' | ' + $lic)
  }
} catch { Write-Output ('MELLUM_SEARCH_FAIL ' + $_.Exception.Message) }
try {
  $t3 = Invoke-RestMethod -Uri 'https://huggingface.co/api/models/tarekfurthy/Mellum2.1-12B-A2.5B-Thinking-trnr-Q2/tree/main?recursive=true' -Headers $H -TimeoutSec 90
  foreach ($f in $t3) { if ($f.path -match '\.gguf$') { Write-Output ('    ' + $f.path + '=' + [math]::Round($f.size/1GB,3)) } }
} catch { Write-Output 'MELLUM_TREE_FAIL' }