// PLUGIN: markdown-preview
//
// Renders a local Markdown file to safe HTML so the operator can read
// documentation in the app. It is READ-ONLY: it reads one file inside the
// workspace and writes nothing.
//
// The renderer is deliberately small and deliberately does NOT execute
// anything: no raw HTML from the document is passed through, and no script
// or style from the document is emitted. A documentation file cannot become
// code.
//
// Input  (stdin): { workspace, file }
// Output (stdout): one JSON object.

import fs from 'node:fs';
import path from 'node:path';

const input = await new Promise((resolve) => {
  let buf = '';
  process.stdin.on('data', (d) => { buf += d; });
  process.stdin.on('end', () => {
    try { resolve(JSON.parse(buf || '{}')); } catch { resolve({}); }
  });
});

const workspace = input.workspace ? path.resolve(input.workspace) : process.cwd();
const requested = String(input.file || '').trim();
if (!requested) {
  process.stdout.write(JSON.stringify({ plugin: 'markdown-preview', ok: false, error: 'file is required' }));
  process.exit(0);
}
const target = path.resolve(workspace, requested);
if (!target.startsWith(workspace + path.sep)) {
  process.stdout.write(JSON.stringify({ plugin: 'markdown-preview', ok: false, error: 'file is outside the workspace' }));
  process.exit(0);
}

let markdown;
try {
  markdown = fs.readFileSync(target, 'utf8');
} catch (e) {
  process.stdout.write(JSON.stringify({
    plugin: 'markdown-preview', ok: false, error: 'the file could not be read', detail: String(e?.message || e).slice(0, 200),
  }));
  process.exit(0);
}

const escapeHtml = (s) => String(s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** A small, safe Markdown renderer. Inline HTML is ESCAPED, never passed
 *  through, so a document can never inject markup or script. */
function render(md) {
  const lines = md.split(/\r?\n/);
  const out = [];
  let inCode = false;
  let inList = false;
  let paragraph = [];

  const flushParagraph = () => {
    if (paragraph.length) {
      out.push(`<p>${inline(paragraph.join(' '))}</p>`);
      paragraph = [];
    }
  };
  const flushList = () => {
    if (inList) { out.push('</ul>'); inList = false; }
  };
  const inline = (s) => escapeHtml(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>')
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2" rel="noreferrer noopener">$1</a>');

  for (const raw of lines) {
    const line = raw.replace(/\s+$/, '');
    if (/^```/.test(line)) {
      flushParagraph(); flushList();
      out.push(inCode ? '</code></pre>' : '<pre><code>');
      inCode = !inCode;
      continue;
    }
    if (inCode) { out.push(escapeHtml(raw)); continue; }
    if (!line.trim()) { flushParagraph(); flushList(); continue; }
    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    if (heading) {
      flushParagraph(); flushList();
      const level = heading[1].length;
      out.push(`<h${level}>${inline(heading[2])}</h${level}>`);
      continue;
    }
    const item = /^\s*[-*+]\s+(.*)$/.exec(line);
    if (item) {
      flushParagraph();
      if (!inList) { out.push('<ul>'); inList = true; }
      out.push(`<li>${inline(item[1])}</li>`);
      continue;
    }
    flushList();
    paragraph.push(line.trim());
  }
  flushParagraph();
  flushList();
  if (inCode) out.push('</code></pre>');
  return out.join('\n');
}

const html = render(markdown);
const headings = markdown.split(/\r?\n/)
  .map((l) => /^(#{1,6})\s+(.*)$/.exec(l))
  .filter(Boolean)
  .map((m) => ({ level: m[1].length, text: m[2].trim() }))
  .slice(0, 200);

process.stdout.write(JSON.stringify({
  plugin: 'markdown-preview',
  ok: true,
  file: target,
  bytes: Buffer.byteLength(markdown, 'utf8'),
  headings,
  html,
  note: 'raw HTML in the document is escaped, never passed through',
}));
