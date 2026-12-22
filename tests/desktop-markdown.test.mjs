// MARKDOWN RENDERER in the chat transcript - the renderer is XSS-safe by
// construction: it builds DOM nodes and sets textContent, never innerHTML,
// never eval. A reply that carries markdown is rendered; a plain reply stays
// one text node. A script tag in a reply is shown as TEXT.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { renderMarkdownInto, hasMarkdown } from '../src/ui/desktop/markdown.js';

function mkEl(tag) {
  return {
    tagName: String(tag).toUpperCase(), className: '', children: [], _text: '',
    attrs: {},
    setAttribute(k, v) { this.attrs[k] = String(v); },
    getAttribute(k) { return this.attrs[k] ?? null; },
    appendChild(c) { this.children.push(c); return c; },
    set textContent(v) { this._text = String(v); this.children = []; },
    get textContent() { return this._text; },
  };
}
const doc = { createElement: (t) => mkEl(t), createTextNode: (t) => { const n = mkEl('#text'); n._text = String(t); return n; } };
function textOf(n) { return String(n._text || '') + (n.children || []).map(textOf).join(''); }
function find(n, tag) { const out = []; const walk = (x) => { if (String(x.tagName).toLowerCase() === tag) out.push(x); for (const c of x.children || []) walk(c); }; walk(n); return out; }

test('plain replies are not touched: one text node, no markdown parse', () => {
  assert.equal(hasMarkdown('The capital of Portugal is Lisbon.'), false);
  const root = mkEl('div');
  renderMarkdownInto(root, 'The capital of Portugal is Lisbon.', doc);
  assert.equal(root.children.length, 1);
  assert.equal(root.children[0].tagName, '#TEXT');
  assert.equal(textOf(root), 'The capital of Portugal is Lisbon.');
});

test('headings, lists, code, bold and links are rendered as DOM nodes', () => {
  const src = '# Title\n\n- one\n- two\n\n```js\nconst a = 1;\n```\n\n**bold** and *em* and [docs](https://example.com/x)';
  assert.equal(hasMarkdown(src), true);
  const root = mkEl('div');
  renderMarkdownInto(root, src, doc);
  assert.equal(find(root, 'h2').length, 1, 'heading');
  assert.equal(find(root, 'ul').length, 1, 'unordered list');
  assert.equal(find(root, 'li').length, 2, 'list items');
  assert.equal(find(root, 'pre').length, 1, 'fenced code');
  assert.equal(find(root, 'strong').length, 1, 'bold');
  assert.equal(find(root, 'em').length, 1, 'italic');
  const a = find(root, 'a')[0];
  assert.ok(a, 'link node');
  assert.equal(a.attrs.href, 'https://example.com/x');
  assert.equal(a.attrs.rel, 'noreferrer noopener');
  assert.ok(textOf(root).includes('const a = 1;'));
});

test('XSS-SAFETY: script markup is TEXT and dangerous hrefs are not linked', () => {
  const raw = fs.readFileSync(new URL('../src/ui/desktop/markdown.js', import.meta.url), 'utf8');
  // Check the CODE, not the prose: strip line comments so a comment that says
  // "never uses innerHTML" is not itself a hit.
  const md = raw.split(/\r?\n/).map((l) => l.replace(/^\s*\/\/.*$/, '')).join('\n');
  assert.doesNotMatch(md, /\.innerHTML\s*=/, 'the renderer must never assign innerHTML');
  assert.doesNotMatch(md, /\bnew Function\b|\beval\s*\(/, 'the renderer must never eval');
  const root = mkEl('div');
  renderMarkdownInto(root, '<script>alert(1)</script> **x** <img src=x onerror=alert(1)>', doc);
  assert.equal(find(root, 'script').length, 0, 'no script element may be created');
  assert.equal(find(root, 'img').length, 0, 'no img element may be created');
  assert.ok(textOf(root).includes('<script>alert(1)</script>'), 'script text stays literal text');
  const root2 = mkEl('div');
  renderMarkdownInto(root2, '[click](javascript:alert(1))', doc);
  assert.equal(find(root2, 'a').length, 0, 'javascript: hrefs are never linked');
  assert.ok(textOf(root2).includes('[click](javascript:alert(1))'));
});

test('the shipped app.js routes markdown replies through the renderer and stays free of innerHTML', () => {
  const app = fs.readFileSync(new URL('../src/ui/desktop/app.js', import.meta.url), 'utf8');
  assert.match(app, /import \{ renderMarkdownInto, hasMarkdown \} from '\.\/markdown\.js'/);
  assert.match(app, /if \(hasMarkdown\(String\(reply\)\)\)/);
  assert.doesNotMatch(app, /\.innerHTML\s*=/, 'app.js must not assign innerHTML');
  const html = fs.readFileSync(new URL('../src/ui/desktop/index.html', import.meta.url), 'utf8');
  assert.match(html, /<script type="module" src="\/desktop\/app\.js"><\/script>/);
});
