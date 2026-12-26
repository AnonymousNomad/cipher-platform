$ErrorActionPreference='Continue'
$py='E:\asset3d\venv\Scripts\python.exe'
$env:HF_HOME='E:\asset3d\hf'
$env:TEMP='E:\asset3d\tmp'; $env:TMP='E:\asset3d\tmp'
$env:U2NET_HOME='E:\asset3d\u2net'
Set-Location 'E:\asset3d\TripoSR'
& $py run.py 'examples/chair.png' --pretrained-model-name-or-path 'E:\asset3d\weights\TripoSR' --output-dir 'E:\asset3d\out\chair' --device cuda:0 *> 'E:\asset3d\out\chair-run.log'
'exit=' + $LASTEXITCODE
Get-Content 'E:\asset3d\out\chair-run.log' -Tail 25
Get-ChildItem 'E:\asset3d\out\chair' -Recurse -File -ErrorAction SilentlyContinue | Select-Object FullName,Length | Format-Table -AutoSize | Out-String