// Record the canonical Liquid artifact's identity BEFORE any cleanup.
// Nothing here modifies the file.

import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';

const HITS = [
  'E:/models/lfm2.5-1.2b-instruct/LFM2.5-1.2B-Instruct-Q8_0.gguf',
  'E:/models/lfm2.5-thinking/LFM2.5-1.2B-Thinking-Q4_K_M.gguf',
  'E:/models/lfm2.5-2.6b-qad-q4_0/LFM2.5-2.6B-QAD-Q4_0.gguf',
];

// GGUF v2/v3 header reader. Array values are described but not descended
// into; the reader is bounded and reports a parse failure instead of throwing.
function readGgufMeta(file) {
  const buf = Buffer.alloc(4 * 1024 * 1024);
  const fd = fs.openSync(file, 'r');
  const n = fs.readSync(fd, buf, 0, buf.length, 0);
  fs.closeSync(fd);
  const head = buf.subarray(0, n);

  let o = 0;
  const need = (k) => { if (o + k > head.length) throw new Error('GGUF_METADATA_OVERFLOW'); };
  const u8 = () => { need(1); return head.readUInt8(o++); };
  const i8 = () => { need(1); return head.readInt8(o++); };
  const u16 = () => { need(2); const v = head.readUInt16LE(o); o += 2; return v; };
  const i16 = () => { need(2); const v = head.readInt16LE(o); o += 2; return v; };
  const u32 = () => { need(4); const v = head.readUInt32LE(o); o += 4; return v; };
  const i32 = () => { need(4); const v = head.readInt32LE(o); o += 4; return v; };
  const f32 = () => { need(4); const v = head.readFloatLE(o); o += 4; return v; };
  const u64 = () => { need(8); const v = Number(head.readBigUInt64LE(o)); o += 8; return v; };
  const i64 = () => { need(8); const v = Number(head.readBigInt64LE(o)); o += 8; return v; };
  const str = () => { const len = u64(); need(len); const s = head.subarray(o, o + len).toString('utf8'); o += len; return s; };

  const readScalar = (t) => {
    switch (t) {
      case 0: return u8();
      case 1: return i8();
      case 2: return u16();
      case 3: return i16();
      case 4: return u32();
      case 5: return i32();
      case 6: return f32();
      case 7: return u8() !== 0;
      case 8: return str();
      case 10: case 11: return u64();
      case 12: return i64();
      default: return null;
    }
  };

  // Skip a value of type t without materialising it.
  const skipValue = (t) => {
    switch (t) {
      case 0: case 1: case 7: o += 1; break;
      case 2: case 3: o += 2; break;
      case 4: case 5: case 6: o += 4; break;
      case 10: case 11: case 12: o += 8; break;
      case 8: { const len = u64(); o += len; break; }
      case 9: {
        const elem = u32();
        const count = u64();
        for (let i = 0; i < count; i++) skipValue(elem);
        break;
      }
      default: throw new Error(`GGUF_UNKNOWN_TYPE_${t}`);
    }
    need(0);
  };

  const magic = head.subarray(0, 4).toString('ascii');
  if (magic !== 'GGUF') return { magic, error: 'NOT_GGUF' };
  o = 4;
  const version = u32();
  const tensorCount = u64();
  const kvCount = u64();

  const meta = {};
  const WANT = /^(general\.(architecture|name|file_type|quantization_version|parameter_count)|llama\.(context_length|embedding_length|block_count|attention\.head_count|rope\.freq_base)|tokenizer\.(ggml\.model|ggml\.pre))$/;

  try {
    for (let i = 0; i < kvCount; i++) {
      const key = str();
      const type = u32();
      if (WANT.test(key)) {
        if (type === 9) {
          const elem = u32();
          const count = u64();
          meta[key] = `[array type=${elem} len=${count}]`;
          for (let k = 0; k < count; k++) skipValue(elem);
        } else {
          meta[key] = readScalar(type);
        }
      } else {
        skipValue(type);
      }
    }
  } catch (err) {
    return { magic, version, tensorCount, kvCount, meta, error: String(err.message || err) };
  }
  return { magic, version, tensorCount, kvCount, meta };
}

function sha256(file) {
  return new Promise((resolve, reject) => {
    const h = crypto.createHash('sha256');
    const s = fs.createReadStream(file, { highWaterMark: 8 * 1024 * 1024 });
    s.on('data', (c) => h.update(c));
    s.on('error', reject);
    s.on('end', () => resolve(h.digest('hex')));
  });
}

const out = [];
for (const f of HITS) {
  if (!fs.existsSync(f)) { out.push({ path: f, state: 'MISSING' }); continue; }
  const st = fs.statSync(f);
  const t0 = Date.now();
  const digest = await sha256(f);
  let gguf = null;
  try { gguf = readGgufMeta(f); } catch (err) { gguf = { error: String(err?.message || err) }; }
  out.push({
    path: f,
    filename: path.basename(f),
    bytes: st.size,
    mb: +(st.size / 1048576).toFixed(1),
    sha256: digest,
    hash_ms: Date.now() - t0,
    mtime: st.mtime.toISOString(),
    gguf,
  });
}

console.log(JSON.stringify(out, null, 2));
