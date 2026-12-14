// A minimal, correct GGUF metadata reader.
//
// Reading a GGUF by scanning for key strings and slicing is not reading a
// GGUF - it silently returns the wrong value for every string field, because
// GGUF stores strings as a uint64 byte-length followed by the bytes, with no
// terminator. This parses the real header.
//
//   node scripts/gguf-info.mjs <file.gguf> [more.gguf ...]

import fs from 'node:fs';

const T = {
  0: 'u8', 1: 'i8', 2: 'u16', 3: 'i16', 4: 'u32', 5: 'i32', 6: 'f32', 7: 'bool',
  8: 'string', 9: 'array', 10: 'u64', 11: 'i64', 12: 'f64',
};
const SIZES = { 0: 1, 1: 1, 2: 2, 3: 2, 4: 4, 5: 4, 6: 4, 7: 1, 10: 8, 11: 8, 12: 8 };

class R {
  constructor(fd) { this.fd = fd; this.pos = 0; }
  u8() { const b = Buffer.alloc(1); fs.readSync(this.fd, b, 0, 1, this.pos); this.pos += 1; return b[0]; }
  bytes(n) { const b = Buffer.alloc(n); fs.readSync(this.fd, b, 0, n, this.pos); this.pos += n; return b; }
  u32() { return this.bytes(4).readUInt32LE(0); }
  u64() { return Number(this.bytes(8).readBigUInt64LE(0)); }
  i64() { return Number(this.bytes(8).readBigInt64LE(0)); }
  str() { const n = this.u64(); return this.bytes(n).toString('utf8'); }
}

function value(r, type) {
  switch (type) {
    case 0: return r.u8();
    case 1: return r.bytes(1).readInt8(0);
    case 2: return r.bytes(2).readUInt16LE(0);
    case 3: return r.bytes(2).readInt16LE(0);
    case 4: return r.u32();
    case 5: return r.bytes(4).readInt32LE(0);
    case 6: return r.bytes(4).readFloatLE(0);
    case 7: return r.u8() !== 0;
    case 8: return r.str();
    case 10: return r.u64();
    case 11: return r.i64();
    case 12: return r.bytes(8).readDoubleLE(0);
    case 9: {
      // GGUF array: element_type is a uint32 FIRST, then the count is a
      // uint64. Reading them the other way round desynchronises the whole
      // header, which is why a scanner "works" until it hits an array.
      const nt = r.u32();
      const at = r.u64();
      const out = [];
      for (let i = 0; i < at; i++) out.push(value(r, nt));
      return out;
    }
    default: throw new Error(`unknown gguf type ${type}`);
  }
}

export function readGgufMeta(file) {
  const fd = fs.openSync(file, 'r');
  try {
    const r = new R(fd);
    const magic = r.bytes(4).toString('latin1');
    if (magic !== 'GGUF') throw new Error(`not a GGUF (magic=${JSON.stringify(magic)})`);
    const version = r.u32();
    const tensorCount = r.u64();
    const kvCount = r.u64();
    const kv = {};
    for (let i = 0; i < kvCount; i++) {
      const key = r.str();
      const type = r.u32();
      kv[key] = value(r, type);
    }
    return { magic, version, tensorCount, kv };
  } finally {
    fs.closeSync(fd);
  }
}

const WANTED = [
  'general.architecture', 'general.name', 'general.basename', 'general.size_label',
  'general.file_type', 'general.quantization_version', 'general.parameter_count',
  'general.description',
];

if (process.argv[1] && process.argv[1].endsWith('gguf-info.mjs')) {
  for (const file of process.argv.slice(2)) {
    console.log(`\n=== ${file} ===`);
    console.log(`  size = ${(fs.statSync(file).size / 1e9).toFixed(2)} GB`);
    let m;
    try { m = readGgufMeta(file); } catch (e) { console.log(`  ERROR: ${e.message}`); continue; }
    console.log(`  gguf v${m.version}, ${m.tensorCount} tensors, ${Object.keys(m.kv).length} kv pairs`);
    const arch = m.kv['general.architecture'];
    for (const k of WANTED) if (m.kv[k] !== undefined) console.log(`  ${k} = ${m.kv[k]}`);
    for (const k of Object.keys(m.kv)) {
      if (k.startsWith(`${arch}.`) && /(block_count|embedding_length|head_count|context_length|expert_count|expert_used_count|feed_forward_length|key_length|value_length)/.test(k)) {
        console.log(`  ${k} = ${m.kv[k]}`);
      }
    }
  }
}
