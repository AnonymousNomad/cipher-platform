import fs from 'node:fs';
function arch(file) {
  const fd = fs.openSync(file, 'r');
  const buf = Buffer.alloc(1024 * 1024);
  const n = fs.readSync(fd, buf, 0, buf.length, 0);
  fs.closeSync(fd);
  const s = buf.subarray(0, n).toString('latin1');
  const i = s.indexOf('general.architecture');
  if (i < 0) return null;
  const after = s.slice(i + 'general.architecture'.length, i + 90);
  return JSON.stringify(after.slice(0, 40));
}
for (const f of [
  'E:/models/qwen4-35b-a3b/Qwen4-35B-A3B-UD-IQ3_XXS-00001-of-00002.gguf',
  'E:/models-battery/gemma-4-26B-A4B-it-UD-Q3_K_XL.gguf',
  'E:/models/gemma4-12b/Gemma4-12B-QAT-Uncensored-HauhauCS-Balanced-Q4_K_M.gguf',
  'E:/gguf models/LFM2.5-2.6B-Uncensored-Q8_0.gguf',
]) {
  try { console.log(f.split('/').pop() + ' => ' + arch(f)); } catch (e) { console.log(f + ' ERR ' + e.message); }
}
const cache = 'E:/CipherHome/state/model-identity-cache.json';
if (fs.existsSync(cache)) {
  const j = JSON.parse(fs.readFileSync(cache, 'utf8'));
  const keys = Object.keys(j.entries || {});
  console.log('CACHE_ENTRIES ' + keys.length);
  for (const k of keys) console.log('  ' + k + ' | ' + (j.entries[k].sha256 || '').slice(0, 16) + ' | bytes ' + j.entries[k].bytes);
} else console.log('NO_CACHE_FILE');
