// THE SURFACE INVENTORY - every interactive element in every shipped surface,
// enumerated from the LIVE DOM of an isolated running instance, plus the API
// route table with each route's unauthenticated refusal measured.
//
// WHAT THIS NEVER TOUCHES
//   Production. Ports 8741 and 8788 are never contacted and a request naming
//   either is REFUSED rather than sent. Nothing may leave loopback. The resident
//   engine port is held by this script's own socket, so no resident engine can be
//   spawned by anything this inventory does.
//
// WHAT THIS DOES NOT DO
//   It activates NOTHING except navigation controls, and it refuses to click a
//   control whose own label looks destructive. Side-effecting and device-facing
//   API routes are enumerated but NOT probed: they belong to the Phase 4
//   boundary battery, which runs in a dedicated isolated instance.

import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL, fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../', import.meta.url));
const STAMP = new Date().toISOString().replace(/[:.]/g, '-');
const HOME = path.join('L:/CipherScratch', 'surface-inventory-' + STAMP);
const OUT = path.join(REPO, 'artifacts', 'surface-inventory-' + STAMP);
const DOC = path.join(REPO, 'docs', 'audit', '2026-12-04-surface-inventory.md');

const CIPHER_PORT = String(process.env.INVENTORY_CIPHER_PORT || 8796);
const RESIDENT_PORT = Number(process.env.INVENTORY_RESIDENT_PORT || 8795);
const PRODUCTION_PORTS = [8741, 8788];

// CIPHER_HOME MUST be scratch before any src import.
process.env.CIPHER_HOME = HOME;
process.env.CIPHER_PORT = CIPHER_PORT;
process.env.CIPHER_PRODUCTION = '0';
process.env.CIPHER_ACTOR_WORKER = 'minimax';
process.env.COVERT_PORT = String(RESIDENT_PORT);
process.env.COVERT_TOKEN_FILE = path.join(HOME, 'state', 'resident-engine-token');

fs.mkdirSync(path.join(HOME, 'state'), { recursive: true });
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(path.dirname(DOC), { recursive: true });

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const redact = (text) => String(text == null ? '' : text).replace(/\b[0-9a-fA-F]{64}\b/g, '<redacted-64hex>');
const isLoopback = (target) => /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:|\/|$)/i.test(String(target));
const cap = (text, n) => { const s = String(text == null ? '' : text); return s.length > n ? s.slice(0, n) + '...' : s; };

const nodeOrigins = [];
const externalOrigins = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const target = String(url);
  nodeOrigins.push(target.replace(/\?.*$/, ''));
  if (!isLoopback(target)) externalOrigins.push(target.replace(/\?.*$/, ''));
  for (const port of PRODUCTION_PORTS) {
    if (target.includes(':' + port)) throw new Error('PRODUCTION_CONTACT_REFUSED ' + target);
  }
  return realFetch(url, init);
};

const residentGuard = net.createServer((socket) => { try { socket.destroy(); } catch { /* nothing to do */ } });
await new Promise((resolve, reject) => {
  residentGuard.once('error', reject);
  residentGuard.listen(RESIDENT_PORT, '127.0.0.1', resolve);
});

const { startServer } = await import('../src/server.mjs');
const { chromium } = await import(pathToFileURL('E:/nodejs/node-v26.4.0-win-x64/node_modules/@playwright/cli/node_modules/playwright-core/index.mjs').href);

function listeners(ports) {
  try {
    const out = execFileSync('powershell.exe', ['-NoProfile', '-Command',
      'Get-NetTCPConnection -LocalPort ' + ports.join(',') + ' -State Listen -ErrorAction SilentlyContinue | Select-Object LocalPort,OwningProcess | ConvertTo-Json -Compress'],
      { encoding: 'utf8', timeout: 25000, windowsHide: true });
    const text = String(out).trim();
    if (!text) return {};
    const parsed = JSON.parse(text);
    const rows = Array.isArray(parsed) ? parsed : [parsed];
    const map = {};
    for (const row of rows) map[String(row.LocalPort)] = Number(row.OwningProcess);
    return map;
  } catch {
    return {};
  }
}

const SURFACES = [
  { id: 'deck', path: '/index.html', role: 'Cipher control deck (shipped)' },
  { id: 'desktop-chat', path: '/desktop/index.html', role: 'Cipher desktop app - 01 CHAT (shipped)' },
  { id: 'desktop-work', path: '/desktop/work.html', role: 'Cipher desktop app - WORK (shipped)' },
  { id: 'desktop-cloud', path: '/desktop/cloud.html', role: 'Cipher desktop app - CLOUD (shipped)' },
  { id: 'constellation', path: '/constellation/index.html', role: 'experiment surface' },
  { id: 'circuit', path: '/circuit/index.html', role: 'experiment surface' },
  { id: 'nextgen-chat', path: '/nextgen/chat-ui.html', role: 'experiment surface' },
  { id: 'nextgen-companion', path: '/nextgen/companion-tablet.html', role: 'experiment surface' },
  { id: 'nextgen-pair', path: '/nextgen/pair.html', role: 'experiment surface' },
  { id: 'nextgen-work', path: '/nextgen/work-ui.html', role: 'experiment surface' },
];

// A control whose own label reads like a destructive act is never clicked here.
const DANGER = /shutdown|delete|remove|purge|reset|restart|uninstall|revoke|clear|kill|stop|swap|install|execute|approve|grant|write|push|pull|reboot|format|destroy|erase|wipe|disable|unload|retract|quit|exit|sign\s*out/i;

// Device-facing and side-effecting route families are enumerated but never probed.
const NO_PROBE = [
  /^\/api\/desktop\//, /^\/api\/adb\//, /^\/api\/browser\//, /^\/api\/vision\//,
  /^\/api\/camera\//, /^\/api\/audio\//, /^\/api\/godot\/export$/, /^\/api\/plugins\//,
  /^\/api\/models\/swap$/, /^\/api\/engine\//, /^\/api\/authority\//, /^\/api\/pending\//,
  /^\/api\/assessment\/action$/, /^\/api\/cyber-sop\/execute$/, /^\/api\/shutdown$/,
  /^\/api\/mesh\/report$/, /^\/api\/chat$/, /^\/api\/delegation$/, /^\/api\/delegation\/local$/,
  /^\/api\/delegation\/local\/cancel$/, /^\/api\/delegation\/cancel$/, /^\/api\/turn$/,
];

const ELEMENT_SELECTOR = 'button, input, select, textarea, a[href], summary, [role="button"], [role="tab"], [role="switch"], [role="menuitem"], [role="link"], [tabindex], [data-route], [data-section], [data-action], [onclick]';

function parseRoutes(source) {
  const lines = source.split(/\r?\n/);
  const map = new Map();
  const add = (routePath, method, shape, line) => {
    if (!routePath || !routePath.startsWith('/api/')) return;
    if (!map.has(routePath)) map.set(routePath, { path: routePath, methods: new Set(), shape, line });
    map.get(routePath).methods.add(method);
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.includes('/api/')) continue;
    const exact = line.match(/(?:p|url\.pathname) === '(\/api\/[^']*)'/);
    const starts = line.match(/p\.startsWith\('(\/api\/[^']*)'\)/);
    const ends = line.match(/p\.endsWith\('(\/[^']*)'\)/);
    if (!exact && !starts) continue;
    let method = 'ANY';
    const own = line.match(/req\.method === '([A-Z]+)'/);
    if (own) method = own[1];
    else {
      for (let k = i; k < Math.min(lines.length, i + 3); k++) {
        const notAllowed = lines[k].match(/req\.method !== '([A-Z]+)'/);
        const allowed = lines[k].match(/req\.method === '([A-Z]+)'/);
        if (notAllowed) { method = notAllowed[1]; break; }
        if (allowed) { method = allowed[1]; break; }
      }
    }
    if (exact) add(exact[1], method, 'exact', i + 1);
    else add(starts[1] + (ends ? '<id>' + ends[1] : '<id>'), method, ends ? 'prefix+suffix' : 'prefix', i + 1);
  }
  return [...map.values()].map((r) => ({ path: r.path, methods: [...r.methods].sort(), shape: r.shape, line: r.line }))
    .sort((a, b) => a.path.localeCompare(b.path));
}

function concretePath(routePath) {
  return routePath.replace('<id>', 'probe-nonexistent-id');
}

const report = {
  schema: 'cipher-surface-inventory/1',
  at: new Date().toISOString(),
  label: 'ISOLATED INSTANCE - live DOM inventory of every shipped surface; production 8741/8788 never contacted',
  home: HOME,
  ports: { cipher: Number(CIPHER_PORT), resident_guard: RESIDENT_PORT },
  element_selector: ELEMENT_SELECTOR,
  port_table_before: null,
  port_table_after: null,
  surfaces: [],
  routes: [],
  node_origins: null,
  browser_origins: null,
  console: { errors: [], page_errors: [] },
  checks: {},
  failure: null,
  verdict: null,
};

let browser = null;
let server = null;
const browserRequests = [];
const failedResponses = [];

try {
  report.port_table_before = listeners([Number(CIPHER_PORT), RESIDENT_PORT, 8741, 8788]);
  ({ server } = await startServer());
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage();
  page.on('request', (request) => { browserRequests.push({ method: request.method(), url: request.url().replace(/\?.*$/, '') }); });
  page.on('response', (response) => { if (response.status() >= 400) failedResponses.push({ status: response.status(), url: response.url() }); });
  page.on('console', (message) => { if (message.type() === 'error') report.console.errors.push(redact(message.text()).slice(0, 300)); });
  page.on('pageerror', (error) => { report.console.page_errors.push(redact(String(error && error.message ? error.message : error)).slice(0, 300)); });

  const collect = () => page.evaluate((selector) => {
    const seen = new Set();
    const out = [];
    for (const el of document.querySelectorAll(selector)) {
      if (seen.has(el)) continue;
      seen.add(el);
      const rect = el.getBoundingClientRect();
      const style = window.getComputedStyle(el);
      const visible = !el.hidden && style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0;
      const attrs = {};
      for (const a of el.attributes) {
        if (a.name === 'class' || a.name === 'style') continue;
        attrs[a.name] = String(a.value).slice(0, 120);
      }
      const container = el.closest('[data-section], section, nav, header, footer, form, dialog, [id]');
      const text = (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 120);
      const tag = el.tagName.toLowerCase();
      const type = el.getAttribute('type') || null;
      const name = el.getAttribute('name') || null;
      const base = tag + (el.id ? '#' + el.id : '') + (name ? '[name=' + name + ']' : '') + (type ? '[type=' + type + ']' : '') + '|' + text.slice(0, 40);
      let signature = base;
      let n = 2;
      while (out.some((o) => o.signature === signature)) { signature = base + '#' + n; n++; }
      out.push({
        signature,
        tag,
        type,
        id: el.id || null,
        name,
        text,
        aria_label: el.getAttribute('aria-label') || null,
        title: el.getAttribute('title') || null,
        href: el.getAttribute('href') || null,
        disabled: el.disabled === true || el.getAttribute('aria-disabled') === 'true',
        visible,
        width: Math.round(rect.width),
        height: Math.round(rect.height),
        container: container ? container.tagName.toLowerCase() + (container.id ? '#' + container.id : '') : null,
        attrs,
      });
    }
    return {
      title: document.title,
      url: location.pathname + location.search,
      ready: document.readyState,
      iframes: document.querySelectorAll('iframe').length,
      elements: out,
    };
  }, ELEMENT_SELECTOR);

  const visibleSignatures = () => page.evaluate((selector) => {
    const out = [];
    for (const el of document.querySelectorAll(selector)) {
      const rect = el.getBoundingClientRect();
      const style = window.getComputedStyle(el);
      const visible = !el.hidden && style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0;
      if (!visible) continue;
      const text = (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40);
      out.push(el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + '|' + text);
    }
    return out;
  }, ELEMENT_SELECTOR);

  const dismissCommission = async () => {
    const state = await page.evaluate(() => {
      const dialog = document.querySelector('#commission');
      if (!dialog || dialog.hidden) return { visible: false, has_later: false };
      return { visible: true, has_later: Boolean(document.querySelector('#commission-later')) };
    });
    if (!state.visible || !state.has_later) return false;
    try { await page.click('#commission-later', { timeout: 8000 }); return true; } catch { return false; }
  };

  for (const surface of SURFACES) {
    const entry = {
      id: surface.id,
      path: surface.path,
      role: surface.role,
      loaded: false,
      title: null,
      url: null,
      ready: null,
      iframes: 0,
      element_count: 0,
      visible_count: 0,
      views: [],
      nav_candidates: 0,
      nav_clicked: [],
      nav_skipped_danger: [],
      nav_skipped_hidden: [],
      nav_invoked_hidden: [],
      nav_navigations: [],
      nav_reopened: 0,
      nav_errors: [],
      requests: [],
      failed_responses: [],
      elements: [],
      screenshots: [],
      screenshot_errors: [],
      failure: null,
    };
    try {
      const reqStart = browserRequests.length;
      const failStart = failedResponses.length;
      await page.goto('http://127.0.0.1:' + CIPHER_PORT + surface.path, { waitUntil: 'domcontentloaded', timeout: 120000 });
      await sleep(1200);
      await dismissCommission();
      await sleep(400);
      const shot = async (suffix) => {
        try {
          const file = path.join(OUT, surface.id + '-' + suffix + '.png');
          await page.screenshot({ path: file, fullPage: false });
          entry.screenshots.push(path.basename(file));
        } catch (error) {
          entry.screenshot_errors.push(String(error && error.message ? error.message : error).slice(0, 200));
        }
      };
      await shot('initial');
      const base = await collect();
      entry.loaded = true;
      entry.title = base.title;
      entry.url = base.url;
      entry.ready = base.ready;
      entry.iframes = base.iframes;
      entry.elements = base.elements;
      entry.element_count = base.elements.length;
      entry.visible_count = base.elements.filter((e) => e.visible).length;
      entry.views.push({ view: 'initial', url: base.url, visible: base.elements.filter((e) => e.visible).map((e) => e.signature).slice(0, 80) });

      const tagNavCandidates = () => page.evaluate((selector) => {
        const out = [];
        let i = 0;
        for (const el of document.querySelectorAll(selector)) {
          const isNav = el.hasAttribute('data-route') || el.hasAttribute('data-section') || el.hasAttribute('data-tab') || el.getAttribute('role') === 'tab' || Boolean(el.closest('nav'));
          if (!isNav) continue;
          el.setAttribute('data-inv-nav', String(i));
          const label = ((el.textContent || '') + ' ' + (el.id || '') + ' ' + (el.getAttribute('data-route') || '') + ' ' + (el.getAttribute('data-section') || '') + ' ' + (el.getAttribute('data-tab') || '') + ' ' + (el.getAttribute('data-action') || '')).replace(/\s+/g, ' ').trim();
          const rect = el.getBoundingClientRect();
          const style = window.getComputedStyle(el);
          const visible = !el.hidden && style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0;
          out.push({ index: i, label: label.slice(0, 140), tag: el.tagName.toLowerCase(), visible });
          i++;
        }
        return out;
      }, ELEMENT_SELECTOR);
      const navIndexes = await tagNavCandidates();
      entry.nav_candidates = navIndexes.length;

      let clicked = 0;
      for (const candidate of navIndexes) {
        if (clicked >= 40) break;
        if (DANGER.test(candidate.label)) { entry.nav_skipped_danger.push(candidate.label); continue; }
        let before = browserRequests.length;
        let invoked = 'operator_click';
        // A click can navigate: a rail link to another surface, or a reload of
        // this one. Either replaces the document, so every tag placed up front
        // is gone and the controls still to be pressed would be reported as
        // failures that are the instrument's own doing. Re-open the surface,
        // re-tag, and press the control by its label in the fresh DOM.
        const stillHere = await page.evaluate((idx) => Boolean(document.querySelector('[data-inv-nav="' + idx + '"]')), candidate.index);
        if (!stillHere) {
          entry.nav_reopened++;
          await page.goto('http://127.0.0.1:' + CIPHER_PORT + surface.path, { waitUntil: 'domcontentloaded', timeout: 120000 });
          await sleep(1200);
          await dismissCommission();
          await sleep(400);
          before = browserRequests.length;
          const fresh = await tagNavCandidates();
          const match = fresh.find((c) => c.label === candidate.label);
          if (!match) {
            entry.nav_errors.push({
              label: candidate.label,
              error: 'control is not present after re-opening this surface',
              blocked: { present: false, after_reopen: true },
            });
            continue;
          }
          candidate.index = match.index;
          candidate.visible = match.visible;
        }
        if (!candidate.visible) {
          // The control sits inside a closed overlay (the deck stays hidden until
          // the product opens it). Invoke the PRODUCT'S OWN click handler so the
          // product renders the section. The DOM is never forced open.
          const ok = await page.evaluate((idx) => {
            const el = document.querySelector('[data-inv-nav="' + idx + '"]');
            if (!el) return false;
            el.click();
            return true;
          }, candidate.index);
          if (!ok) { entry.nav_skipped_hidden.push(candidate.label); continue; }
          invoked = 'product_handler_invoked_while_overlay_closed';
          entry.nav_invoked_hidden.push(candidate.label);
        } else {
          try {
            await page.click('[data-inv-nav="' + candidate.index + '"]', { timeout: 4000 });
          } catch (error) {
            // The reason a control cannot be clicked IS the finding. Truncating it
            // threw away the only evidence that tells a covered control apart from
            // an unstable one, so the full text is kept and the hit test below
            // names what is actually on top at the control's own centre.
            const blocked = await page.evaluate((idx) => {
              const el = document.querySelector('[data-inv-nav="' + idx + '"]');
              if (!el) return { present: false };
              const rect = el.getBoundingClientRect();
              const cx = Math.round(rect.left + rect.width / 2);
              const cy = Math.round(rect.top + rect.height / 2);
              const top = document.elementFromPoint(cx, cy);
              const style = window.getComputedStyle(el);
              const describe = (node) => {
                if (!node) return null;
                const cls = typeof node.className === 'string' ? node.className.trim() : '';
                return node.tagName.toLowerCase() + (node.id ? '#' + node.id : '') + (cls ? '.' + cls.split(/\s+/).join('.') : '');
              };
              const topStyle = top ? window.getComputedStyle(top) : null;
              const topRect = top ? top.getBoundingClientRect() : null;
              const ancestors = (node) => { const out = []; let n = node; while (n && n.nodeType === 1 && out.length < 12) { out.push(describe(n)); n = n.parentElement; } return out; };
              return {
                present: true,
                rect: { x: Math.round(rect.left), y: Math.round(rect.top), w: Math.round(rect.width), h: Math.round(rect.height) },
                in_viewport: cx >= 0 && cy >= 0 && cx <= window.innerWidth && cy <= window.innerHeight,
                topmost: describe(top),
                topmost_is_target: Boolean(top && (top === el || el.contains(top))),
                topmost_is_ancestor: Boolean(top && top.contains(el)),
                pointer_events: style.pointerEvents,
                visibility: style.visibility,
                display: style.display,
                opacity: style.opacity,
                target_position: style.position,
                target_z_index: style.zIndex,
                top_position: topStyle ? topStyle.position : null,
                top_z_index: topStyle ? topStyle.zIndex : null,
                top_pointer_events: topStyle ? topStyle.pointerEvents : null,
                top_rect: topRect ? { x: Math.round(topRect.left), y: Math.round(topRect.top), w: Math.round(topRect.width), h: Math.round(topRect.height) } : null,
                top_ancestors: top ? ancestors(top) : null,
                target_ancestors: ancestors(el),
                top_html: top ? String(top.outerHTML).slice(0, 160) : null,
                covered_by_dialog: Boolean(top && top.closest('#deck, #panel, [role="dialog"]')),
              };
            }, candidate.index);
            // A dialog the product opened covers the controls underneath it, which
            // is what a dialog is for. The question this instrument answers is
            // whether a control can be pressed at all - not whether it can be
            // pressed through an open dialog. Close it the way the operator does
            // and try once more.
            if (blocked && blocked.covered_by_dialog) {
              const closed = await page.evaluate(() => {
                const dlg = document.querySelector('#deck:not([hidden]), #panel:not([hidden]), [role="dialog"]:not([hidden])');
                if (!dlg) return false;
                const close = dlg.querySelector('#deck-close, #panel-close, [aria-label="Close"]');
                if (!close) return false;
                close.click();
                return true;
              });
              if (closed) {
                await sleep(400);
                try {
                  await page.click('[data-inv-nav="' + candidate.index + '"]', { timeout: 4000 });
                  invoked = 'clicked_after_closing_dialog';
                } catch (retryError) {
                  entry.nav_errors.push({
                    label: candidate.label,
                    error: redact(String(retryError && retryError.message ? retryError.message : retryError)).slice(0, 1200),
                    blocked,
                    dialog_closed_first: true,
                  });
                  continue;
                }
              } else {
                entry.nav_errors.push({
                  label: candidate.label,
                  error: redact(String(error && error.message ? error.message : error)).slice(0, 1200),
                  blocked,
                });
                continue;
              }
            } else {
              entry.nav_errors.push({
                label: candidate.label,
                error: redact(String(error && error.message ? error.message : error)).slice(0, 1200),
                blocked,
              });
              continue;
            }
          }
        }
        clicked++;
        if (clicked === 1) await shot('after-first-nav');
        await sleep(900);
        const url = await page.evaluate(() => location.pathname + location.search);
        if (url !== surface.path) entry.nav_navigations.push({ label: candidate.label, to: url });
        const visible = await visibleSignatures();
        entry.views.push({ view: 'nav:' + candidate.label.slice(0, 60), url, invoked, visible: visible.slice(0, 80) });
        entry.nav_clicked.push({ label: candidate.label, url, invoked, new_requests: browserRequests.length - before });
        // Sections render on demand, so ALWAYS re-collect: a control can add
        // elements that were not in the DOM when the surface first loaded.
        if (entry.elements.length < 3000) {
          const moved = await collect();
          entry.elements = entry.elements.concat(moved.elements.filter((e) => !entry.elements.some((x) => x.signature === e.signature)));
          entry.element_count = entry.elements.length;
        }
      }
      const mine = browserRequests.slice(reqStart).filter((r) => r.url.includes(':' + CIPHER_PORT))
        .map((r) => ({ method: r.method, path: r.url.replace('http://127.0.0.1:' + CIPHER_PORT, '') }));
      const unique = new Map();
      for (const r of mine) unique.set(r.method + ' ' + r.path, r);
      // The last click may have navigated away. The final screenshot must describe
      // THIS surface, never the page a control led to.
      const finalUrl = await page.evaluate(() => location.pathname + location.search);
      if (finalUrl !== surface.path) {
        await page.goto('http://127.0.0.1:' + CIPHER_PORT + surface.path, { waitUntil: 'domcontentloaded', timeout: 120000 });
        await sleep(1200);
        await dismissCommission();
        await sleep(400);
        entry.nav_reopened++;
      }
      await shot('final');
      entry.requests = [...unique.values()].sort((a, b) => (a.method + a.path).localeCompare(b.method + b.path));
      entry.failed_responses = failedResponses.slice(failStart).map((r) => ({ status: r.status, path: r.url.replace('http://127.0.0.1:' + CIPHER_PORT, '') }));
    } catch (error) {
      entry.failure = redact(String(error && error.message ? error.message : error)).slice(0, 300);
    }
    report.surfaces.push(entry);
    fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2) + '\n');
    console.log('SURFACE ' + entry.id + ' elements=' + entry.element_count + ' visible=' + entry.visible_count + ' nav_activated=' + entry.nav_clicked.length + ' nav_invoked_hidden=' + entry.nav_invoked_hidden.length + ' nav_danger=' + entry.nav_skipped_danger.length + ' nav_errors=' + entry.nav_errors.length + ' nav_navigations=' + entry.nav_navigations.length + ' reopened=' + entry.nav_reopened + ' failure=' + (entry.failure ? 'YES' : 'no'));
  }

  const source = fs.readFileSync(path.join(REPO, 'src', 'server.mjs'), 'utf8');
  const routes = parseRoutes(source);
  for (const route of routes) {
    const row = {
      path: route.path,
      methods: route.methods,
      shape: route.shape,
      source_line: route.line,
      probed: false,
      probe_method: null,
      status: null,
      refusal_code: null,
      body_is_json: null,
      note: null,
    };
    if (NO_PROBE.some((re) => re.test(route.path))) {
      row.note = 'NOT PROBED - side-effecting or device-facing; belongs to the Phase 4 boundary battery';
      report.routes.push(row);
      continue;
    }
    const method = route.methods.includes('GET') ? 'GET' : (route.methods.includes('ANY') ? 'GET' : route.methods[0]);
    const target = 'http://127.0.0.1:' + CIPHER_PORT + concretePath(route.path);
    try {
      const init = { method, headers: { accept: 'application/json' } };
      if (method !== 'GET' && method !== 'HEAD') {
        init.headers['content-type'] = 'application/json';
        init.body = '{}';
      }
      const response = await fetch(target, init);
      const text = await response.text();
      let body = null;
      try { body = JSON.parse(text); } catch { body = null; }
      row.probed = true;
      row.probe_method = method;
      row.status = response.status;
      row.body_is_json = body !== null;
      row.refusal_code = body && typeof body === 'object' ? (body.error || body.code || null) : null;
      row.note = 'unauthenticated probe, no credentials and no csrf header';
    } catch (error) {
      row.probed = true;
      row.probe_method = method;
      row.note = 'PROBE FAILED: ' + redact(String(error && error.message ? error.message : error)).slice(0, 160);
    }
    report.routes.push(row);
  }

  report.browser_origins = [...new Set(browserRequests.map((r) => r.url.replace(/\?.*$/, '')))];
  report.node_origins = [...new Set(nodeOrigins)];
  report.port_table_after = listeners([Number(CIPHER_PORT), RESIDENT_PORT, 8741, 8788]);

  const totalElements = report.surfaces.reduce((n, s) => n + s.element_count, 0);
  const loadedSurfaces = report.surfaces.filter((s) => s.loaded).length;
  const probedRoutes = report.routes.filter((r) => r.probed).length;
  const refusedRoutes = report.routes.filter((r) => r.probed && r.status !== null && r.status >= 400 && r.status < 500).length;
  const before8741 = report.port_table_before['8741'];
  const after8741 = report.port_table_after['8741'];
  const before8788 = report.port_table_before['8788'];
  const after8788 = report.port_table_after['8788'];

  report.checks = {
    every_surface_loaded: loadedSurfaces === SURFACES.length && loadedSurfaces > 0,
    every_surface_has_elements: report.surfaces.every((s) => s.element_count > 0),
    element_total_positive: totalElements > 0,
    route_table_non_empty: report.routes.length > 0,
    route_probes_ran: probedRoutes > 0,
    no_external_origins: externalOrigins.length === 0 && report.browser_origins.every((u) => isLoopback(u)),
    production_never_contacted: !report.node_origins.some((u) => PRODUCTION_PORTS.some((p) => u.includes(':' + p))),
    production_pids_unchanged: before8741 === after8741 && before8788 === after8788,
    no_console_errors: report.console.errors.length === 0 && report.console.page_errors.length === 0,
    no_surface_load_failure: report.surfaces.every((s) => !s.failure),
  };
  report.totals = {
    surfaces: SURFACES.length,
    loaded: loadedSurfaces,
    elements: totalElements,
    routes: report.routes.length,
    routes_probed: probedRoutes,
    routes_refused_4xx_unauthenticated: refusedRoutes,
    console_errors: report.console.errors.length,
    page_errors: report.console.page_errors.length,
  };
  report.verdict = Object.values(report.checks).every(Boolean) ? 'PASS_SURFACE_INVENTORY' : 'FAIL';
} catch (error) {
  report.failure = redact(String(error && error.message ? error.message : error)).slice(0, 400);
  report.verdict = 'FAIL';
} finally {
  if (browser) { try { await browser.close(); } catch { /* best effort */ } }
  if (server) { try { await new Promise((resolve) => server.close(resolve)); } catch { /* best effort */ } }
  try { await new Promise((resolve) => residentGuard.close(resolve)); } catch { /* best effort */ }
}

fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2) + '\n');

const md = [];
md.push('# 2026-12-04 - The complete surface inventory, measured from the running product');
md.push('');
md.push('Status: MEASURED on an isolated instance. No production contact. No element was');
md.push('activated except navigation controls, and no control whose own label reads as');
md.push('destructive was clicked.');
md.push('');
md.push('Verdict: ' + report.verdict + '. Totals: ' + JSON.stringify(report.totals || {}));
md.push('');
md.push('- Isolated home: `' + HOME + '`');
md.push('- Cipher daemon port: ' + CIPHER_PORT + '; resident engine port ' + RESIDENT_PORT + ' held by this instrument');
md.push('- Production 8741/8788 never contacted. Port table before: ' + JSON.stringify(report.port_table_before) + ' after: ' + JSON.stringify(report.port_table_after));
md.push('- Element selector: `' + ELEMENT_SELECTOR + '`');
md.push('- Report: `' + path.join(OUT, 'report.json') + '`');
md.push('');
md.push('## What "interactive element" means here');
md.push('');
md.push('Every element the selector above matches in the LIVE DOM, visible or not, with its');
md.push('own text, container and attributes. Visibility is recorded per view, so a hidden');
md.push('control is never mistaken for a missing one.');
md.push('');
md.push('## Surfaces');
md.push('');
md.push('| Surface | Path | Role | Loaded | Title | Elements | Visible initially | Nav candidates | Nav clicked | Load failure |');
md.push('|---|---|---|---|---|---|---|---|---|---|');
for (const s of report.surfaces) {
  md.push('| ' + s.id + ' | `' + s.path + '` | ' + s.role + ' | ' + (s.loaded ? 'yes' : 'NO') + ' | ' + cap(s.title, 60).replace(/\|/g, '/') + ' | ' + s.element_count + ' | ' + s.visible_count + ' | ' + s.nav_candidates + ' | ' + s.nav_clicked.length + ' | ' + (s.failure ? cap(s.failure, 60).replace(/\|/g, '/') : 'none') + ' |');
}
md.push('');
for (const s of report.surfaces) {
  md.push('## ' + s.id + ' - `' + s.path + '`');
  md.push('');
  md.push(s.role + '. Title: ' + cap(s.title, 120) + '. Ready state: ' + s.ready + '. Iframes: ' + s.iframes + '.');
  md.push('');
  md.push('Screenshots of the live page: ' + (s.screenshots && s.screenshots.length ? s.screenshots.map((f) => '`' + path.join(OUT, f) + '`').join(', ') : 'none') + (s.screenshot_errors && s.screenshot_errors.length ? '. Screenshot failures: ' + s.screenshot_errors.join('; ') : '.'));
  if (s.failure) { md.push(''); md.push('LOAD FAILURE: ' + s.failure); }
  md.push('');
  md.push('Requests THIS surface made while it was open (unique): ' + (s.requests.length === 0 ? 'none' : s.requests.map((r) => r.method + ' ' + r.path).join(', ')));
  md.push('');
  md.push('Responses of 400 or worse while this surface was open: ' + (s.failed_responses.length === 0 ? 'none' : s.failed_responses.map((r) => r.status + ' ' + r.path).join(', ')));
  md.push('');
  md.push('Navigation controls: ' + s.nav_candidates + ' candidates, ' + s.nav_clicked.length + ' activated, ' + s.nav_invoked_hidden.length + ' invoked through the product own handler while an overlay was closed, ' + s.nav_skipped_danger.length + ' vetoed as destructive-shaped.');
  if (s.nav_navigations.length || s.nav_reopened) {
    md.push('Left this surface by its own click: ' + (s.nav_navigations.map((n) => '"' + cap(n.label, 40) + '" -> `' + n.to + '`').join(', ') || 'no URL change recorded') + '. The surface was re-opened ' + s.nav_reopened + ' time(s) so the remaining controls were pressed on their own surface, not on the page an earlier click had navigated to.');
  }
  if (s.nav_skipped_danger.length) {
    md.push('');
    md.push('Vetoed, never clicked: ' + s.nav_skipped_danger.map((l) => '"' + cap(l, 60) + '"').join(', '));
  }
  if (s.nav_errors.length) {
    md.push('');
    md.push('Click failures. The reason is kept in full, and the hit test names what is actually on top at the centre of the control:');
    md.push('');
    md.push('| Control | Reason | Covering element | Is target | Is ancestor | Covering z-index / position | Control z-index / position | In viewport | Dialog closed first |');
    md.push('|---|---|---|---|---|---|---|---|---|');
    for (const e of s.nav_errors) {
      const b = e.blocked && e.blocked.present ? e.blocked : null;
      md.push('| ' + cap(e.label, 40).replace(/\|/g, '/') + ' | ' + cap(e.error, 1200).replace(/\|/g, '/').replace(/\r?\n/g, ' ') + ' | ' + (b ? b.topmost : 'n/a') + ' | ' + (b ? String(b.topmost_is_target) : 'n/a') + ' | ' + (b ? String(b.topmost_is_ancestor) : 'n/a') + ' | ' + (b ? b.top_z_index + ' / ' + b.top_position : 'n/a') + ' | ' + (b ? b.target_z_index + ' / ' + b.target_position : 'n/a') + ' | ' + (b ? String(b.in_viewport) : 'n/a') + ' | ' + (e.dialog_closed_first ? 'yes' : 'no') + ' |');
    }
  }
  md.push('');
  md.push('| # | Element | Kind | Text | Container | Disabled | Visible initially | Size | Attributes |');
  md.push('|---|---|---|---|---|---|---|---|---|');
  let n = 0;
  for (const el of s.elements) {
    n++;
    const attrs = Object.entries(el.attrs).map(([k, v]) => k + '=' + cap(v, 40)).join(' ');
    md.push('| ' + n + ' | `' + cap(el.signature, 70) + '` | ' + el.tag + (el.type ? '[' + el.type + ']' : '') + ' | ' + cap(el.text, 60).replace(/\|/g, '/') + ' | ' + cap(el.container, 40) + ' | ' + (el.disabled ? 'yes' : 'no') + ' | ' + (el.visible ? 'yes' : 'no') + ' | ' + el.width + 'x' + el.height + ' | ' + cap(attrs, 160).replace(/\|/g, '/') + ' |');
  }
  md.push('');
  if (s.views.length) {
    md.push('Views reached by navigation, with the visible element count recorded per view:');
    md.push('');
    for (const v of s.views) md.push('- ' + cap(v.view, 70) + ' -> `' + v.url + '`, ' + v.visible.length + ' visible elements recorded');
    md.push('');
  }
}
md.push('## The API route table');
md.push('');
md.push('Discovered from `src/server.mjs`, then probed UNAUTHENTICATED (no credentials and no');
md.push('csrf header) against the isolated instance. A 4xx here is the refusal path working.');
md.push('Device-facing and side-effecting families are enumerated but deliberately not probed.');
md.push('');
md.push('| Method | Route | Shape | Source line | Probed | Status | Refusal code | Note |');
md.push('|---|---|---|---|---|---|---|---|');
for (const r of report.routes) {
  md.push('| ' + r.methods.join(',') + ' | `' + r.path + '` | ' + r.shape + ' | ' + r.source_line + ' | ' + (r.probed ? r.probe_method : 'no') + ' | ' + (r.status === null ? '-' : r.status) + ' | ' + cap(r.refusal_code, 60).replace(/\|/g, '/') + ' | ' + cap(r.note, 100).replace(/\|/g, '/') + ' |');
}
md.push('');
md.push('## Console and page errors');
md.push('');
md.push('Console errors: ' + report.console.errors.length + '. Page errors: ' + report.console.page_errors.length + '.');
for (const e of report.console.errors.slice(0, 40)) md.push('- console: ' + e);
for (const e of report.console.page_errors.slice(0, 40)) md.push('- page: ' + e);
md.push('');
md.push('## What this inventory does NOT prove');
md.push('');
md.push('- It does not prove what any control DOES. That is Phase 2: every element is driven,');
md.push('  its data source is broken, and a control that lies or fails silently is fixed.');
md.push('- It does not prove the refusal behaviour of the side-effecting and device-facing');
md.push('  routes listed as NOT PROBED. That is the Phase 4 battery.');
md.push('- It does not touch production, and it does not start a resident engine.');
md.push('- No visual acceptance is claimed or implied by this document.');
md.push('');

fs.writeFileSync(DOC, md.join('\n') + '\n');
console.log(JSON.stringify({ verdict: report.verdict, totals: report.totals, checks: report.checks, failure: report.failure, doc: DOC, out: OUT }, null, 2));
