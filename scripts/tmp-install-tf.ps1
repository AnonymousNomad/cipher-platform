$ErrorActionPreference='Continue'
$env:TEMP='E:\asset3d\tmp'; $env:TMP='E:\asset3d\tmp'
$py='E:\asset3d\venv\Scripts\python.exe'
& $py -m pip install --no-cache-dir 'transformers==4.35.0' 2>&1 | Select-Object -Last 6
& $py -c 'import transformers; print(transformers.__version__)'