// MARKDOWN - a small, SAFE renderer for the chat transcript.
//
// WHY: a model reply is markdown (headings, lists, code, bold, links) and it
// was being painted as raw text with the asterisks and backticks showing.
//
// THE SAFETY RULE: this renderer builds DOM nodes and sets textContent only.
// It never assigns innerHTML and never uses new Function/eval, so script that
// a model or a web page put in a reply is shown as TEXT and cannot execute.
// Under the served CSP (script-src 'self') inline script would be blocked
// anyway; this module does not rely on that second line of defence.
//
// SUPPORTED BLOCKS: fenced code (```lang ... ```), headings (# .. ######),
// unordered lists (-, *, +), ordered lists (1.), blockquotes (>), paragraphs
// with line breaks.
// SUPPORTED INLINE: `code`, **bold**, *italic* / _italic_, [label](http(s)url).
// Anything else (tables, images, raw HTML) stays literal text.

function textNode(doc, value) {
  if (doc && typeof doc.createTextNode === 'function') return doc.createTextNode(String(value));
  const n = doc.createElement('span');
  n.textContent = String(value);
  return n;
}

function make(doc, tag, cls, text) {
  const node = doc.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

function safeHref(url) {
  try {
    const u = new URL(String(url));
    return (u.protocol === 'http:' || u.protocol === 'https:') ? u.href : null;
  } catch { return null; }
}

// Inline markdown inside one line of text. Code spans win: their content is
// never parsed again. Bold and italic are single-level inside plain runs.
function appendInline(parent, text, doc) {
  const value = String(text);
  if (!value) return;
  const parts = value.split(/(`[^`]+`)/g);
  for (const part of parts) {
    if (!part) continue;
    if (part.length >= 2 && part.startsWith('`') && part.endsWith('`')) {
      parent.appendChild(make(doc, 'code', 'md-code', part.slice(1, -1)));
      continue;
    }
    // links first: [label](url)
    const linkRe = /\[([^\]]+)\]\(([^\s)]+)\)/g;
    let last = 0;
    let m;
    while ((m = linkRe.exec(part)) !== null) {
      if (m.index > last) appendEmphasis(parent, part.slice(last, m.index), doc);
      const href = safeHref(m[2]);
      if (href) {
        const a = make(doc, 'a', 'md-link', m[1]);
        if (typeof a.setAttribute === 'function') {
          a.setAttribute('href', href);
          a.setAttribute('target', '_blank');
          a.setAttribute('rel', 'noreferrer noopener');
        }
        parent.appendChild(a);
      } else {
        parent.appendChild(textNode(doc, m[0]));
      }
      last = m.index + m[0].length;
    }
    if (last < part.length) appendEmphasis(parent, part.slice(last), doc);
  }
}

function appendEmphasis(parent, text, doc) {
  // **bold** then *italic* / _italic_. Unmatched markers stay literal.
  const re = /(\*\*[^*\n]+\*\*|\*[^*\n]+\*|_[^_\n]+_)/g;
  let last = 0;
  let m;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) parent.appendChild(textNode(doc, text.slice(last, m.index)));
    const tok = m[0];
    if (tok.startsWith('**')) {
      parent.appendChild(make(doc, 'strong', 'md-strong', tok.slice(2, -2)));
    } else {
      parent.appendChild(make(doc, 'em', 'md-em', tok.slice(1, -1)));
    }
    last = m.index + tok.length;
  }
  if (last < text.length) parent.appendChild(textNode(doc, text.slice(last)));
}

function appendParagraphLines(parent, lines, doc) {
  const p = make(doc, 'div', 'md-p');
  lines.forEach((line, i) => {
    if (i > 0) p.appendChild(doc.createElement('br'));
    appendInline(p, line, doc);
  });
  parent.appendChild(p);
}

// Render `text` into `container` (any element with appendChild). Returns the
// container. If the text carries no markdown syntax at all, a single text node
// is appended so plain replies stay byte-for-byte what they were.
const HAS_MARKDOWN = /(^|\n)(```|#{1,6}\s|\s*[-*+]\s|\s*\d+[.)]\s|>\s)|(\*\*|`[^`]+`|\[[^\]]+\]\(https?:)/;

export function hasMarkdown(text) {
  return HAS_MARKDOWN.test(String(text || ''));
}

export function renderMarkdownInto(container, text, doc = globalThis.document) {
  const source = String(text === undefined || text === null ? '' : text).replace(/\r\n?/g, '\n');
  if (!source) return container;
  if (!hasMarkdown(source)) { container.appendChild(textNode(doc, source)); return container; }

  const lines = source.split('\n');
  let i = 0;
  let para = [];
  const flush = () => { if (para.length) { appendParagraphLines(container, para, doc); para = []; } };
  while (i < lines.length) {
    const line = lines[i];
    // fenced code block
    const fence = /^\s*```(.*)$/.exec(line);
    if (fence) {
      flush();
      const body = [];
      i += 1;
      while (i < lines.length && !/^\s*```\s*$/.test(lines[i])) { body.push(lines[i]); i += 1; }
      if (i < lines.length) i += 1; // closing fence
      const pre = make(doc, 'pre', 'md-pre');
      const code = make(doc, 'code', 'md-code', body.join('\n'));
      if (fence[1] && fence[1].trim() && typeof code.setAttribute === 'function') code.setAttribute('data-lang', fence[1].trim());
      pre.appendChild(code);
      container.appendChild(pre);
      continue;
    }
    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    if (heading) {
      flush();
      const level = Math.min(4, Math.max(2, heading[1].length + 1)); // h2..h4
      const h = make(doc, 'h' + level, 'md-h');
      appendInline(h, heading[2], doc);
      container.appendChild(h);
      i += 1;
      continue;
    }
    const quote = /^\s*>\s?(.*)$/.exec(line);
    if (quote) {
      flush();
      const q = make(doc, 'blockquote', 'md-quote');
      const ql = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) { ql.push(lines[i].replace(/^\s*>\s?/, '')); i += 1; }
      appendParagraphLines(q, ql, doc);
      container.appendChild(q);
      continue;
    }
    const ul = /^\s*[-*+]\s+(.*)$/.exec(line);
    if (ul) {
      flush();
      const list = make(doc, 'ul', 'md-ul');
      while (i < lines.length) {
        const item = /^\s*[-*+]\s+(.*)$/.exec(lines[i]);
        if (!item) break;
        const li = make(doc, 'li');
        appendInline(li, item[1], doc);
        list.appendChild(li);
        i += 1;
      }
      container.appendChild(list);
      continue;
    }
    const ol = /^\s*\d+[.)]\s+(.*)$/.exec(line);
    if (ol) {
      flush();
      const list = make(doc, 'ol', 'md-ol');
      while (i < lines.length) {
        const item = /^\s*\d+[.)]\s+(.*)$/.exec(lines[i]);
        if (!item) break;
        const li = make(doc, 'li');
        appendInline(li, item[1], doc);
        list.appendChild(li);
        i += 1;
      }
      container.appendChild(list);
      continue;
    }
    if (/^\s*$/.test(line)) { flush(); i += 1; continue; }
    para.push(line);
    i += 1;
  }
  flush();
  return container;
}
