$ErrorActionPreference = 'Continue'
$ProgressPreference = 'SilentlyContinue'
$hdrs = @{ 'User-Agent' = 'cipher-platform-research/1.0' }
$repos = @(
 'unsloth/GLM-4.7-Flash-GGUF',
 'unsloth/GLM-5.3-Flash-GGUF',
 'antirez/glm-5.3-flash-gguf',
 'peoplesmith/GLM-5.3-Flash-Maya-GGUF',
 'unsloth/GLM-4.5-Air-GGUF',
 'BoldingBuilds/GLM-5.3-Flash-Uncensored-GGUF',
 'unsloth/MiniMax-H3-GGUF',
 'Abiray/MiniMax-H3-Pruned-GGUF',
 'unsloth/MiniMax-M3.1-Flash-GGUF',
 'unsloth/MiniMax-M2.7-GGUF',
 'webmp3/Sakura-MiniMax-H3-Uncensored-GGUF',
 'bartowski/moonshotai_Kimi-Linear-48B-A3B-Instruct-GGUF',
 'mradermacher/Kimi-VL-A3B-Instruct-GGUF',
 'mradermacher/Qwen3.5-9B-Kimi-k3-Distilled-GGUF',
 'unsloth/Kimi-K3-GGUF',
 'stepfun-ai/Step-3.7-Flash-GGUF',
 'bartowski/stepfun-ai_Step-3.5-Flash-GGUF',
 'internlm/internlm3-8b-instruct-gguf',
 'ggml-org/GLM-4.6V-GGUF',
 'ggml-org/GLM-OCR-GGUF'
)
$out = @()
foreach ($id in $repos) {
  $rec = [ordered]@{ id = $id }
  try {
    $m = Invoke-RestMethod -Uri ('https://huggingface.co/api/models/' + $id) -Headers $hdrs -TimeoutSec 60
    $rec.downloads = $m.downloads
    $rec.likes = $m.likes
    $rec.created = $m.createdAt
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
    foreach ($f in $t) { if ($f.type -eq 'file' -and $f.path -match '(?i)\.gguf$') { $files += [pscustomobject]@{ p = $f.path; b = $f.size; gib = [math]::Round($f.size / 1GB, 3) } } }
    $rec.files = $files
  } catch { $rec.tree_err = $_.Exception.Message }
  $b0 = ''
  if ($rec.base_model) { $b0 = ($rec.base_model -split ';')[0].Trim() }
  if ($b0) {
    try {
      $cfg = Invoke-RestMethod -Uri ('https://huggingface.co/' + $b0 + '/raw/main/config.json') -Headers $hdrs -TimeoutSec 60
      $c = [ordered]@{}
      $c.model_type = $cfg.model_type
      $c.layers = $cfg.num_hidden_layers
      $c.hidden = $cfg.hidden_size
      $c.heads = $cfg.num_attention_heads
      $c.kv_heads = $cfg.num_key_value_heads
      $c.head_dim = $cfg.head_dim
      $c.n_routed_experts = $cfg.n_routed_experts
      $c.num_experts = $cfg.num_experts
      $c.experts_per_tok = $cfg.num_experts_per_tok
      $c.moe_inter = $cfg.moe_intermediate_size
      $c.sliding_window = $cfg.sliding_window
      $rec.cfg = $c
    } catch { $rec.cfg_err = $_.Exception.Message }
  }
  $out += [pscustomobject]$rec
  $hd = $null
  if ($rec.cfg) { $hd = $rec.cfg.head_dim; if (-not $hd -and $rec.cfg.hidden -and $rec.cfg.heads) { $hd = [int]($rec.cfg.hidden / $rec.cfg.heads) } }
  $kib = $null; $kvMib = $null
  if ($rec.cfg -and $rec.cfg.layers -and $rec.cfg.kv_heads -and $hd) {
    $bpt = [int64]$rec.cfg.layers * 2 * [int64]$rec.cfg.kv_heads * [int64]$hd * 2
    $kib = [math]::Round($bpt / 1024, 1)
    $kvMib = [math]::Round(($bpt * 8192) / 1MB, 1)
  }
  Write-Output ('{0} | lic={1} | base={2} | arch={3} | ctx={4} | L={5} kv={6} hd={7} exp={8}/{9} | {10} KiB/tok | {11} MiB@8k' -f $id, $rec.license, $rec.base_model, $rec.gguf_arch, $rec.gguf_ctx, $rec.cfg.layers, $rec.cfg.kv_heads, $hd, $rec.cfg.num_experts, $rec.cfg.experts_per_tok, $kib, $kvMib)
  if ($rec.files) {
    $sel = $rec.files | Where-Object { $_.p -match '(?i)(Q4_K_M|Q3_K_M|Q5_K_M|Q8_0|IQ4_XS|Q2_K|MXFP4|mmproj|mtp|eagle)' } | Sort-Object gib
    $shown = 0
    foreach ($f in $sel) { if ($shown -ge 8) { break }; if ($f.gib -le 22) { Write-Output ('    {0,-64} {1,7} GiB' -f $f.p, $f.gib); $shown++ } }
  }
}
$out | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath 'E:\cipher-platform\research\deep-verify-2026-12-07.json' -Encoding UTF8
Write-Output 'WROTE deep-verify-2026-12-07.json'
