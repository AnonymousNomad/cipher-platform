const fs=require('fs');
const p='E:/asset3d/TripoSR/tsr/models/isosurface.py';
let s=fs.readFileSync(p,'utf8');
const old="return (__import__('torch').from_numpy(_np.asarray(verts, dtype=_np.float32)), __import__('torch').from_numpy(_np.asarray(faces, dtype=_np.int64)))";
const neu="return (__import__('torch').from_numpy(_np.array(verts, dtype=_np.float32, copy=True, order='C')), __import__('torch').from_numpy(_np.array(faces, dtype=_np.int64, copy=True, order='C')))";
if(!s.includes(old)){ console.log('old not found'); process.exit(1); }
s=s.replace(old,neu); fs.writeFileSync(p,s); console.log('fixed');