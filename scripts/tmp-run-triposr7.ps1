$ErrorActionPreference='Continue'
$py='E:\asset3d\venv\Scripts\python.exe'
$env:HF_HOME='E:\asset3d\hf'
$env:TEMP='E:\asset3d\tmp'; $env:TMP='E:\asset3d\tmp'
$env:U2NET_HOME='E:\asset3d\u2net'
Set-Location 'E:\asset3d\TripoSR'
$sw=[Diagnostics.Stopwatch]::StartNew()
& $py run.py 'examples/chair.png' --pretrained-model-name-or-path 'E:\asset3d\weights\TripoSR' --output-dir 'E:\asset3d\out\chair128' --device cuda:0 --mc-resolution 128 --chunk-size 4096 --no-remove-bg *> 'E:\asset3d\out\chair128-run.log'
'exit=' + $LASTEXITCODE + ' wall_s=' + [math]::Round($sw.Elapsed.TotalSeconds,1)
Get-Content 'E:\asset3d\out\chair128-run.log' -Tail 16
Get-ChildItem 'E:\asset3d\out\chair128' -Recurse -File -ErrorAction SilentlyContinue | Select-Object FullName,Length | Format-Table -AutoSize | Out-String