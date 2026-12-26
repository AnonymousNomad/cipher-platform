$ErrorActionPreference='SilentlyContinue'
'== HF direct small keys =='
& 'E:/Python311/python.exe' -c "import urllib.request as u; print(u.urlopen('https://huggingface.co/SB3D/sf3d/raw/main/model.safetensors', timeout=15).status)"
'== pip index probe for torch cu126 =='
& 'E:/Python311/python.exe' -m pip index versions torch --index-url https://download.pytorch.org/whl/cu126 2>&1 | Select-Object -First 6
'== xformers/trimesh probe =='
& 'E:/Python311/python.exe' -m pip index versions trimesh 2>&1 | Select-Object -First 2