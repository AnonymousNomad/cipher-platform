$ErrorActionPreference = 'Continue'
$ProgressPreference = 'SilentlyContinue'
$H = @{ 'User-Agent' = 'cipher-platform-research/1.0' }
$bases = @('ibm-granite/granite-4.2-3b','HuggingFaceTB/SmolLM3-3B','microsoft/Phi-4-mini-instruct','PowerInfer/SmallThinker-4BA0.6B-Instruct','ai21labs/AI21-Jamba-Reasoning-3B','openbmb/MiniCPM5-1B','swiss-ai/Apertus-8B-Instruct-2509','arcee-ai/AFM-4.5B','ibm-granite/granite-4.1-8b','deepseek-ai/DeepSeek-V4.1-Flash-1017','openbmb/MiniCPM5-15B-A2.5B','inception42/Jais-3-3.7B')
$keep = 'layer|expert|head|hidden|vocab|window|rope|ssm|mamba|d_state|expand|conv|intermediate|router|top_k|kv|model_type|architectures'
$res = @()
foreach ($b in $bases) {
  $rec = [ordered]@{ base=$b; model_type=''; arch=''; fields=''; template_markers=''; config_ok=$false }
  try {
    $cfg = Invoke-RestMethod -Uri ('https://huggingface.co/' + $b + '/raw/main/config.json') -Headers $H -TimeoutSec 60
    $rec.config_ok = $true
    if ($cfg.model_type) { $rec.model_type = $cfg.model_type }
    if ($cfg.architectures) { $rec.arch = (@($cfg.architectures) -join ',') }
    $pairs = @()
    foreach ($p in $cfg.PSObject.Properties) {
      if ($p.Name -match $keep -and $p.Value -isnot [System.Object[]]) { $pairs += ($p.Name + '=' + $p.Value) }
    }
    $rec.fields = ($pairs -join ' ; ')
  } catch { $rec.fields = 'CONFIG_FAIL' }
  $markers = @()
  foreach ($src in @('tokenizer_config.json','chat_template.jinja')) {
    try {
      $t = (Invoke-WebRequest -Uri ('https://huggingface.co/' + $b + '/raw/main/' + $src) -Headers $H -TimeoutSec 45 -UseBasicParsing).Content
      foreach ($m in @('<|im_start|>','<|start_of_role|>','<|start_header_id|>','[INST]','<start_of_turn>','<|channel|>','<<SYS>>','<|begin_of_text|>','<|assistant|>','<|user|>')) {
        if ($t.Contains($m) -and ($markers -notcontains $m)) { $markers += $m }
      }
    } catch { }
  }
  $rec.template_markers = ($markers -join ' ')
  $res += [pscustomobject]$rec
}
$res | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath 'E:\cipher-platform\research\arch-metadata-2026-12-07.json' -Encoding utf8
foreach ($r in $res) {
  Write-Output ('### ' + $r.base + ' | type=' + $r.model_type + ' | arch=' + $r.arch + ' | tmpl=' + $r.template_markers)
  Write-Output ('    ' + $r.fields)
}

Write-Output '=== llama.dll arch-string presence (b11946) ==='
$dll = [System.IO.File]::ReadAllBytes('E:\covert-engine-r7\llama.dll')
$s = [System.Text.Encoding]::GetEncoding(28591).GetString($dll)
$names = @('granite','granitehybrid','granitemoe','graniteswitch','granite4','smallthinker','jamba','minicpm','minicpm5','apertus','arcee','jais','jais2','deepseek4','deepseek41','deepseek2','smollm3','phi3','phi4','lfm2','lfm3','gemma4','olmo2','exaone4','mistral4','glm5','minimax-m3','plamo3','bailingmoe3','falcon3','seed_oss','ernie4_5','hunyuan-dense','dots1','falcon-h1','cohere2','internlm2','stablelm2','mamba2','rwkv6','llama4','qwen35','prism','engram','maion-coder','kda')
$found = @(); $missing = @()
foreach ($n in $names) { if ($s.Contains($n)) { $found += $n } else { $missing += $n } }
Write-Output ('PRESENT: ' + ($found -join ' '))
Write-Output ('ABSENT: ' + ($missing -join ' '))