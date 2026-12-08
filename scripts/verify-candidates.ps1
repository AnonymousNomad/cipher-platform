$ErrorActionPreference = 'Continue'
$ProgressPreference = 'SilentlyContinue'
$H = @{ 'User-Agent' = 'cipher-platform-research/1.0' }
$repos = @('ibm-granite/granite-4.2-3b-GGUF','ggml-org/SmolLM3-3B-GGUF','unsloth/Phi-4-mini-instruct-GGUF','Tiiny/SmallThinker-4BA0.6B-Instruct-GGUF','ai21labs/AI21-Jamba-Reasoning-3B-GGUF','openbmb/MiniCPM5-1B-GGUF','unsloth/Apertus-8B-Instruct-2509-GGUF','arcee-ai/AFM-4.5B-GGUF','unsloth/granite-4.1-8b-GGUF','ISTA-DASLab/DeepSeek-V4.1-Flash-1017-GSQ-RCO-Coder-GGUF','Gaym/MiniCPM5-15B-A2.5B-Consumer-GGUF','IFM/Jais-3-3.7B-GGUF')
$out = @()
foreach ($id in $repos) {
  $rec = [ordered]@{ id=$id; license=''; base_model=''; files=@(); total_gb=0 }
  try {
    $rm = Invoke-WebRequest -Uri ('https://huggingface.co/' + $id + '/raw/main/README.md') -Headers $H -TimeoutSec 60 -UseBasicParsing
    $txt = $rm.Content
    if ($txt -match '(?ms)^---\r?\n(.*?)\r?\n---') {
      $fm = $matches[1]
      if ($fm -match '(?m)^license:\s*(\S.*)$') { $rec.license = $matches[1].Trim() }
      if ($fm -match '(?m)^base_model:\s*(\S.*)$') { $rec.base_model = $matches[1].Trim() }
      elseif ($fm -match '(?ms)^base_model:\s*\r?\n((?:[ \t]*-[ \t]*.+\r?\n)+)') {
        $rec.base_model = ((($matches[1] -split '\r?\n') | Where-Object { $_ -match '-' } | ForEach-Object { ($_ -replace '^[ \t]*-[ \t]*','').Trim() }) -join ',')
      }
    }
  } catch { $rec.license = 'README_FAIL' }
  try {
    $tree = Invoke-RestMethod -Uri ('https://huggingface.co/api/models/' + $id + '/tree/main?recursive=true') -Headers $H -TimeoutSec 90
    $files = @(); $tot = 0
    foreach ($f in $tree) {
      if ($f.type -eq 'file' -and $f.path -match '\.gguf$') {
        $files += ($f.path + '=' + [math]::Round($f.size/1GB,3))
        $tot += $f.size
      }
    }
    $rec.files = $files
    $rec.total_gb = [math]::Round($tot/1GB,2)
  } catch { $rec.files = @('TREE_FAIL') }
  $out += [pscustomobject]$rec
}
$out | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath 'E:\cipher-platform\research\candidates-verify-2026-12-07.json' -Encoding utf8
foreach ($r in $out) {
  Write-Output ('### ' + $r.id + ' | lic=' + $r.license + ' | base=' + $r.base_model + ' | ggufTotal=' + $r.total_gb + 'GB')
  $pick = @($r.files | Where-Object { $_ -match 'Q4_K_M|Q5_K_M|Q6_K|Q8_0|F16|BF16|Q4_0=|Q3_K_M' })
  if ($pick.Count -eq 0) { $pick = @($r.files | Select-Object -First 6) }
  foreach ($f in ($pick | Select-Object -First 10)) { Write-Output ('    ' + $f) }
}