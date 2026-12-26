$ErrorActionPreference='Stop'
New-Item -ItemType Directory -Force -Path 'E:\asset3d' | Out-Null
if (-not (Test-Path 'E:\asset3d\venv\Scripts\python.exe')) { & 'E:\Python311\python.exe' -m venv 'E:\asset3d\venv' }
& 'E:\asset3d\venv\Scripts\python.exe' -m pip install --upgrade pip wheel setuptools 2>&1 | Select-Object -Last 2
& 'E:\asset3d\venv\Scripts\python.exe' -m pip install torch torchvision --index-url https://download.pytorch.org/whl/cu126 2>&1 | Select-Object -Last 6
& 'E:\asset3d\venv\Scripts\python.exe' -c 'import torch; print("torch", torch.__version__, "cuda", torch.cuda.is_available(), torch.cuda.get_device_name(0) if torch.cuda.is_available() else None)'