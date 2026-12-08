$ErrorActionPreference = 'Continue'
$ProgressPreference = 'SilentlyContinue'
$hdrs = @{ 'User-Agent' = 'cipher-platform-research/1.0' }
$repos = @(
 'unsloth/Qwen3-Coder-30B-A3B-Instruct-GGUF',
 'mradermacher/Huihui-Qwen3-Coder-30B-A3B-Instruct-abliterated-i1-GGUF',
 'unsloth/Qwen3.5-35B-A3B-GGUF',
 'empero-ai/Qwen3.8-35B-A3B-Distill-GGUF',
 'ggml-org/NVIDIA-Nemotron-3.5-Lightning-30B-A3B-GGUF',
 'AtomicChat/LFM2.5-24B-A2B-Uncensored-GGUF',
 'mradermacher/Cyber-Ornith-1.5-9B-OBLITERATED-i1-GGUF',
 'RavichandranJ/Dolphin3-Cyber-8B-GGUF',
 'peculiar-ragdoll/Cyber-Tiel-Coder-35B-A3B-GGUF-MTP',
 'huihui-ai/Huihui-CyberStrike-OffSec-35B-abliterated-GGUF',
 'mradermacher/GPT-OSS-Cybersecurity-20B-Merged-i1-GGUF',
 'UraionLabs/Uraion-Cyber-V1.0-GGUF',
 'philbert440/Qwen3.8-27B-Uncensored-Cyber-GGUF'
)
$out = @()
foreach ($id in $repos) {
  $rec = [ordered]@{ id = $id }
  $m = $null
  for($try=1; $try -le 4 -and -not $m; $try++){
    try { $m = Invoke-RestMethod -Uri ('https://huggingface.co/api/models/' + $id) -Headers $hdrs -TimeoutSec 60 } catch { if($try -lt 4){ Start-Sleep -Seconds 15 } else { $rec.meta_err = $_.Exception.Message } }
  }
  if ($m) {
    $rec.downloads = $m.downloads
    $rec.created = $m.createdAt
    $lic = ''
    if ($m.cardData -and $m.cardData.license) { $lic = [string]$m.cardData.license }
    if (-not $lic -and $m.tags) { $x = @($m.tags | Where-Object { $_ -like 'license:*' }); if ($x.Count -gt 0) { $lic = ($x -join ',') } }
    $rec.license = $lic
    $bm = ''
    if ($m.cardData -and $m.cardData.base_model) { $bm = (@($m.cardData.base_model) -join ';') }
    $rec.base_model = $bm
  }
  try {
    $g = Invoke-RestMethod -Uri ('https://huggingface.co/api/models/' + $id + '?expand[]=gguf') -Headers $hdrs -TimeoutSec 60
    if ($g.gguf) { $rec.gguf_arch = $g.gguf.architecture; $rec.gguf_ctx = $g.gguf.context_length }
  } catch { $rec.gguf_err = $_.Exception.Message }
  $t = $null
  for($try=1; $try -le 4 -and -not $t; $try++){
    try { $t = Invoke-RestMethod -Uri ('https://huggingface.co/api/models/' + $id + '/tree/main?recursive=true') -Headers $hdrs -TimeoutSec 90 } catch { if($try -lt 4){ Start-Sleep -Seconds 15 } else { $rec.tree_err = $_.Exception.Message } }
  }
  if ($t) {
    $files = @()
    foreach ($f in $t) { if ($f.type -eq 'file' -and $f.path -match '(?i)\.gguf$') { $files += [pscustomobject]@{ p = $f.path; b = $f.size; gib = [math]::Round($f.size / 1GB, 3) } } }
    $rec.files = $files
    $w = @($files | Where-Object { $_.p -notmatch '(?i)mmproj|mtp|dspark|eagle|imatrix' })
    if ($w.Count -gt 0) { $rec.smallest_weight_gib = ($w | Sort-Object b | Select-Object -First 1).gib; $rec.weight_file_count = $w.Count }
  }
  $b0 = ''
  if ($rec.base_model) { $b0 = ($rec.base_model -split ';')[0].Trim() }
  $cfg = $null
  if ($b0) {
    try { $cfg = Invoke-RestMethod -Uri ('https://huggingface.co/' + $b0 + '/raw/main/config.json') -Headers $hdrs -TimeoutSec 60 } catch { $rec.cfg_err = $_.Exception.Message }
  }
  if ($cfg) {
    $src = $cfg
    if (-not $cfg.num_hidden_layers -and $cfg.text_config) { $src = $cfg.text_config }
    $c = [ordered]@{}
    $c.model_type = $cfg.model_type
    $c.layers = $src.num_hidden_layers
    $c.hidden = $src.hidden_size
    $c.heads = $src.num_attention_heads
    $c.kv_heads = $src.num_key_value_heads
    $c.head_dim = $src.head_dim
    $c.num_experts = $src.num_experts
    $c.experts_per_tok = $src.num_experts_per_tok
    $c.n_routed = $src.n_routed_experts
    $c.moe_inter = $src.moe_intermediate_size
    $c.sliding_window = $src.sliding_window
    $c.hybrid = [bool]($src.layer_types -or $src.linear_num_key_heads -or $src.mamba_ssm_dtype -or $src.full_attention_interval)
    $c.kv_lora_rank = $src.kv_lora_rank
    $c.vocab = $src.vocab_size
    $rec.cfg = $c
  }
  $out += [pscustomobject]$rec
  $hd = $null
  if ($rec.cfg) { $hd = $rec.cfg.head_dim; if (-not $hd -and $rec.cfg.hidden -and $rec.cfg.heads) { $hd = [int]($rec.cfg.hidden / $rec.cfg.heads) } }
  $kib = $null; $kvMib = $null; $kvNote = ''
  if ($rec.cfg -and $rec.cfg.layers -and $rec.cfg.kv_heads -and $hd) {
    if ($rec.cfg.kv_lora_rank) { $kvNote = 'MLA' } elseif ($rec.cfg.hybrid) { $kvNote = 'HYBRID' }
    $bpt = [int64]$rec.cfg.layers * 2 * [int64]$rec.cfg.kv_heads * [int64]$hd * 2
    $kib = [math]::Round($bpt / 1024, 1)
    $kvMib = [math]::Round(($bpt * 8192) / 1MB, 1)
  }
  Write-Output ('=== ' + $id)
  Write-Output ('    lic={0} | arch={1} | ctx={2} | dl={3} | created={4}' -f $rec.license, $rec.gguf_arch, $rec.gguf_ctx, $rec.downloads, $rec.created)
  Write-Output ('    base={0}' -f $rec.base_model)
  if ($rec.cfg) {
    Write-Output ('    cfg: type={0} L={1} hid={2} heads={3} kv={4} hd={5} exp={6}/{7} n_routed={8} moe_inter={9} sw={10} hybrid={11} vocab={12}' -f $rec.cfg.model_type, $rec.cfg.layers, $rec.cfg.hidden, $rec.cfg.heads, $rec.cfg.kv_heads, $hd, $rec.cfg.num_experts, $rec.cfg.experts_per_tok, $rec.cfg.n_routed, $rec.cfg.moe_inter, $rec.cfg.sliding_window, $rec.cfg.hybrid, $rec.cfg.vocab)
  } else { Write-Output '    cfg: NONE' }
  Write-Output ('    KV naive: {0} KiB/tok | {1} MiB@8k | note={2}' -f $kib, $kvMib, $kvNote)
  Write-Output ('    weight files={0} smallest={1} GiB' -f $rec.weight_file_count, $rec.smallest_weight_gib)
  if ($rec.files) {
    $w = @($rec.files | Sort-Object gib)
    $shown = 0
    foreach ($f in $w) { if ($shown -ge 6) { break }; Write-Output ('      {0,-64} {1,7} GiB' -f $f.p, $f.gib); $shown++ }
  }
  Start-Sleep -Seconds 3
}
$out | ConvertTo-Json -Depth 7 | Set-Content -LiteralPath 'E:\cipher-platform\research\round4-verify-2026-12-07.json' -Encoding UTF8
Write-Output 'WROTE round4-verify-2026-12-07.json'
