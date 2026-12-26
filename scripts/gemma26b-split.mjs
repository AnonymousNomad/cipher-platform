import fs from 'node:fs';
function tensorTable(path) {
  const fd = fs.openSync(path, 'r');
  try {
    const head = Buffer.alloc(24); fs.readSync(fd, head, 0, 24, 0);
    let off = 24; const nTensor = Number(head.readBigUInt64LE(8)); const nKv = Number(head.readBigUInt64LE(16));
    const b8 = () => { const b = Buffer.alloc(8); fs.readSync(fd, b, 0, 8, off); off += 8; return b; };
    const b4 = () => { const b = Buffer.alloc(4); fs.readSync(fd, b, 0, 4, off); off += 4; return b; };
    const str = () => { const n = Number(b8().readBigUInt64LE(0)); const s = Buffer.alloc(n); fs.readSync(fd, s, 0, n, off); off += n; return s.toString('utf8'); };
    function rv(t) { if (t === 0 || t === 1) { off += 1; return; } if (t === 2 || t === 3) { off += 2; return; } if (t === 4 || t === 5 || t === 6) { off += 4; return; } if (t === 7) { off += 1; return; } if (t === 8) { str(); return; } if (t === 9) { const et = b4().readUInt32LE(0); const n = Number(b8().readBigUInt64LE(0)); for (let i = 0; i < n; i++) rv(et); return; } if (t === 10 || t === 11 || t === 12) { off += 8; return; } throw new Error('type ' + t); }
    for (let i = 0; i < nKv; i++) { str(); const t = b4().readUInt32LE(0); rv(t); }
    const tensors = [];
    for (let i = 0; i < nTensor; i++) { const name = str(); const nd = b4().readUInt32LE(0); for (let d = 0; d < nd; d++) b8(); b4(); const offset = Number(b8().readBigUInt64LE(0)); tensors.push({ name, offset }); }
    tensors.sort((a, b) => a.offset - b.offset); const fileSize = fs.statSync(path).size;
    for (let i = 0; i < tensors.length; i++) tensors[i].bytes = (i + 1 < tensors.length ? tensors[i + 1].offset : fileSize) - tensors[i].offset;
    return tensors;
  } finally { fs.closeSync(fd); }
}
// Mirror plan_placement exactly: layer idx = blk.<i>. prefix; offloaded = (idx < N) for blk, (N != 0) otherwise; output.* host; no cpu pins.
function split(tensors, N) { let cpu = 0, gpu = 0; for (const t of tensors) { const m = /^blk\.(\d+)\./.exec(t.name); const li = m ? Number(m[1]) : null; const off = li !== null ? (N >= 0 && li < N) : (N !== 0); const hostOut = t.name.startsWith('output.'); if (!off || hostOut) cpu += t.bytes; else gpu += t.bytes; } return { cpu, gpu }; }
const p = process.argv[2]; const t = tensorTable(p);
const RESERVE = 512 * 1024 * 1024, STATE = 8388608;
for (let N = 9; N <= 15; N++) { const s = split(t, N); console.log('N=' + String(N).padStart(2), 'cpu GB', (s.cpu / 1e9).toFixed(2), 'gpu GB', (s.gpu / 1e9).toFixed(2), '| need_ram GB', ((s.cpu + STATE + RESERVE) / 1e9).toFixed(2), '| gpu GiB', (s.gpu / 1073741824).toFixed(2)); }
process.exit(0);