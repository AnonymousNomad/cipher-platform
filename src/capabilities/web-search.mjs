// WEB SEARCH - return real web search results to the model as TEXT.
//
// browser.mjs search() only OPENS a search in the operator's visible browser;
// the model never receives anything back from it. This capability fetches a
// public, KEYLESS search results page and returns parsed titles, URLs and
// snippets as plain data the model can read and cite.
//
// Endpoints, in order: DuckDuckGo HTML, DuckDuckGo Lite, Bing. Each request is
// bounded to 400 KB of body (the same bound as browser.mjs) and a short timeout.
// Failures are reported honestly: it never fabricates a result. It reads no
// credential, no environment secret and no file, uses no API key and no paid
// service, and adds no npm dependency.

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const MAX_BODY_BYTES = 400000;
const TIMEOUT_MS = 12000;
const MAX_LIMIT = 20;

// ---- text helpers --------------------------------------------------------

function fromCodePoint(n) {
  try {
    return String.fromCodePoint(n);
  } catch {
    return '';
  }
}

function decodeEntities(text) {
  return String(text)
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => fromCodePoint(Number(d)))
    .replace(/&nbsp;/gi, ' ')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&amp;/gi, '&');
}

// Inline tags are removed without adding a space (so <b>Blue</b> <b>balls</b>
// reads "Blue balls" and <strong>x</strong>? reads "x?"); block-level tags
// become a space so separate lines never run together.
function cleanText(html) {
  const s = String(html)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<\/?(?:br|p|div|li|ul|ol|tr|td|th|table|h[1-6]|blockquote)\b[^>]*>/gi, ' ')
    .replace(/<[^>]+>/g, '');
  return decodeEntities(s).replace(/\s+/g, ' ').trim();
}

function attr(attrs, name) {
  const re = new RegExp('\\b' + name + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\'|([^\\s"\'>]+))', 'i');
  const m = re.exec(String(attrs || ''));
  return m ? (m[1] ?? m[2] ?? m[3] ?? '') : '';
}

// ---- URL resolution ------------------------------------------------------

function httpUrl(value) {
  try {
    const u = new URL(String(value));
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.toString() : null;
  } catch {
    return null;
  }
}

// Resolve a result href to the REAL target URL. DuckDuckGo result links are
// redirects (//duckduckgo.com/l/?uddg=<encoded target>); Bing wraps results
// (https://www.bing.com/ck/a?...&u=a1<base64url target>). Anything that is not
// a real external http(s) target is dropped rather than returned as a link.
function resolveUrl(href) {
  let raw = decodeEntities(String(href || '')).trim();
  if (!raw) return null;
  if (raw.startsWith('//')) raw = 'https:' + raw;
  let u;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase();
  if (host === 'duckduckgo.com' || host.endsWith('.duckduckgo.com')) {
    if (u.pathname.startsWith('/l/')) {
      const target = u.searchParams.get('uddg');
      if (target) return httpUrl(target);
    }
    return null; // DDG internal/ad navigation is not a result
  }
  if (host === 'bing.com' || host.endsWith('.bing.com')) {
    if (u.pathname.startsWith('/ck/a')) {
      const enc = u.searchParams.get('u') || '';
      if (enc.startsWith('a1')) {
        const b64 = enc.slice(2).replace(/-/g, '+').replace(/_/g, '/');
        try {
          return httpUrl(Buffer.from(b64, 'base64').toString('utf8'));
        } catch {
          return null;
        }
      }
    }
    return null;
  }
  return httpUrl(u.toString());
}

function finish(items) {
  const out = [];
  const seen = new Set();
  for (const it of items) {
    if (!it || !it.url) continue;
    const title = cleanText(it.title || '').slice(0, 300);
    const snippet = cleanText(it.snippet || '').slice(0, 500);
    if (!title && !snippet) continue;
    if (seen.has(it.url)) continue;
    seen.add(it.url);
    out.push({ title: title || it.url, url: it.url, snippet });
  }
  return out;
}

// ---- parsers -------------------------------------------------------------

// DuckDuckGo HTML (html.duckduckgo.com/html/): each result is
// <a class="result__a" href="//duckduckgo.com/l/?uddg=...">Title</a> followed by
// <a class="result__snippet" ...>Snippet</a> (sometimes a <div>).
function parseDdgHtml(html) {
  const text = String(html || '');
  const re = /<a\b([^>]*\bclass\s*=\s*["'][^"']*\bresult__a\b[^"']*["'][^>]*)>([\s\S]*?)<\/a>/gi;
  const matches = [];
  let m;
  while ((m = re.exec(text))) matches.push({ attrs: m[1], inner: m[2], index: m.index, end: re.lastIndex });
  const items = [];
  for (let i = 0; i < matches.length; i++) {
    const cur = matches[i];
    const segEnd = i + 1 < matches.length ? matches[i + 1].index : Math.min(text.length, cur.end + 6000);
    const segment = text.slice(cur.end, segEnd);
    const snip = /<(a|div)\b[^>]*\bclass\s*=\s*["'][^"']*\bresult__snippet\b[^"']*["'][^>]*>([\s\S]*?)<\/\1>/i.exec(segment);
    items.push({ url: resolveUrl(attr(cur.attrs, 'href')), title: cur.inner, snippet: snip ? snip[2] : '' });
  }
  return finish(items);
}

// DuckDuckGo Lite (lite.duckduckgo.com/lite/): <a class='result-link' ...>Title</a>
// followed by <td class='result-snippet'>Snippet</td>.
function parseDdgLite(html) {
  const text = String(html || '');
  const re = /<a\b([^>]*\bclass\s*=\s*["'][^"']*\bresult-link\b[^"']*["'][^>]*)>([\s\S]*?)<\/a>/gi;
  const matches = [];
  let m;
  while ((m = re.exec(text))) matches.push({ attrs: m[1], inner: m[2], index: m.index, end: re.lastIndex });
  const items = [];
  for (let i = 0; i < matches.length; i++) {
    const cur = matches[i];
    const segEnd = i + 1 < matches.length ? matches[i + 1].index : Math.min(text.length, cur.end + 6000);
    const segment = text.slice(cur.end, segEnd);
    const snip = /<(td|div|a)\b[^>]*\bclass\s*=\s*["'][^"']*\bresult-snippet\b[^"']*["'][^>]*>([\s\S]*?)<\/\1>/i.exec(segment);
    items.push({ url: resolveUrl(attr(cur.attrs, 'href')), title: cur.inner, snippet: snip ? snip[2] : '' });
  }
  return finish(items);
}

// Bing (www.bing.com/search): each organic result is an <li class="b_algo"> block
// with <h2><a href="https://www.bing.com/ck/a?...&u=a1...">Title</a></h2> and a
// snippet in <p class="b_lineclamp..."> or the b_caption paragraph.
function parseBing(html) {
  const text = String(html || '');
  const chunks = text.split(/<li\b[^>]*\bclass\s*=\s*["'][^"']*\bb_algo\b[^"']*["'][^>]*>/i);
  const items = [];
  for (let i = 1; i < chunks.length; i++) {
    const chunk = chunks[i];
    const head = /<h2\b[^>]*>[\s\S]*?<a\b([^>]*)>([\s\S]*?)<\/a>/i.exec(chunk);
    if (!head) continue;
    const snip = /<p\b[^>]*\bclass\s*=\s*["'][^"']*\bb_lineclamp[^"']*["'][^>]*>([\s\S]*?)<\/p>/i.exec(chunk)
      || /<div\b[^>]*\bclass\s*=\s*["'][^"']*\bb_caption\b[^"']*["'][^>]*>[\s\S]*?<p\b[^>]*>([\s\S]*?)<\/p>/i.exec(chunk)
      || /<p\b[^>]*>([\s\S]*?)<\/p>/i.exec(chunk);
    items.push({ url: resolveUrl(attr(head[1], 'href')), title: head[2], snippet: snip ? snip[1] : '' });
  }
  return finish(items);
}

// A challenge / refusal page served with 200 (DuckDuckGo anomaly page, bot
// checks). Only consulted when a page yielded zero parsed results, so a real
// results page that merely mentions these words is never misread as a refusal.
const CHALLENGE_RE = /anomaly-modal|anomaly_modal|If this error persists|bots use DuckDuckGo too|unusual traffic|are you a robot|verify you are human|challenge-form/i;

// ---- transport -----------------------------------------------------------

const ENDPOINTS = [
  { engine: 'ddg', base: 'https://html.duckduckgo.com/html/?q=', parse: parseDdgHtml },
  { engine: 'ddg-lite', base: 'https://lite.duckduckgo.com/lite/?q=', parse: parseDdgLite },
  { engine: 'bing', base: 'https://www.bing.com/search?q=', parse: parseBing },
];

// `engine` names the preferred endpoint; the other endpoints remain fallbacks so
// a refusal or challenge page never turns into a fabricated or empty answer.
function endpointOrder(engine) {
  const want = String(engine || 'ddg').trim().toLowerCase();
  const primary = ENDPOINTS.find((e) => e.engine === want) || ENDPOINTS[0];
  return [primary, ...ENDPOINTS.filter((e) => e !== primary)];
}

async function readBounded(res) {
  if (typeof res.arrayBuffer === 'function') {
    const buf = Buffer.from(await res.arrayBuffer());
    return buf.subarray(0, MAX_BODY_BYTES).toString('utf8');
  }
  if (typeof res.text === 'function') {
    return String(await res.text()).slice(0, MAX_BODY_BYTES);
  }
  return '';
}

async function fetchText(fetchImpl, url) {
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), TIMEOUT_MS) : null;
  try {
    const res = await fetchImpl(url, {
      method: 'GET',
      redirect: 'follow',
      headers: {
        'user-agent': UA,
        accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
        'accept-language': 'en-US,en;q=0.9',
      },
      ...(controller ? { signal: controller.signal } : {}),
    });
    if (!res || typeof res !== 'object') throw new Error('no response object');
    const status = Number(res.status) || 0;
    const body = await readBounded(res);
    const finalUrl = typeof res.url === 'string' && res.url ? res.url : url;
    return { status, body, finalUrl };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// ---- capability ----------------------------------------------------------

/**
 * Search the web and return the results as text.
 *
 * @param {{ query?: string, maxResults?: number, engine?: 'ddg'|'ddg-lite'|'bing' }} args
 * @param {{ fetch?: typeof fetch }} [deps] injectable fetch for tests (default: global fetch)
 * @returns {Promise<object>} always resolves; never throws, never fabricates a result
 */
export async function search({ query, maxResults = 8, engine = 'ddg' } = {}, deps = {}) {
  if (typeof query !== 'string' || !query.trim()) {
    return {
      ok: false,
      error: 'INVALID_QUERY',
      detail: typeof query === 'string' ? 'query is empty' : 'query must be a non-empty string',
    };
  }
  const q = query.trim().slice(0, 400);
  const n = Number(maxResults);
  const limit = Math.max(1, Math.min(MAX_LIMIT, Number.isFinite(n) && n >= 1 ? Math.trunc(n) : 8));
  const fetchImpl = deps && typeof deps.fetch === 'function' ? deps.fetch : globalThis.fetch;
  if (typeof fetchImpl !== 'function') {
    return { ok: false, error: 'WEB_SEARCH_UNAVAILABLE', detail: 'no fetch implementation available' };
  }

  const attempts = [];
  let lastPage = null; // the last 2xx page that was NOT a challenge but parsed zero results
  for (const ep of endpointOrder(engine)) {
    const url = ep.base + encodeURIComponent(q);
    let got;
    try {
      got = await fetchText(fetchImpl, url);
    } catch (err) {
      attempts.push({ engine: ep.engine, url, status: null, error: 'FETCH_FAILED: ' + ((err && err.message) || String(err)) });
      continue;
    }
    if (!(got.status >= 200 && got.status < 400)) {
      attempts.push({ engine: ep.engine, url, status: got.status, error: 'HTTP_' + got.status });
      continue;
    }
    const html = got.body || '';
    let results = [];
    try {
      results = ep.parse(html).slice(0, limit);
    } catch {
      results = [];
    }
    if (results.length) {
      const fellBack = attempts.length > 0;
      return {
        ok: true,
        query: q,
        engine: ep.engine,
        fetched_url: got.finalUrl,
        status: got.status,
        count: results.length,
        results,
        note: fellBack
          ? `earlier endpoint(s) refused or returned nothing (${attempts.map((a) => `${a.engine}: ${a.error}`).join('; ')}); results came from ${ep.engine}. Keyless HTML endpoints, returned as text.`
          : `keyless HTML search results from ${ep.engine}, returned as text (no API key, no visible browser opened).`,
      };
    }
    if (CHALLENGE_RE.test(html)) {
      attempts.push({ engine: ep.engine, url, status: got.status, error: 'CHALLENGE_OR_REFUSAL' });
    } else {
      attempts.push({ engine: ep.engine, url, status: got.status, error: 'NO_RESULTS_PARSED' });
      lastPage = { engine: ep.engine, fetched_url: got.finalUrl, status: got.status };
    }
  }

  const detail = attempts.map((a) => `${a.engine}: ${a.error}${a.status ? ' (status ' + a.status + ')' : ''}`).join('; ');
  if (lastPage) {
    return {
      ok: false,
      error: 'WEB_SEARCH_NO_RESULTS',
      detail: 'a page was fetched but no results parsed: ' + detail,
      fetched_url: lastPage.fetched_url,
      status: lastPage.status,
    };
  }
  return { ok: false, error: 'WEB_SEARCH_UNAVAILABLE', detail: 'every search endpoint failed: ' + detail };
}
