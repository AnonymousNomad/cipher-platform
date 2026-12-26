$ErrorActionPreference='Continue'
$env:TEMP='E:\asset3d\tmp'; $env:TMP='E:\asset3d\tmp'
$py='E:\asset3d\venv\Scripts\python.exe'
& $py -m pip install --no-cache-dir omegaconf==2.3.0 Pillow==10.1.0 einops==0.7.0 2>&1 | Select-Object -Last 3
& $py -m pip install --no-cache-dir 'transformers==4.35.0' 'huggingface-hub==0.23.4' 'tokenizers==0.14.1' 2>&1 | Select-Object -Last 4
& $py -m pip install --no-cache-dir 'trimesh==4.0.5' rembg 'imageio[ffmpeg]' 'xatlas==0.0.9' 'moderngl==5.10.0' 'setuptools==69.5.1' 2>&1 | Select-Object -Last 4
& $py -c 'import torch, trimesh, transformers, omegaconf, einops, xatlas; print("deps ok", torch.__version__, transformers.__version__)'