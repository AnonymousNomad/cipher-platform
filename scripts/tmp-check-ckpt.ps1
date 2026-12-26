$ErrorActionPreference='Continue'
$py='E:\asset3d\venv\Scripts\python.exe'
& $py -c "import os; p=r'E:\asset3d\weights\TripoSR\model.ckpt'; print('exists', os.path.exists(p), 'size', os.path.getsize(p)); import sys; print(open(p,'rb').read(80))" 2>&1 | Select-Object -Last 4
& $py -c "import glob; print([ (f, round(len(open(f,'rb').read())/1e6,1)) for f in glob.glob(r'E:\asset3d\hf\hub\models--stabilityai--TripoSR\blobs\*') ])"