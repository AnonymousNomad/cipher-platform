$ErrorActionPreference = 'Continue'
$out = 'E:\cipher-platform\evidence\qwen4-shards-sha256-20261219.txt'
$pairs = @(
  @{ f = 'E:\models\qwen4-35b-a3b\Qwen4-35B-A3B-UD-IQ3_XXS-00001-of-00002.gguf'; pub = 'baf836c679dd4613b4a91948a70e9aa7ca7ce4f5195083f9e46b60b6c0cd9f30' },
  @{ f = 'E:\models\qwen4-35b-a3b\Qwen4-35B-A3B-UD-IQ3_XXS-00002-of-00002.gguf'; pub = '419b93856e79a6f2338160d98d3b6b75042c57786af92c3010405b7b808dc4b4' }
)
"[$(Get-Date -Format o)] SHA_VERIFY_START" | Out-File -FilePath $out -Encoding utf8
foreach ($p in $pairs) {
  $t0 = Get-Date
  $h = (Get-FileHash -Algorithm SHA256 -LiteralPath $p.f).Hash.ToLower()
  $dt = [math]::Round(((Get-Date) - $t0).TotalSeconds, 1)
  $size = (Get-Item $p.f).Length
  $line = 'file=' + $p.f + ' size=' + $size + ' sha256=' + $h + ' publisher=' + $p.pub + ' MATCH=' + ($h -eq $p.pub) + ' seconds=' + $dt
  $line | Tee-Object -FilePath $out -Append
}
"[$(Get-Date -Format o)] SHA_VERIFY_COMPLETE" | Out-File -FilePath $out -Append
