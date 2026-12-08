$ErrorActionPreference = 'Continue'
$rows = Get-Content -LiteralPath 'E:\cipher-platform\research\lineup-verify-2026-12-07.json' -Raw | ConvertFrom-Json
$CARD_MIB = 6144
$OVERHEAD_MIB = 1100
$USABLE_MIB = $CARD_MIB - $OVERHEAD_MIB
$CTX = 8192
$out = @()
foreach ($r in $rows) {
  $c = $r.cfg
  $layers = $null; $kvh = $null; $hd = $null
  if ($c) {
    $layers = $c.layers
    $kvh = $c.kv_heads
    $hd = $c.head_dim
    if (-not $hd -and $c.hidden -and $c.heads) { $hd = [int]($c.hidden / $c.heads) }
  }
  $kib = $null; $kvMib = $null
  if ($layers -and $kvh -and $hd) {
    $bytesPerTok = [int64]$layers * 2 * [int64]$kvh * [int64]$hd * 2
    $kib = [math]::Round($bytesPerTok / 1024, 1)
    $kvMib = [math]::Round(($bytesPerTok * $CTX) / 1MB, 1)
  }
  $files = @()
  if ($r.files) {
    foreach ($f in $r.files) {
      if ($f.p -match '(?i)\.gguf$') { $files += [pscustomobject]@{ p = $f.p; gib = [math]::Round($f.b / 1GB, 3); b = $f.b } }
    }
  }
  $rec = [ordered]@{
    id = $r.id
    license = $r.license
    base_model = $r.base_model
    base_license = $r.base_license
    gguf_arch = $r.gguf_arch
    gguf_ctx = $r.gguf_ctx
    downloads = $r.downloads
    likes = $r.likes
    created = $r.created
    layers = $layers
    kv_heads = $kvh
    head_dim = $hd
    kv_kib_per_tok = $kib
    kv_mib_at_8k = $kvMib
    n_routed_experts = $c.n_routed_experts
    num_experts = $c.num_experts
    experts_per_tok = $c.experts_per_tok
    moe_inter = $c.moe_inter
    sliding_window = $c.sliding_window
    files = $files
    meta_err = $r.meta_err
    cfg_err = $r.cfg_err
  }
  $out += [pscustomobject]$rec
  $head = '{0} | lic={1} | base={2} | arch={3} | ctx={4} | L={5} kv={6} hd={7} | {8} KiB/tok | {9} MiB@8k' -f $r.id, $r.license, $r.base_license, $r.gguf_arch, $r.gguf_ctx, $layers, $kvh, $hd, $kib, $kvMib
  Write-Output $head
  $interesting = $files | Where-Object { $_.p -match '(?i)(Q4_K_M|Q3_K_M|Q5_K_M|Q6_K|Q8_0|IQ4_XS|IQ3_M|Q2_K|mmproj)' } | Sort-Object gib
  foreach ($f in $interesting) {
    $need = [math]::Round($f.gib * 1024 + $kvMib + $OVERHEAD_MIB, 0)
    $verdict = 'OUT'
    if ($f.p -match '(?i)mmproj') { $verdict = 'PROJECTOR' }
    elseif ($need -le $CARD_MIB) { $verdict = 'FULL_GPU' }
    elseif ($f.gib -le 11) { $verdict = 'PARTIAL_OFFLOAD' }
    Write-Output ('    {0,-58} {1,7} GiB  need~{2,5} MiB  {3}' -f $f.p, $f.gib, $need, $verdict)
  }
}
$out | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath 'E:\cipher-platform\research\fit-arithmetic-2026-12-07.json' -Encoding UTF8
Write-Output 'WROTE fit-arithmetic-2026-12-07.json'
