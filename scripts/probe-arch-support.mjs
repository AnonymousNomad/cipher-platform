import { readFile } from 'node:fs/promises';
import { R7Client } from '../src/r7-client.mjs';

const out = { system: null, arches: {}, neighbourhoods: {}, build: {} };

try {
  const c = new R7Client();
  const sys = await c.system();
  out.system = sys.body;
} catch (e) {
  out.system = { error: String(e && e.message ? e.message : e) };
}

function strings(buf) {
  const s = buf.toString('latin1');
  const res = [];
  let start = -1;
  for (let i = 0; i < s.length; i++) {
    const ch = s.charCodeAt(i);
    const printable = (ch >= 32 && ch <= 126);
    if (printable) { if (start === -1) start = i; }
    else { if (start !== -1 && i - start >= 3) res.push({ at: start, text: s.slice(start, i) }); start = -1; }
  }
  if (start !== -1 && s.length - start >= 3) res.push({ at: start, text: s.slice(start) });
  return res;
}

const archRe = /^(llama|qwen|gemma|lfm|granite|nemotron|olmo|mamba|jamba|rwkv|deepseek|mistral|mixtral|phi|starcoder|exaone|hunyuan|glm|ernie|seed|apertus|minimax|arcee|plamo|internlm|minicpm|smollm|cohere|command|dbrx|xverse|arctic|bloom|stablelm|openelm|jais|bitnet|bert|gpt|falcon|grok|t5|hyena|infinity|plm|dots1|bailingmoe|dream|smallthinker|llada|grovemoe|janus|cogvlm|pixtral|orion|codeshell|baichuan|mpt|refact|deci|neo-bert|jina|pangu|moe|hybrid)[a-z0-9_.\-]*$/;

const files = {
  'llama.dll': 'E:/covert-engine-r7/llama.dll',
  'covert-engine.exe': 'E:/covert-engine-r7/covert-engine.exe',
  'mtmd.dll': 'E:/covert-engine-r7/mtmd.dll'
};

for (const [label, p] of Object.entries(files)) {
  const buf = await readFile(p);
  const all = strings(buf);
  const hits = [];
  for (const s of all) {
    const t = s.text;
    if (t.length <= 40 && archRe.test(t)) hits.push(t);
  }
  out.arches[label] = { bytes: buf.length, strings: all.length, archLike: [...new Set(hits)].slice(0, 300) };

  const idx = buf.toString('latin1').indexOf('gemma4');
  if (idx >= 0) {
    const near = all.filter(s => s.at >= idx - 2500 && s.at <= idx + 2500).map(s => s.text);
    out.neighbourhoods[label] = { gemma4At: idx, nearby: near.slice(0, 200) };
  }

  const buildish = [];
  for (const s of all) {
    const t = s.text;
    if (t.length <= 120 && (/llama\.cpp|ggml|build|b\d{4}|commit|version/i.test(t)) && !/\\|\/|\s{2,}/.test(t)) buildish.push(t);
  }
  out.build[label] = [...new Set(buildish)].slice(0, 60);
}

process.stdout.write(JSON.stringify(out, null, 1));
