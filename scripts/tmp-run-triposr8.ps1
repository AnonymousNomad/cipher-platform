$ErrorActionPreference='Continue'
$py='E:\asset3d\venv\Scripts\python.exe'
$env:HF_HOME='E:\asset3d\hf'
$env:TEMP='E:\asset3d\tmp'; $env:TMP='E:\asset3d\tmp'
$env:U2NET_HOME='E:\asset3d\u2net'
Set-Location 'E:\asset3d\TripoSR'
foreach ($res in 256,128) {
  $out = "E:\asset3d\out\t$res"
  New-Item -ItemType Directory -Force -Path "$out\0" | Out-Null
  $sw=[Diagnostics.Stopwatch]::StartNew()
  & $py run.py 'examples/chair.png' --pretrained-model-name-or-path 'E:\asset3d\weights\TripoSR' --output-dir $out --device cuda:0 --mc-resolution $res --chunk-size 4096 *> "$out\run.log"
  "res=$res exit=$LASTEXITCODE wall_s=" + [math]::Round($sw.Elapsed.TotalSeconds,1)
  Get-Content "$out\run.log" -Tail 8
  Get-ChildItem $out -Recurse -File | Where-Object { $_.Name -ne 'run.log' } | Select-Object FullName,Length | Format-Table -AutoSize | Out-String
}