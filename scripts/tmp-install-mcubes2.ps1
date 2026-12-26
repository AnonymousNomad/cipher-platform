$ErrorActionPreference='Continue'
$env:TEMP='E:\asset3d\tmp'; $env:TMP='E:\asset3d\tmp'
$py='E:\asset3d\venv\Scripts\python.exe'
& $py -m pip install --no-cache-dir --no-deps --no-build-isolation 'git+https://github.com/tatsy/torchmcubes.git' 2>&1 | Select-Object -Last 10
& $py -c 'import torchmcubes; print("torchmcubes ok")'