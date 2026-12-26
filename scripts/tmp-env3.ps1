$ErrorActionPreference='SilentlyContinue'
'== nvcc/cuda =='
Get-Command nvcc -ErrorAction SilentlyContinue | Select-Object Source | Format-Table -AutoSize | Out-String
Get-ChildItem 'C:\Program Files\NVIDIA GPU Computing Toolkit\CUDA' -ErrorAction SilentlyContinue | Select-Object FullName | Format-Table -AutoSize | Out-String
'== MSVC =='
Get-ChildItem 'C:\Program Files\Microsoft Visual Studio','C:\Program Files (x86)\Microsoft Visual Studio' -ErrorAction SilentlyContinue | Select-Object FullName | Format-Table -AutoSize | Out-String
'== torch in py311 =='
& 'E:/Python311/python.exe' -c "import importlib.util as u; print('torch', bool(u.find_spec('torch'))); print('torchvision', bool(u.find_spec('torchvision'))); print('trimesh', bool(u.find_spec('trimesh'))); print('onnxruntime', bool(u.find_spec('onnxruntime')))"
'== pip cache =='
& 'E:/Python311/python.exe' -m pip cache dir
'== r7 test refs =='
Set-Location 'E:\pc-manager'; git grep -l -E 'covert-engine-r7|b11946|RUNTIME_R7_FROZEN' -- tests src scripts | Select-Object -First 30