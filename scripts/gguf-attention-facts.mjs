// READ THE MODEL'S OWN METADATA. Read-only: this opens the GGUF and parses the
// header, then stops. It never writes, and it never touches the tensor data.
//
// Why this exists: the engine's admission gate charges `ctx * 8192` bytes for
// a gemma4 KV cache. The real cache at ctx 2048 measured 640 MiB, so the gate
// under-charged by 40x and approved a load that could not fit. The reason is
// that Gemma 4 stores attention.head_count_kv as a PER-LAYER ARRAY, and the
// reader only understood a scalar - so it read zero heads.
//
// This prints exactly what the model says about its own attention, so the
// gate's formula can be corrected against facts instead of guessed at.
//
//   node scripts/gguf-attention-facts.mjs <path.gguf>

import fs from 'node:fs';

const T = {
  0: 'u8', 1: 'i8', 2: 'u16', 3: 'i16', 4: 'u32', 5: 'i32', 6: 'f32',
  7: 'bool', 8: 'string', 9: 'array', 10: 'u64', 11: 'i64', 12: 'f64',
};

const file = process.argv[2];
if (!file) {
  console.error('usage: node scripts/gguf-attention-facts.mjs <path.gguf>');
  process.exit(2);
}

const fd = fs.openSync(file, 'r');
const size = fs.fstatSync(fd).size;
let pos = 0;

function take(n) {
  const buf = Buffer.allocUnsafe(n);
  const got = fs.readSync(fd, buf, 0, n, pos);
  if (got !== n) throw new Error(`short read at ${pos}: wanted ${n}, got ${got}`);
  pos += n;
  return buf;
}
const u32 = () => take(4).readUInt32LE(0);
const u64 = () => Number(take(8).readBigUInt64LE(0));
function str() {
  const n = u64();
  return take(n).toString('utf8');
}
function value(type) {
  switch (type) {
    case 0: return take(1).readUInt8(0);
    case 1: return take(1).readInt8(0);
    case 2: return take(2).readUInt16LE(0);
    case 3: return take(2).readInt16LE(0);
    case 4: return u32();
    case 5: return take(4).readInt32LE(0);
    case 6: return take(4).readFloatLE(0);
    case 7: return take(1).readUInt8(0) !== 0;
    case 8: return str();
    case 10: return u64();
    case 11: return Number(take(8).readBigInt64LE(0));
    case 12: return take(8).readDoubleLE(0);
    case 9: {
      const et = u32();
      const count = u64();
      const out = [];
      for (let i = 0; i < count; i += 1) out.push(value(et));
      return out;
    }
    default: throw new Error(`unknown value type ${type} at ${pos}`);
  }
}

const magic = take(4).toString('ascii');
if (magic !== 'GGUF') throw new Error(`not a GGUF: magic=${magic}`);
const version = u32();
const tensorCount = u64();
const kvCount = u64();

const meta = {};
for (let i = 0; i < kvCount; i += 1) {
  const key = str();
  const type = u32();
  meta[key] = value(type);
}
fs.closeSync(fd);

const shown = Object.keys(meta)
  .filter((k) => /attention|sliding|block_count|embedding_length|context_length|head_count|rope|expert/i.test(k))
  .sort();

console.log(`file        : ${file}`);
console.log(`size        : ${(size / 1024 / 1024 / 1024).toFixed(2)} GiB  (${size} B)`);
console.log(`gguf        : v${version}, ${tensorCount} tensors, ${kvCount} metadata keys`);
console.log(`arch        : ${meta['general.architecture']}`);
console.log('');
for (const k of shown) {
  const v = meta[k];
  const rendered = Array.isArray(v)
    ? `[${v.length}] ${JSON.stringify(v.slice(0, 12))}${v.length > 12 ? '...' : ''}`
    : JSON.stringify(v);
  console.log(`  ${k.padEnd(46)} ${rendered}`);
}

// ---- the arithmetic, from those facts --------------------------------------
const arch = meta['general.architecture'];
const blocks = meta[`${arch}.block_count`];
const headCount = meta[`${arch}.attention.head_count`];
const headCountKvRaw = meta[`${arch}.attention.head_count_kv`];
const keyLen = meta[`${arch}.attention.key_length`];
const valLen = meta[`${arch}.attention.value_length`];
const embd = meta[`${arch}.embedding_length`];
const pattern = meta[`${arch}.attention.sliding_window_pattern`];
const window = meta[`${arch}.attention.sliding_window`];

const kvPerLayer = Array.isArray(headCountKvRaw)
  ? headCountKvRaw
  : Array.from({ length: blocks ?? 0 }, () => headCountKvRaw ?? headCount);
const kLen = keyLen ?? (embd && headCount ? embd / headCount : 0);
const vLen = valLen ?? kLen;

console.log('');
console.log('=== what the KV cache really costs (f16, 2 bytes/element) ===');
if (!blocks || !kvPerLayer.length) {
  console.log('  cannot compute: block_count or head_count_kv missing');
  process.exit(0);
}
for (const ctx of [1024, 2048, 4096, 8192]) {
  let bytes = 0;
  let globalLayers = 0;
  let localLayers = 0;
  for (let i = 0; i < blocks; i += 1) {
    const heads = kvPerLayer[i] ?? kvPerLayer[kvPerLayer.length - 1];
    const perToken = heads * (kLen + vLen) * 2;
    // A sliding-window layer's cache is bounded by the window, not by ctx.
    const isLocal = Array.isArray(pattern) ? pattern[i] === true : Boolean(window);
    const span = isLocal && window ? Math.min(ctx, window) : ctx;
    if (isLocal && window) localLayers += 1;
    else globalLayers += 1;
    bytes += perToken * span;
  }
  console.log(
    `  ctx ${String(ctx).padStart(5)}  ->  ${String(Math.round(bytes / 1024 / 1024)).padStart(5)} MiB`
    + `   (global ${globalLayers}, sliding-window ${localLayers}${window ? ` @ ${window}` : ''})`,
  );
}
console.log('');
console.log(`  per-layer head_count_kv: ${JSON.stringify(kvPerLayer)}`);
console.log(`  k_len=${kLen}  v_len=${vLen}  head_count=${headCount}`);
