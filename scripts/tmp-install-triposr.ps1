$ErrorActionPreference='Continue'
$env:TEMP='E:\asset3d\tmp'; $env:TMP='E:\asset3d\tmp'
& 'E:\asset3d\venv\Scripts\python.exe' -m pip install --no-cache-dir omegaconf==2.3.0 Pillow==10.1.0 einops==0.7.0 'transformers==4.35.0' 'trimesh==4.0.5' rembg 'huggingface-hub==0.25.2' 'imageio[ffmpeg]' 'xatlas==0.0.9' 'moderngl==5.10.0' 'setuptools==69.5.1' 2>&1 | Select-Object -Last 12
& 'E:\asset3d\venv\Scripts\python.exe' -m pip install --no-cache-dir 'git+https://github.com/tatsy/torchmcubes.git' 2>&1 | Select-Object -Last 6
& 'E:\asset3d\venv\Scripts\python.exe' -c 'import torch, trimesh, transformers, omegaconf, einops, xatlas; print("deps ok", torch.__version__)'