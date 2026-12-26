$ErrorActionPreference='Stop'
# remove OUR OWN cancelled pip download leftover (pip-unpack-93xtbwl8, 2.5 GB) from C: TEMP
$p = Join-Path $env:TEMP 'pip-unpack-93xtbwl8'
if (Test-Path -LiteralPath $p) { Remove-Item -LiteralPath $p -Recurse -Force; 'removed ' + $p }
New-Item -ItemType Directory -Force -Path 'E:\asset3d\tmp' | Out-Null
$env:TEMP='E:\asset3d\tmp'; $env:TMP='E:\asset3d\tmp'
& 'E:\asset3d\venv\Scripts\python.exe' -m pip install --no-cache-dir 'torch==2.8.0' 'torchvision==0.23.0' --index-url https://download.pytorch.org/whl/cu126 2>&1 | Select-Object -Last 8
& 'E:\asset3d\venv\Scripts\python.exe' -c 'import torch; print("torch", torch.__version__, "cuda", torch.cuda.is_available()); print(torch.cuda.get_device_name(0) if torch.cuda.is_available() else "no-cuda")'