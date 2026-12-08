$ErrorActionPreference = 'Continue'
$ProgressPreference = 'SilentlyContinue'
$hdrs = @{ 'User-Agent' = 'cipher-platform-research/1.0' }
$repos = @(
 'unsloth/Qwen4-35B-A3B-GGUF',
 'unsloth/Qwen3.8-27B-GGUF',
 'unsloth/Qwen3.8-Flash-Next-GGUF',
 'unsloth/Qwen3.6-35B-A3B-GGUF',
 'unsloth/Qwen3.5-9B-GGUF',
 'unsloth/Qwen3.5-4B-GGUF',
 'Qwen/Qwen3-VL-8B-Instruct-GGUF',
 'netprojects/Qwen3.8-27B-opencode-adapted-GGUF',
 'AtomicChat/Qwen4-35B-A3B-Uncensored-GGUF',
 'huihui-ai/Huihui-Qwen3.8-27B-abliterated-GGUF',
 'unsloth/DeepSeek-V4.1-Flash-1017-GGUF',
 'Tensward/DeepSeek-V4.1-Flash-1017-Coding-2bit-GGUF',
 'CISCai/DeepSeek-Coder-V2-Lite-Instruct-SOTA-GGUF',
 'ccore/Qwen3.5-4B-3D-Coder',
 'Deadcracker23/LFM2.5-8B-A1B-Hermes-Agentic-Coder-Abliterated-v3-GGUF',
 'mradermacher/gpt-oss-coder-20b-i1-GGUF',
 'bartowski/granite-20b-code-instruct-GGUF',
 'Mungert/Strand-Rust-Coder-14B-v1-GGUF',
 'handy-computer/Qwen3-ASR-1.7B-gguf',
 'Serveurperso/Qwen3-TTS-GGUF'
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
    $rec.tags_sample = (@($m.tags | Where-Object { $_ -notlike 'license:*' }) | Select-Object -First 14) -join ','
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
    $rec.file_count = $files.Count
    if ($files.Count -gt 0) {
      $mn = ($files | Measure-Object -Property b -Minimum).Minimum
      $rec.smallest_bytes = $mn
      $rec.smallest_gib = [math]::Round($mn / 1GB, 3)
    }
  } catch { $rec.tree_err = $_.Exception.Message }
  $b0 = ''
  if ($rec.base_model) { $b0 = ($rec.base_model -split ';')[0].Trim() }
  $cfg = $null
  if ($b0) {
    try { $cfg = Invoke-RestMethod -Uri ('https://huggingface.co/' + $b0 + '/raw/main/config.json') -Headers $hdrs -TimeoutSec 60 } catch { $rec.cfg_err = $_.Exception.Message }
  }
  if ($cfg) {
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
    $c.full_attn_interval = $cfg.full_attention_interval
    $c.sliding_window_pattern = $cfg.sliding_window_pattern
    $c.has_layer_types = [bool]$cfg.layer_types
    $c.vocab = $cfg.vocab_size
    $c.kv_lora_rank = $cfg.kv_lora_rank
    $c.qk_rope_dim = $cfg.qk_rope_head_dim
    $rec.cfg = $c
  }
  $out += [pscustomobject]$rec
  $hd = $null
  if ($rec.cfg) { $hd = $rec.cfg.head_dim; if (-not $hd -and $rec.cfg.hidden -and $rec.cfg.heads) { $hd = [int]($rec.cfg.hidden / $rec.cfg.heads) } }
  $kib = $null; $kvMib = $null; $kvNote = ''
  if ($rec.cfg -and $rec.cfg.layers -and $rec.cfg.kv_heads -and $hd) {
    if ($rec.cfg.has_layer_types -or $rec.cfg.sliding_window -or $rec.cfg.full_attn_interval) { $kvNote = 'HYBRID/SWA' }
    if ($rec.cfg.kv_lora_rank) { $kvNote = 'MLA' }
    $bpt = [int64]$rec.cfg.layers * 2 * [int64]$rec.cfg.kv_heads * [int64]$hd * 2
    $kib = [math]::Round($bpt / 1024, 1)
    $kvMib = [math]::Round(($bpt * 8192) / 1MB, 1)
  }
  Write-Output ('=== {0}' -f $id)
  Write-Output ('    lic={0} | arch={1} | ctx={2} | dl={3} | created={4}' -f $rec.license, $rec.gguf_arch, $rec.gguf_ctx, $rec.downloads, $rec.created)
  Write-Output ('    base={0}' -f $rec.base_model)
  if ($rec.cfg) {
    Write-Output ('    cfg: type={0} L={1} hid={2} heads={3} kv={4} hd={5} exp={6}/{7} moe_inter={8} sw={9} fai={10} layer_types={11} vocab={12}' -f $rec.cfg.model_type, $rec.cfg.layers, $rec.cfg.hidden, $rec.cfg.heads, $rec.cfg.kv_heads, $hd, $rec.cfg.num_experts, $rec.cfg.experts_per_tok, $rec.cfg.moe_inter, $rec.cfg.sliding_window, $rec.cfg.full_attn_interval, $rec.cfg.has_layer_types, $rec.cfg.vocab)
  } else { Write-Output '    cfg: NONE (no base_model or config.json unreachable)' }
  Write-Output ('    KV naive: {0} KiB/tok | {1} MiB@8k | note={2}' -f $kib, $kvMib, $kvNote)
  Write-Output ('    files={0} smallest={1} GiB' -f $rec.file_count, $rec.smallest_gib)
  if ($rec.files) {
    $sel = $rec.files | Where-Object { $_.p -match '(?i)(Q4_K_M|Q3_K_M|Q3_K_S|Q5_K_M|Q8_0|IQ4_XS|IQ3|Q2_K|MXFP4|NVFP4|mmproj|mtp|eagle|2bit|1bit)' } | Sort-Object gib
    $shown = 0
    foreach ($f in $sel) { if ($shown -ge 7) { break }; Write-Output ('      {0,-66} {1,7} GiB' -f $f.p, $f.gib); $shown++ }
  }
}
$out | ConvertTo-Json -Depth 7 | Set-Content -LiteralPath 'E:\cipher-platform\research\newgen-verify-2026-12-07.json' -Encoding UTF8
Write-Output 'WROTE newgen-verify-2026-12-07.json'
