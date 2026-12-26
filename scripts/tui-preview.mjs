import { bannerLines, PALETTE } from 'file:///E:/pc-manager/src/tui/theme.mjs';
import { promptLines, box, kvLines } from 'file:///E:/pc-manager/src/tui/render.mjs';
const mode = 'truecolor';
const lines = [];
lines.push(...bannerLines(mode));
lines.push('');
const [top, bottom] = promptLines(mode, { cwd: 'E:/pc-manager', tier: 'LFM3-Omni 2B', engine: 'READY', width: 100 });
lines.push(top);
lines.push(bottom + 'Reply with exactly one word: pong');
lines.push('');
const turn = box(mode, { title: 'CIPHER · LFM3-Omni-2B-Q4_K_M', lines: ['pong'], width: 100, frame: 'blue', accent: 'pink' });
lines.push(...turn);
lines.push('  ' + '8.7 tok/s · 2290→2 tok · ttft 3.85s · turn 4.1s');
lines.push('');
const st = box(mode, { title: 'STATUS', lines: kvLines(mode, [['name','Cipher'],['version','0.1.0'],['engine','READY · LFM3-Omni-2B-Q4_K_M.gguf · lfm3 · ctx 8192']]), width: 100, frame: 'blue', accent: 'pink' });
lines.push(...st);
const raw = lines.join('\n');
// Convert ANSI to HTML spans for the preview.
let html = '';
let open = false;
for (let i = 0; i < raw.length; i++) {
  if (raw[i] === '\x1b' && raw[i+1] === '[') {
    const end = raw.indexOf('m', i);
    const code = raw.slice(i+2, end);
    if (code === '39' || code === '0') { if (open) { html += '</span>'; open = false; } }
    else if (code.startsWith('38;2;')) { if (open) html += '</span>'; const [r,g,b] = code.slice(5).split(';').map(Number); html += '<span style="color:rgb(' + r + ',' + g + ',' + b + ')">'; open = true; }
    else if (code === '1') { html += '<span style="font-weight:700">'; open = true; }
    else if (code === '22') { html += '</span>'; open = false; }
    i = end;
  } else {
    const ch = raw[i];
    html += ch === '&' ? '&amp;' : ch === '<' ? '&lt;' : ch === '>' ? '&gt;' : ch === '\n' ? '<br>' : ch;
  }
}
const page = '<!doctype html><meta charset="utf-8"><body style="margin:0;background:#101418;color:#c8d0d8;font:14px/1.25 Consolas,monospace;padding:14px 18px;width:900px"><pre style="margin:0;white-space:pre-wrap">' + html + '</pre></body>';
import fs from 'node:fs';
fs.writeFileSync('E:/cipher-platform/evidence/tui-preview.html', page, 'utf8');
console.log('preview written', page.length);