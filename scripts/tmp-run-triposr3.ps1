$ErrorActionPreference='Continue'
$py='E:\asset3d\venv\Scripts\python.exe'
$env:HF_HOME='E:\asset3d\hf'
$env:TEMP='E:\asset3d\tmp'; $env:TMP='E:\asset3d\tmp'
$env:U2NET_HOME='E:\asset3d\u2net'
Set-Location 'E:\asset3d\TripoSR'
& $py run.py 'examples/chair.png' --pretrained-model-name-or-path 'E:\asset3d\weights\TripoSR' --output-dir 'E:\asset3d\out\chair' --device cuda:0 2>&1 | Select-Object -Last 24
Get-ChildItem 'E:\asset3d\out\chair' -Recurse -File -ErrorAction SilentlyContinue | Select-Object FullName,Length | Format-Table -AutoSize | Out-String
& 'C:/Windows/System32/nvidia-smi.exe' --query-gpu=memory.used,memory.free --format=csv,noheader