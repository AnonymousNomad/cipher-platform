$ErrorActionPreference = 'Stop'
$root = 'L:\NGDS-3DGen'
$dl = Join-Path $root 'downloads'
New-Item -ItemType Directory -Force -Path $dl | Out-Null
$items = @(
  @{ name='lux3d-b231-bin-win-cuda-12.6-x64.zip'; url='https://github.com/FerrisMind/Lux3D/releases/download/b231/lux3d-b231-bin-win-cuda-12.6-x64.zip'; sha256='997fd42f34e2bde8772720f229ac8d56241cdc1dc32593923a4413f9ee06687a' },
  @{ name='cudart-lux3d-b231-bin-win-cuda-12.6-x64.zip'; url='https://github.com/FerrisMind/Lux3D/releases/download/b231/cudart-lux3d-b231-bin-win-cuda-12.6-x64.zip'; sha256='4f164b911de62be0bb6cbab847c2c4899ed72e7f75ae667fedb8f0b4867464ea' },
  @{ name='trellis2-q4_k.gguf'; url='https://huggingface.co/oxide-lab/TRELLIS.2-4B-GGUF/resolve/main/trellis2-q4_k.gguf'; sha256='87699de2ecd19b97cc18a3cdf8c5e8082a63200e3d2bbf0ba7f5a7fbb0437ecf' }
)
foreach ($it in $items) {
  $out = Join-Path $dl $it.name
  Write-Output ('START ' + $it.name + ' ' + (Get-Date -Format o))
  & curl.exe -L --fail --retry 3 --retry-delay 3 -C - -s -S -o $out $it.url
  $code = $LASTEXITCODE
  if ($code -ne 0) { Write-Output ('FAIL ' + $it.name + ' curl=' + $code); continue }
  $h = (Get-FileHash -Algorithm SHA256 -Path $out).Hash.ToLower()
  $ok = ($h -eq $it.sha256)
  $len = (Get-Item $out).Length
  Write-Output ('DONE ' + $it.name + ' bytes=' + $len + ' sha256=' + $h + ' match=' + $ok + ' ' + (Get-Date -Format o))
}
Write-Output 'ALL_DONE'