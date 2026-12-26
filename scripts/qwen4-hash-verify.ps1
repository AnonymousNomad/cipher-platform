$ErrorActionPreference='Stop'
$f='E:\models\qwen4-35b-a3b\Qwen4-35B-A3B-UD-IQ3_XXS-00001-of-00002.gguf'
$g='E:\models\qwen4-35b-a3b\Qwen4-35B-A3B-UD-IQ3_XXS-00002-of-00002.gguf'
$out=@()
foreach($x in @($f,$g)){
  if(Test-Path $x){ $i=Get-Item $x; $h=(Get-FileHash -LiteralPath $x -Algorithm SHA256).Hash.ToLower(); $out += ('{0}|{1}|{2}' -f $i.Name,$i.Length,$h) }
  else { $out += ($x + '|MISSING|') }
}
$out | Set-Content -LiteralPath 'E:\cipher-platform\evidence\qwen4-shard-hashes-20261219.txt' -Encoding utf8
'HASHES_DONE'