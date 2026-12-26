const fs=require('fs');
const p='E:/asset3d/TripoSR/tsr/models/isosurface.py';
let s=fs.readFileSync(p,'utf8');
// drop every bare torchmcubes import line (both LF and CRLF variants)
s=s.split(/\r?\n/).filter(l=>!(/^from torchmcubes import marching_cubes\s*$/.test(l) && !/>/.test(l))).join('\n');
// also cut the leftover un-executed original prefix duplicate if any
const marker='try:\n    from torchmcubes import marching_cubes';
const i=s.indexOf(marker);
if(i<0){ console.log('marker missing'); process.exit(1); }
s=s.slice(0,i)+marker+s.slice(i+marker.length);
fs.writeFileSync(p,s);
console.log(s.slice(0,600));