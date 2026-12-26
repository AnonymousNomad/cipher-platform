import fs from 'node:fs';
const f = process.argv[2];
const fd = fs.openSync(f, 'r');
const size = fs.fstatSync(fd).size;
const CHUNK = 16 * 1024 * 1024;
let buf = Buffer.alloc(CHUNK); let winStart = -1; let winLen = 0; let cur = 0;
function fill(at) { winStart = at; winLen = fs.readSync(fd, buf, 0, CHUNK, at); cur = 0; if (winLen <= 0) throw new Error('EOF'); }
function need(n) { if (cur + n > winLen) fill(winStart + cur); if (n > winLen) throw new Error('need ' + n); }
function u32(){ need(4); const v=buf.readUInt32LE(cur); cur+=4; return v; }
function u64(){ need(8); const v=Number(buf.readBigUInt64LE(cur)); cur+=8; return v; }
function u16(){ need(2); const v=buf.readUInt16LE(cur); cur+=2; return v; }
function u8(){ need(1); return buf[cur++]; }
function str(){ const n=u64(); need(n); const s=buf.toString('utf8',cur,cur+n); cur+=n; return s; }
function skip(t){
  switch(t){ case 0: case 1: case 7: cur+=1; break; case 2: case 3: cur+=2; break; case 4: case 5: case 6: cur+=4; break;
    case 8: { const n=u64(); if (n>CHUNK) { winStart = winStart + cur + n; cur = 0; winLen = 0; fill(winStart); } else { need(n); cur+=n; } break; }
    case 9: { const et=u32(); const n=u64(); if (et===8){ for(let i=0;i<n;i++){ const l=u64(); if (l>CHUNK){ winStart=winStart+cur+l; cur=0; winLen=0; fill(winStart);} else { need(l); cur+=l; } } } else { const sz={0:1,1:1,2:2,3:2,4:4,5:4,6:4,7:1,10:8,11:8,12:8}[et]||0; const total=n*sz; if (total>CHUNK){ fill(winStart+cur+total); } else { need(total); cur+=total; } } break; }
    case 10: case 11: case 12: cur+=8; break; default: throw new Error('kv type '+t); }
}
fill(0); cur = 4; u32(); const nT = u64(); const nKv = u64();
let align = 32;
for (let i=0;i<nKv;i++){ const k=str(); const t=u32(); if (k==='general.alignment'){ const n=u64(); if (n===4) align=u32(); else if (n===8) align=Number(buf.readBigUInt64LE(cur)); else u32(); } else skip(t); }
const infos=[];
for (let i=0;i<nT;i++){ const name=str(); const nD=u32(); for(let d=0;d<nD;d++) u64(); const t=u32(); const off=u64(); infos.push({name,off}); }
const infoEnd = winStart + cur;
const dataStart = Math.ceil(infoEnd / align) * align;
infos.sort((a,b)=>a.off-b.off);
let expBytes=0, attnBytes=0, otherLayer=0, embd=0, output=0, other=0;
let perLayer = [];
for (let i=0;i<infos.length;i++){
  const it=infos[i]; const next = i+1<infos.length ? infos[i+1].off : (size - dataStart); const b=next-it.off;
  const m=/^blk\.(\d+)\.(.*)$/.exec(it.name);
  if (m) {
    const part=m[2];
    if (/_exps/.test(part)) expBytes+=b;
    else if (/^attn/.test(part)) attnBytes+=b;
    else otherLayer+=b;
  } else if (it.name.startsWith('output')) output+=b;
  else if (/token_embd|embd|tok_embeddings/.test(it.name)) embd+=b;
  else other+=b;
}
fs.closeSync(fd);
const MB = (x)=>Math.round(x/1e6);
console.log(JSON.stringify({file:f.split(/[\\/]/).pop(), totalGB:+(size/1e9).toFixed(2), expsMB:MB(expBytes), attnMB:MB(attnBytes), otherLayerMB:MB(otherLayer), embdMB:MB(embd), outputMB:MB(output), otherMB:MB(other), gpuIfExpsCpuMB:MB(attnBytes+otherLayer+embd+other), cpuIfExpsCpuMB:MB(expBytes+output)}));
