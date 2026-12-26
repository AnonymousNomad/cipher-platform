$ErrorActionPreference='Continue'
$py='E:\asset3d\venv\Scripts\python.exe'
$env:HF_HOME='E:\asset3d\hf'
$env:TEMP='E:\asset3d\tmp'; $env:TMP='E:\asset3d\tmp'
Get-ChildItem 'E:/asset3d/TripoSR/examples' | Select-Object Name,Length | Format-Table -AutoSize | Out-String
& 'E:/asset3d/venv/Scripts/huggingface-cli.exe' download stabilityai/TripoSR --local-dir 'E:\asset3d\weights\TripoSR' 2>&1 | Select-Object -Last 6
Get-ChildItem 'E:/asset3d/weights/TripoSR' | Select-Object Name,Length | Format-Table -AutoSize | Out-String