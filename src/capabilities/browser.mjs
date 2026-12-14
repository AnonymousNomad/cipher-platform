import { execFile } from 'node:child_process';

// Structured browser capability. Cipher can open/search the web and read page
// content without a browser-automation binary. Reading the *live* tab requires
// a CDP/extension channel (reported honestly as NEEDS_CDP until wired).

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Cipher/0.1';

export function status() {
  return {
    available: typeof fetch === 'function',
    open: true,
    read: true,
    live_tab: false,
    reason_live_tab: 'NEEDS_CDP',
    note: 'Open/search/fetch/read work now. Reading the current live tab needs a CDP or extension bridge.',
  };
}

function safeUrl(input) {
  let u;
  try {
    u = new URL(String(input));
  } catch {
    throw new Error('invalid url');
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Error('only http(s) urls allowed');
  return u.toString();
}

function openExternal(url) {
  return new Promise((resolve) => {
    execFile('cmd', ['/c', 'start', '', url], { windowsHide: true, timeout: 8000 }, (err) => {
      resolve({ ok: !err, url, error: err ? String(err.message) : null });
    });
  });
}

export async function open({ url } = {}) {
  const u = safeUrl(url);
  return openExternal(u);
}

export async function search({ query, engine = 'ddg' } = {}) {
  if (!query || typeof query !== 'string') throw new Error('search requires query');
  const engines = {
    ddg: 'https://duckduckgo.com/?q=',
    google: 'https://www.google.com/search?q=',
    bing: 'https://www.bing.com/search?q=',
  };
  const base = engines[engine] || engines.ddg;
  const u = base + encodeURIComponent(query);
  const r = await openExternal(u);
  return { ...r, query, engine };
}

function strip(html) {
  return String(html)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

async function getHtml(url) {
  const u = safeUrl(url);
  const res = await fetch(u, { headers: { 'user-agent': UA }, redirect: 'follow' });
  const ct = res.headers.get('content-type') || '';
  const buf = Buffer.from(await res.arrayBuffer());
  const html = buf.subarray(0, 400000).toString('utf8');
  return { status: res.status, contentType: ct, html };
}

export async function fetchPage({ url, maxChars = 4000 } = {}) {
  const { status: code, contentType, html } = await getHtml(url);
  const title = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1];
  const text = strip(html).slice(0, Math.max(500, Number(maxChars) || 4000));
  return {
    ok: code >= 200 && code < 400,
    status: code,
    contentType,
    title: title ? strip(title) : null,
    text,
    chars: text.length,
  };
}

export async function links({ url } = {}) {
  const { html } = await getHtml(url);
  const base = new URL(safeUrl(url));
  const out = [];
  const seen = new Set();
  const re = /<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(html)) && out.length < 100) {
    let href;
    try {
      href = new URL(m[1], base).toString();
    } catch {
      continue;
    }
    if (!/^https?:/.test(href) || seen.has(href)) continue;
    seen.add(href);
    out.push({ href, text: strip(m[2]).slice(0, 120) });
  }
  return { ok: true, count: out.length, links: out };
}

export async function summarizeCurrent() {
  return {
    ok: false,
    error: 'NEEDS_CDP',
    note: 'Reading the current tab needs a CDP/extension bridge. Use fetchPage({url}) meanwhile.',
  };
}
