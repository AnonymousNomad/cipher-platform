$ErrorActionPreference = 'Continue'
$log = 'E:\cipher-platform\evidence\qwen4-download-20261219.log'
$dir = 'E:\models\qwen4-35b-a3b'
$base = 'https://huggingface.co/unsloth/Qwen4-35B-A3B-GGUF/resolve/main/UD-IQ3_XXS'
$files = @(
  @{ n='Qwen4-35B-A3B-UD-IQ3_XXS-00001-of-00002.gguf'; exp=17214963808 },
  @{ n='Qwen4-35B-A3B-UD-IQ3_XXS-00002-of-00002.gguf'; exp=11520258240 }
)
"[$(Get-Date -Format o)] QWEN4_RESUME_PHASE2_START" | Tee-Object -FilePath $log -Append
foreach ($f in $files) {
  $out = Join-Path $dir $f.n
  for ($round = 1; $round -le 12; $round++) {
    $len = if (Test-Path $out) { (Get-Item $out).Length } else { 0 }
    if ($len -eq $f.exp) { break }
    "[$(Get-Date -Format o)] ROUND $round $($f.n) have=$len need=$($f.exp)" | Tee-Object -FilePath $log -Append
    & curl.exe -L -C - --retry 5 --retry-delay 5 --retry-all-errors --connect-timeout 30 --speed-time 60 --speed-limit 10000 -o $out "$($base)/$($f.n)" 2>>$log
    $code = $LASTEXITCODE
    $len2 = if (Test-Path $out) { (Get-Item $out).Length } else { 0 }
    "[$(Get-Date -Format o)] ROUND $round done exit=$code have=$len2" | Tee-Object -FilePath $log -Append
    if ($len2 -eq $f.exp) { break }
    Start-Sleep -Seconds 10
  }
  $final = if (Test-Path $out) { (Get-Item $out).Length } else { 0 }
  "[$(Get-Date -Format o)] SHARD_DONE $($f.n) final=$final expected=$($f.exp) match=$($final -eq $f.exp)" | Tee-Object -FilePath $log -Append
}
"[$(Get-Date -Format o)] QWEN4_RESUME_PHASE2_COMPLETE" | Tee-Object -FilePath $log -Append
