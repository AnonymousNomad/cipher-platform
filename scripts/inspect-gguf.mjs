// GGUF metadata inspector (read-only header parse, no model load).
// Determines the exact architecture family string of local candidates so we
// know which GGUFs the certified Covert Engine can host.
import { openSync, readSync, statSync, closeSync } from 'node:fs';

function readStr(buf, off) {
  const len = Number(buf.readBigUInt64LE(off));
  if (off + 8 + len > buf.length) throw new Error('string out of head buffer');
  const s = buf.toString('utf8', off + 8, off + 8 + len);
  return [s, off + 8 + len];
}

function readScalar(buf, off, type) {
  switch (type) {
    case 0: return [buf.readUInt8(off), off + 1];
    case 1: return [buf.readInt8(off), off + 1];
    case 2: return [buf.readUInt16LE(off), off + 2];
    case 3: return [buf.readInt16LE(off), off + 2];
    case 4: return [buf.readUInt32LE(off), off + 4];
    case 5: return [buf.readInt32LE(off), off + 4];
    case 6: return [buf.readFloatLE(off), off + 4];
    case 7: return [buf.readUInt8(off) !== 0, off + 1];
    case 10: return [Number(buf.readBigUInt64LE(off)), off + 8];
    case 11: return [Number(buf.readBigInt64LE(off)), off + 8];
    case 12: return [buf.readDoubleLE(off), off + 8];
    default: throw new Error(`unsupported scalar type ${type}`);
  }
}

function readVal(buf, off, type) {
  if (type === 8) return readStr(buf, off);
  if (type === 9) {
    const elemType = buf.readUInt32LE(off);
    const count = Number(buf.readBigUInt64LE(off + 4));
    let o = off + 12;
    const vals = [];
    // Tokenizer arrays hold hundreds of thousands of strings. Materialise a
    // bounded prefix, but ALWAYS advance past every element so the metadata
    // cursor stays aligned.
    for (let i = 0; i < count; i += 1) {
      const [v, no] = readVal(buf, o, elemType);
      if (i < 8) vals.push(typeof v === 'string' ? v.slice(0, 64) : v);
      o = no;
      if (o > buf.length) throw new Error(`array element ${i}/${count} exceeds head buffer`);
    }
    return [vals, o];
  }
  return readScalar(buf, off, type);
}

function inspect(file) {
  const size = statSync(file).size;
  const fd = openSync(file, 'r');
  const head = Buffer.alloc(Math.min(size, 16 * 1024 * 1024));
  readSync(fd, head, 0, head.length, 0);
  closeSync(fd);
  if (head.toString('ascii', 0, 4) !== 'GGUF') return { file, error: 'not GGUF' };
  const version = head.readUInt32LE(4);
  const tensorCount = Number(head.readBigUInt64LE(8));
  const kvCount = Number(head.readBigUInt64LE(16));

  const kv = {};
  let off = 24;
  for (let i = 0; i < kvCount; i += 1) {
    if (off + 16 > head.length) break;
    const [key, o1] = readStr(head, off);
    const vtype = head.readUInt32LE(o1);
    const [val, o2] = readVal(head, o1 + 4, vtype);
    const arch = kv['general.architecture'];
    const want = key.startsWith('general.')
      || key.startsWith('tokenizer.chat_template')
      || (arch && key.startsWith(`${arch}.`))
      || key.includes('block_count')
      || key.includes('embedding_length')
      || key.includes('context_length');
    if (want) {
      if (typeof val === 'string' && val.length > 400) kv[key] = `${val.slice(0, 200)}…[${val.length} chars]`;
      else kv[key] = val;
    }
    off = o2;
    if (off > head.length) break;
  }
  return { file, sizeMB: +(size / 1048576).toFixed(1), version, tensorCount, kvCount, kv };
}

const files = process.argv.slice(2);
const out = files.map((f) => {
  try { return inspect(f); } catch (e) { return { file: f, error: String(e && e.message ? e.message : e) }; }
});
process.stdout.write(`${JSON.stringify(out, null, 2)}\n`);
