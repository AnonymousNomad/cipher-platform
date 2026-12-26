$ErrorActionPreference = 'Continue'
$log = 'E:\cipher-platform\evidence\qwen4-download-20261219.log'
$dir = 'E:\models\qwen4-35b-a3b'
New-Item -ItemType Directory -Force -Path $dir | Out-Null
$base = 'https://huggingface.co/unsloth/Qwen4-35B-A3B-GGUF/resolve/main/UD-IQ3_XXS'
$files = @(
  @{ n='Qwen4-35B-A3B-UD-IQ3_XXS-00001-of-00002.gguf'; exp=17214963808 },
  @{ n='Qwen4-35B-A3B-UD-IQ3_XXS-00002-of-00002.gguf'; exp=11520258240 }
)
"[$(Get-Date -Format o)] QWEN4_DOWNLOAD_START" | Tee-Object -FilePath $log -Append
foreach ($f in $files) {
  $out = Join-Path $dir $f.n
  "[$(Get-Date -Format o)] BEGIN $($f.n) expected=$($f.exp)" | Tee-Object -FilePath $log -Append
  & curl.exe -L -C - --retry 8 --retry-delay 5 --retry-all-errors --connect-timeout 30 -o $out "$($base)/$($f.n)" 2>>$log
  $code = $LASTEXITCODE
  $len = if (Test-Path $out) { (Get-Item $out).Length } else { -1 }
  "[$(Get-Date -Format o)] END $($f.n) curl_exit=$code bytes=$len expected=$($f.exp) match=$($len -eq $f.exp)" | Tee-Object -FilePath $log -Append
}
"[$(Get-Date -Format o)] QWEN4_DOWNLOAD_COMPLETE" | Tee-Object -FilePath $log -Append
Get-ChildItem $dir | ForEach-Object { "$($_.Name) $($_.Length)" } | Tee-Object -FilePath $log -Append
