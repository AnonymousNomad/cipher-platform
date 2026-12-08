$ErrorActionPreference = 'Continue'
$ProgressPreference = 'SilentlyContinue'
$hdrs = @{ 'User-Agent' = 'cipher-platform-research/1.0' }
$repos = @(
 'yuxinlu1/gemma-4-12B-coder-fable5-composer2.5-v1-GGUF',
 'yuxinlu1/gemma-4-12B-agentic-fable5-composer2.5-v2-3.5x-tau2-GGUF',
 'Tesslate/OmniCoder-9B-GGUF',
 'bartowski/Kwaipilot_KAT-Coder-V2.5-Dev-GGUF',
 'ccore/Inkling-2-Mini-3D-Coder',
 'bartowski/DeepSeek-Coder-V2-Lite-Instruct-GGUF',
 'unsloth/DeepSeek-V4-Flash-0731-GGUF',
 'antirez/deepseek-v4-gguf',
 'peculiar-ragdoll/Tiel-Coder-35B-A3B-GGUF',
 'unsloth/Kimi-K2.7-Code-GGUF',
 'ibm-granite/granite-vision-4.1-4b-GGUF',
 'ibm-granite/granite-vision-5.0-4b-GGUF',
 'taronaeo/Granite-4.0-3B-Vision-BE-GGUF',
 'LiquidAI/LFM2.5-VL-3B-GGUF',
 'LiquidAI/LFM3-VL-2B-GGUF',
 'bartowski/LingSante-3.1-air-VL-GGUF',
 'PaddlePaddle/PaddleOCR-VL-1.6-GGUF',
 'openbmb/MiniCPM-V-4.7-35B-A3B-gguf',
 'LiquidAI/LFM3-Audio-2B-GGUF',
 'ibm-granite/granite-speech-5.0-2b-GGUF',
 'handy-computer/whisper-large-v3-turbo-gguf',
 'cstr/kokoro-voices-GGUF',
 'AtomicChat/Inkling-2-Mini-Uncensored-GGUF',
 'mradermacher/Ornith-1.5-9B-uncensored-GGUF',
 'AtomicChat/LFM2.5-24B-A2B-Uncensored-GGUF',
 'Kujira/Underdog-Saluki-27B-1.0-MTP-Abliterated-GGUF',
 'huihui-ai/Huihui-GLM-5.3-Flash-abliterated-GGUF',
 'DavidAU/OpenAi-GPT-oss-20b-HERETIC-uncensored-NEO-Imatrix-gguf',
 'huihui-ai/Huihui-DeepSeek-V4-Flash-Vision-Exp-abliterated-GGUF',
 'HauhauCS/Gemma4-12B-QAT-Uncensored-HauhauCS-Balanced'
)
$out = @()
foreach ($id in $repos) {
  $rec = [ordered]@{ id = $id }
  try {
    $m = Invoke-RestMethod -Uri ('https://huggingface.co/api/models/' + $id) -Headers $hdrs -TimeoutSec 60
    $rec.created = $m.createdAt
    $rec.downloads = $m.downloads
    $rec.likes = $m.likes
    $rec.pipeline = $m.pipeline_tag
    $lic = ''
    if ($m.cardData -and $m.cardData.license) { $lic = [string]$m.cardData.license }
    if (-not $lic -and $m.tags) { $x = @($m.tags | Where-Object { $_ -like 'license:*' }); if ($x.Count -gt 0) { $lic = ($x -join ',') } }
    $rec.license = $lic
    $bm = ''
    if ($m.cardData -and $m.cardData.base_model) { $bm = (@($m.cardData.base_model) -join ';') }
    $rec.base_model = $bm
  } catch { $rec.meta_err = $_.Exception.Message }
  try {
    $g = Invoke-RestMethod -Uri ('https://huggingface.co/api/models/' + $id + '?expand[]=gguf') -Headers $hdrs -TimeoutSec 60
    if ($g.gguf) { $rec.gguf_arch = $g.gguf.architecture; $rec.gguf_ctx = $g.gguf.context_length }
  } catch { $rec.gguf_err = $_.Exception.Message }
  try {
    $t = Invoke-RestMethod -Uri ('https://huggingface.co/api/models/' + $id + '/tree/main?recursive=true') -Headers $hdrs -TimeoutSec 90
    $files = @()
    foreach ($f in $t) { if ($f.type -eq 'file') { $files += [pscustomobject]@{ p = $f.path; b = $f.size } } }
    $rec.files = $files
  } catch { $rec.tree_err = $_.Exception.Message }
  $b0 = ''
  if ($rec.base_model) { $b0 = ($rec.base_model -split ';')[0].Trim() }
  if ($b0) {
    try {
      $bmeta = Invoke-RestMethod -Uri ('https://huggingface.co/api/models/' + $b0) -Headers $hdrs -TimeoutSec 60
      $bl = ''
      if ($bmeta.cardData -and $bmeta.cardData.license) { $bl = [string]$bmeta.cardData.license }
      if (-not $bl -and $bmeta.tags) { $y = @($bmeta.tags | Where-Object { $_ -like 'license:*' }); if ($y.Count -gt 0) { $bl = ($y -join ',') } }
      $rec.base_license = $bl
    } catch { $rec.base_meta_err = $_.Exception.Message }
    try {
      $cfg = Invoke-RestMethod -Uri ('https://huggingface.co/' + $b0 + '/raw/main/config.json') -Headers $hdrs -TimeoutSec 60
      $c = [ordered]@{}
      $c.model_type = $cfg.model_type
      $c.layers = $cfg.num_hidden_layers
      $c.hidden = $cfg.hidden_size
      $c.heads = $cfg.num_attention_heads
      $c.kv_heads = $cfg.num_key_value_heads
      $c.head_dim = $cfg.head_dim
      $c.inter = $cfg.intermediate_size
      $c.vocab = $cfg.vocab_size
      $c.n_routed_experts = $cfg.n_routed_experts
      $c.num_experts = $cfg.num_experts
      $c.experts_per_tok = $cfg.num_experts_per_tok
      $c.moe_inter = $cfg.moe_intermediate_size
      $c.sliding_window = $cfg.sliding_window
      $rec.cfg = $c
    } catch { $rec.cfg_err = $_.Exception.Message }
  }
  if ($rec.license -and $rec.license -notmatch '^(apache-2.0|mit|bsd-3-clause|cc0-1.0|cc-by-4.0)$') {
    try {
      $rm = Invoke-WebRequest -Uri ('https://huggingface.co/' + $id + '/raw/main/README.md') -Headers $hdrs -TimeoutSec 60 -UseBasicParsing
      $len = [Math]::Min(3500, $rm.Content.Length)
      $rec.readme_head = $rm.Content.Substring(0, $len)
    } catch { $rec.readme_err = $_.Exception.Message }
  }
  $out += [pscustomobject]$rec
  Write-Output ('DONE ' + $id)
}
$out | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath 'E:\cipher-platform\research\lineup-verify-2026-12-07.json' -Encoding UTF8
Write-Output 'WROTE lineup-verify-2026-12-07.json'
