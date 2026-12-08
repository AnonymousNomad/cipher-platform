// Read GGUF v3 metadata (KV section only) from local model files.
// Read-only: opens for 'r', never writes, never touches north-mini-code.
import { open } from 'node:fs/promises';

const TYPES = { 0: 'u8', 1: 'i8', 2: 'u16', 3: 'i16', 4: 'u32', 5: 'i32', 6: 'f32', 7: 'bool', 8: 'str', 9: 'arr', 10: 'u64', 11: 'i64', 12: 'f64' };
const FIXED = { 0: 1, 1: 1, 2: 2, 3: 2, 4: 4, 5: 4, 6: 4, 7: 1, 10: 8, 11: 8, 12: 8 };

class Reader {
  constructor(fh) { this.fh = fh; this.buf = Buffer.alloc(0); this.pos = 0; this.filePos = 0; }
  async ensure(n) {
    while (this.buf.length - this.pos < n) {
      const need = n - (this.buf.length - this.pos);
      const readLen = Math.max(1 << 20, need);
      const chunk = Buffer.alloc(readLen);
      const { bytesRead } = await this.fh.read(chunk, 0, readLen, this.filePos + this.buf.length);
      if (bytesRead === 0) throw new Error('EOF at file offset ' + (this.filePos + this.buf.length));
      this.buf = Buffer.concat([this.buf.subarray(this.pos), chunk.subarray(0, bytesRead)]);
      this.filePos += this.pos;
      this.pos = 0;
    }
  }
  async bytes(n) { await this.ensure(n); const b = this.buf.subarray(this.pos, this.pos + n); this.pos += n; return b; }
  async u32() { await this.ensure(4); const v = this.buf.readUInt32LE(this.pos); this.pos += 4; return v; }
  async u64() { await this.ensure(8); const v = Number(this.buf.readBigUInt64LE(this.pos)); this.pos += 8; return v; }
  async str() { const n = await this.u64(); return (await this.bytes(n)).toString('utf8'); }
  async discard(t, n) {
    if (t === 8) { for (let i = 0; i < n; i++) { const len = await this.u64(); await this.bytes(len); } return; }
    if (t === 9) { const et = await this.u32(); const c = await this.u64(); await this.discard(et, c); return; }
    const s = FIXED[t];
    if (!s) throw new Error('cannot discard type ' + t);
    await this.bytes(s * n);
  }
  async value(t) {
    if (t === 8) return this.str();
    if (t === 9) {
      const et = await this.u32(); const n = await this.u64();
      if (n > 64) { await this.discard(et, n); return '[array ' + n + ' of ' + TYPES[et] + ']'; }
      const out = []; for (let i = 0; i < n; i++) out.push(await this.value(et)); return out;
    }
    const s = FIXED[t];
    await this.ensure(s);
    const b = this.buf; let v;
    switch (t) {
      case 0: v = b.readUInt8(this.pos); break;
      case 1: v = b.readInt8(this.pos); break;
      case 2: v = b.readUInt16LE(this.pos); break;
      case 3: v = b.readInt16LE(this.pos); break;
      case 4: v = b.readUInt32LE(this.pos); break;
      case 5: v = b.readInt32LE(this.pos); break;
      case 6: v = b.readFloatLE(this.pos); break;
      case 7: v = b.readUInt8(this.pos) === 1; break;
      case 10: v = Number(b.readBigUInt64LE(this.pos)); break;
      case 11: v = Number(b.readBigInt64LE(this.pos)); break;
      case 12: v = b.readDoubleLE(this.pos); break;
      default: throw new Error('type ' + t);
    }
    this.pos += s; return v;
  }
}

const files = [
  'E:\\models\\gemma4-12b\\gemma-4-12b-it-qat-q4_0.gguf',
  'E:\\models\\gemma4-12b\\Gemma4-12B-QAT-Uncensored-HauhauCS-Balanced-Q4_K_M.gguf',
  'E:\\models\\gemma4-12b\\gemma4-v2-Q3_K_M.gguf',
  'E:\\models\\gemma4-12b\\mmproj-Gemma4-12B-QAT-Uncensored-HauhauCS-Balanced-BF16.gguf',
  'E:\\models\\gemma4-e4b\\gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf',
  'E:\\models\\gemma4-e4b\\gemma-4-E4B-it-mmproj-BF16.gguf',
  'E:\\models\\lfm3-omni-2b\\LFM3-Omni-2B-Q4_K_M.gguf',
  'E:\\models\\lfm3-omni-2b\\mmproj-LFM3-Omni-2B-Q4_K_M.gguf'
];

const results = [];
for (const p of files) {
  const out = { file: p.split('\\').pop() };
  try {
    const fh = await open(p, 'r');
    const r = new Reader(fh);
    out.magic = (await r.bytes(4)).toString('ascii');
    out.version = await r.u32();
    out.tensor_count = await r.u64();
    const kvCount = await r.u64();
    out.kv_count = kvCount;
    const kv = {};
    for (let i = 0; i < kvCount; i++) {
      const key = await r.str();
      const t = await r.u32();
      if (key.startsWith('tokenizer.ggml.') && (t === 9 || t === 8)) {
        if (t === 9) { const et = await r.u32(); const n = await r.u64(); await r.discard(et, n); kv[key] = '[array ' + n + ']'; }
        else { const len = await r.u64(); await r.bytes(len); kv[key] = '[string ' + len + ']'; }
        continue;
      }
      kv[key] = await r.value(t);
    }
    await fh.close();
    const arch = kv['general.architecture'];
    out.arch = arch;
    out.name = kv['general.name'];
    out.file_type = kv['general.file_type'];
    out.size_label = kv['general.size_label'];
    const g = (k) => kv[arch + '.' + k];
    out.block_count = g('block_count');
    out.embedding_length = g('embedding_length');
    out.head_count = g('attention.head_count');
    out.head_count_kv = g('attention.head_count_kv');
    out.key_length = g('attention.key_length');
    out.value_length = g('attention.value_length');
    out.sliding_window = g('attention.sliding_window');
    out.context_length = g('context_length');
    out.expert_count = g('expert_count');
    out.expert_used_count = g('expert_used_count');
    out.feed_forward_length = g('feed_forward_length');
    const tpl = kv['tokenizer.chat_template'];
    if (typeof tpl === 'string') { out.chat_template_len = tpl.length; out.chat_template_head = tpl.slice(0, 220); }
    const layers = out.block_count, kvh = out.head_count_kv;
    const klen = out.key_length || (out.embedding_length && out.head_count ? Math.floor(out.embedding_length / out.head_count) : null);
    const vlen = out.value_length || klen;
    if (layers && kvh && klen) {
      const bpt = layers * kvh * (klen + vlen) * 2;
      out.kv_kib_per_tok = Math.round(bpt / 1024 * 10) / 10;
      out.kv_mib_at_8k = Math.round(bpt * 8192 / 1048576 * 10) / 10;
      out.kv_mib_at_8k_q8 = Math.round(bpt * 8192 / 1048576 / 2 * 10) / 10;
    }
    const keys = Object.keys(kv).filter((k) => !k.startsWith('tokenizer.ggml.'));
    out.other_keys = keys.filter((k) => !/^(general\.|.*\.(block_count|embedding_length|attention\.|context_length|expert_|feed_forward_length))/.test(k)).slice(0, 12);
  } catch (e) { out.error = String(e && e.message ? e.message : e); }
  results.push(out);
}
console.log(JSON.stringify(results, null, 1));
