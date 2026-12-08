$ErrorActionPreference = 'Continue'
$ProgressPreference = 'SilentlyContinue'
$H = @{ 'User-Agent' = 'cipher-platform-research/1.0' }
$pairs = @(
  @('ibm-granite/granite-4.2-3b-GGUF','ibm-granite/granite-4.2-3b'),
  @('ggml-org/SmolLM3-3B-GGUF','HuggingFaceTB/SmolLM3-3B'),
  @('unsloth/Phi-4-mini-instruct-GGUF','microsoft/Phi-4-mini-instruct'),
  @('Tiiny/SmallThinker-4BA0.6B-Instruct-GGUF','PowerInfer/SmallThinker-4BA0.6B-Instruct'),
  @('ai21labs/AI21-Jamba-Reasoning-3B-GGUF','ai21labs/AI21-Jamba-Reasoning-3B'),
  @('openbmb/MiniCPM5-1B-GGUF','openbmb/MiniCPM5-1B'),
  @('unsloth/Apertus-8B-Instruct-2509-GGUF','swiss-ai/Apertus-8B-Instruct-2509'),
  @('arcee-ai/AFM-4.5B-GGUF','arcee-ai/AFM-4.5B'),
  @('Gaym/MiniCPM5-15B-A2.5B-Consumer-GGUF','openbmb/MiniCPM5-15B-A2.5B'),
  @('ISTA-DASLab/DeepSeek-V4.1-Flash-1017-GSQ-RCO-Coder-GGUF','deepseek-ai/DeepSeek-V4.1-Flash-1017')
)
$res = @()
foreach ($p in $pairs) {
  $id = $p[0]; $base = $p[1]
  $rec = [ordered]@{ id=$id; base=$base; gguf=''; tmpl_head=''; tmpl_src='' }
  try {
    $m = Invoke-RestMethod -Uri ('https://huggingface.co/api/models/' + $id + '?expand[]=gguf') -Headers $H -TimeoutSec 60
    if ($m.gguf) { $rec.gguf = ($m.gguf | ConvertTo-Json -Compress -Depth 5) }
  } catch { $rec.gguf = 'GGUFMETA_FAIL' }
  $tpl = ''; $src = ''
  try {
    $tc = Invoke-RestMethod -Uri ('https://huggingface.co/' + $base + '/raw/main/tokenizer_config.json') -Headers $H -TimeoutSec 60
    if ($tc.chat_template) { $tpl = [string]$tc.chat_template; $src = 'tokenizer_config.json' }
  } catch { }
  if (-not $tpl) {
    try {
      $tpl = (Invoke-WebRequest -Uri ('https://huggingface.co/' + $base + '/raw/main/chat_template.jinja') -Headers $H -TimeoutSec 45 -UseBasicParsing).Content
      $src = 'chat_template.jinja'
    } catch { }
  }
  if ($tpl) {
    $flat = ($tpl -replace '\s+',' ')
    if ($flat.Length -gt 260) { $flat = $flat.Substring(0,260) }
    $rec.tmpl_head = $flat; $rec.tmpl_src = $src
  } else { $rec.tmpl_head = 'NO_TEMPLATE_FOUND'; $rec.tmpl_src = '-' }
  $res += [pscustomobject]$rec
}
$res | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath 'E:\cipher-platform\research\gguf-and-template-2026-12-07.json' -Encoding utf8
foreach ($r in $res) {
  Write-Output ('### ' + $r.id)
  Write-Output ('    gguf=' + $r.gguf)
  Write-Output ('    tmpl[' + $r.tmpl_src + ']=' + $r.tmpl_head)
}

Write-Output '=== SmallThinker full gguf list ==='
try { $t = Invoke-RestMethod -Uri 'https://huggingface.co/api/models/Tiiny/SmallThinker-4BA0.6B-Instruct-GGUF/tree/main?recursive=true' -Headers $H -TimeoutSec 90; foreach ($f in $t) { if ($f.path -match '\.gguf$') { Write-Output ('    ' + $f.path + '=' + [math]::Round($f.size/1GB,3)) } } } catch { Write-Output 'TREE_FAIL' }
Write-Output '=== DeepSeek V4.1 Flash full gguf list ==='
try { $t2 = Invoke-RestMethod -Uri 'https://huggingface.co/api/models/ISTA-DASLab/DeepSeek-V4.1-Flash-1017-GSQ-RCO-Coder-GGUF/tree/main?recursive=true' -Headers $H -TimeoutSec 90; foreach ($f in $t2) { if ($f.path -match '\.gguf$') { Write-Output ('    ' + $f.path + '=' + [math]::Round($f.size/1GB,3)) } } } catch { Write-Output 'TREE_FAIL2' }