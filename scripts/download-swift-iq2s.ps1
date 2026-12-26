# Download Swift-Qwen4-35B-A3B-GSQ-RCO-IQ2_S.gguf (the Cipher game-dev brain).
# Decision basis: owner delegation 2026-12-20 ("you make the proper decisions...
# downloaded test verified and ready") + no-deletion constraint (E:\_WORKSTATION_RECOVERY
# protected; no drive has 35+ GB free to move it). IQ2_S is the only Swift quant that
# fits E: (16.44 GiB free at decision time). mmproj deliberately NOT included this round.
# Publisher values measured 2026-12-20 via huggingface.co API (tree/main):
#   file  Swift-Qwen4-35B-A3B-GSQ-RCO-IQ2_S.gguf
#   size  13386391776 bytes
#   lfs   9c7e754f32a9b53441cf6daf02163a66f30d04cbab5c5c9ffee4b224e3308ef1
# Resume-loop pattern: inline curl --retry is unreliable near completion on this line
# (exit 56 observed previously), so outer rounds resume with curl -C -.
$ErrorActionPreference = 'Stop'
$repo = 'ukisai/Swift-Qwen4-35B-A3B-GGUF'
$fileName = 'Swift-Qwen4-35B-A3B-GSQ-RCO-IQ2_S.gguf'
$expectedBytes = 13386391776
$expectedSha = '9c7e754f32a9b53441cf6daf02163a66f30d04cbab5c5c9ffee4b224e3308ef1'
$dest = 'E:\models\swift-qwen4-35b-a3b'
$out = Join-Path $dest $fileName
$url = 'https://huggingface.co/' + $repo + '/resolve/main/' + $fileName + '?download=true'

New-Item -ItemType Directory -Force -Path $dest | Out-Null
'[' + (Get-Date -Format 'yyyy-MM-dd HH:mm:ss') + '] launch: target ' + $out + ' expected ' + $expectedBytes + ' bytes'

$round = 0
$maxRounds = 60
while ($round -lt $maxRounds) {
  $round++
  $have = 0
  if (Test-Path -LiteralPath $out) { $have = (Get-Item -LiteralPath $out).Length }
  if ($have -ge $expectedBytes) {
    '[' + (Get-Date -Format 'yyyy-MM-dd HH:mm:ss') + '] round ' + $round + ': complete on disk (' + $have + ' bytes), stopping'
    break
  }
  '[' + (Get-Date -Format 'yyyy-MM-dd HH:mm:ss') + '] round ' + $round + ': resuming from ' + $have + ' bytes'
  & curl.exe -L -C - --fail --connect-timeout 30 --max-time 2700 -o $out $url
  $code = $LASTEXITCODE
  $now = 0
  if (Test-Path -LiteralPath $out) { $now = (Get-Item -LiteralPath $out).Length }
  '[' + (Get-Date -Format 'yyyy-MM-dd HH:mm:ss') + '] round ' + $round + ': curl exit ' + $code + ', on disk now ' + $now + ' bytes'
  if ($now -ge $expectedBytes) { break }
  Start-Sleep -Seconds 10
}

$final = (Get-Item -LiteralPath $out).Length
if ($final -lt $expectedBytes) {
  'FAILED: incomplete after ' + $maxRounds + ' rounds: ' + $final + ' / ' + $expectedBytes + ' bytes'
  exit 1
}
'[' + (Get-Date -Format 'yyyy-MM-dd HH:mm:ss') + '] size check OK: ' + $final + ' bytes'

$hash = (Get-FileHash -LiteralPath $out -Algorithm SHA256).Hash.ToLower()
'[' + (Get-Date -Format 'yyyy-MM-dd HH:mm:ss') + '] sha256: ' + $hash
if ($hash -ne $expectedSha) {
  'FAILED: sha256 MISMATCH (expected ' + $expectedSha + ')'
  exit 2
}
'[' + (Get-Date -Format 'yyyy-MM-dd HH:mm:ss') + '] sha256 MATCHES publisher LFS oid. Download verified.'
'COMPLETE'
