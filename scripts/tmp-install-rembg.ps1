$ErrorActionPreference='Continue'
$py='E:\asset3d\venv\Scripts\python.exe'
$env:TEMP='E:\asset3d\tmp'; $env:TMP='E:\asset3d\tmp'
& $py -m pip install --no-cache-dir 'rembg[cpu]' 2>&1 | Select-Object -Last 5
& $py -c 'import onnxruntime; print(onnxruntime.__version__, onnxruntime.get_available_providers())'