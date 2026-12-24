// GET A MODEL - the ModelScope browser and installer panel for the LOCAL tab.
//
// Self-contained like live-control.js: it binds its own markup in index.html,
// so app.js needs no edit. It never downloads without an explicit Install
// click, and it reports every installed model as UNCERTIFIED (cannot serve).

export function verdictClass(verdict) {
  return String(verdict || '') === 'FITS' ? 'ok' : 'bad';
}

export function formatBytesUi(bytes) {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n < 0) return 'unknown';
  if (n >= 1024 ** 3) return (n / 1024 ** 3).toFixed(1) + ' GiB';
  if (n >= 1024 ** 2) return (n / 1024 ** 2).toFixed(1) + ' MiB';
  if (n >= 1024) return (n / 1024).toFixed(1) + ' KiB';
  return n + ' B';
}

export function createModelScopePanel({ document, fetch }) {
  const state = { csrf: null, busy: false, bound: false, owner: null, repo: null, model: null, selectedQuant: null, quants: [] };
  const node = (id) => (document && typeof document.getElementById === 'function' ? document.getElementById(id) : null);
  const make = (tag, text, className) => {
    const el = document.createElement(tag);
    if (text !== undefined && text !== null) el.textContent = String(text);
    if (className) el.className = className;
    return el;
  };
  const setText = (id, text) => { const el = node(id); if (el) el.textContent = String(text); };
  function clear(el) { if (!el) return; while (el.firstChild) el.removeChild(el.firstChild); }
  async function readResponse(res) {
    let body = null;
    try { body = JSON.parse(await res.text()); } catch { body = null; }
    return { ok: res.status >= 200 && res.status < 300, status: res.status, body };
  }
  function refusal(body, status) {
    if (!body || typeof body !== 'object') return 'UNREADABLE (HTTP ' + status + ')';
    const verdict = body.verdict_line ? ' — ' + body.verdict_line : '';
    const detail = body.detail ? ' — ' + body.detail : '';
    return String(body.error || ('HTTP ' + status)) + verdict + detail;
  }
  function renderResults(models) {
    const list = node('ms-results');
    if (!list) return;
    clear(list);
    if (!Array.isArray(models) || !models.length) {
      list.appendChild(make('li', 'no models matched', 'empty'));
      return;
    }
    for (const m of models) {
      const li = make('li', null);
      const owner = m.owner || String(m.id || '').split('/')[0];
      const repo = m.repo || String(m.id || '').split('/').slice(1).join('/');
      const button = make('button', (m.recommended ? '★ ' : '') + String(m.id || '?'), 'mode');
      button.type = 'button';
      button.title = String(m.verdict_line || '');
      button.addEventListener('click', () => { void show(owner, repo); });
      li.appendChild(button);
      li.appendChild(make('span', ' ' + String(m.verdict || ''), 'tag ' + verdictClass(m.verdict)));
      li.appendChild(make('span', ' ' + String(m.downloads ?? 0) + ' downloads', 'note'));
      if (m.verdict_line) li.appendChild(make('div', String(m.verdict_line), 'note'));
      if (m.recommended && m.recommendation_reason) li.appendChild(make('div', 'RECOMMENDED — ' + m.recommendation_reason, 'note'));
      list.appendChild(li);
    }
  }
  function syncInstallButton() {
    const btn = node('ms-install');
    if (btn) btn.disabled = state.busy || !state.selectedQuant;
  }
  function renderQuants(payload) {
    const detail = node('ms-detail');
    if (detail) detail.hidden = false;
    const m = payload.model || {};
    setText('ms-model-id', m.id || '—');
    setText('ms-model-license', m.license || 'not stated');
    const listing = payload.listing || {};
    setText('ms-listing', listing.truncated
      ? 'TRUNCATED at 3,000 entries — quants refused'
      : (String(listing.count ?? 0) + ' entries · complete'));
    const list = node('ms-quants');
    if (!list) return;
    clear(list);
    state.quants = Array.isArray(payload.quants) ? payload.quants : [];
    state.selectedQuant = null;
    if (!state.quants.length) {
      list.appendChild(make('li', listing.truncated ? 'listing incomplete: no quant can be built from a truncated tree' : 'no GGUF quants listed', 'empty'));
    }
    for (const q of state.quants) {
      const li = make('li', null);
      const radio = make('input', null);
      radio.type = 'radio';
      radio.name = 'ms-quant';
      radio.value = q.key;
      radio.disabled = q.installable !== true;
      radio.addEventListener('change', () => {
        if (radio.checked) { state.selectedQuant = q.key; syncInstallButton(); }
      });
      if (!state.selectedQuant && q.installable === true) { radio.checked = true; state.selectedQuant = q.key; }
      li.appendChild(radio);
      li.appendChild(make('span', ' ' + String(q.key) + ' · ' + formatBytesUi(q.total_bytes) + ' ', 'tag'));
      li.appendChild(make('span', String(q.verdict_line || q.verdict || ''), 'note ' + verdictClass(q.verdict)));
      const installed = (payload.installed || []).some((it) => it.quant === q.key);
      if (installed) li.appendChild(make('div', 'already installed on disk (UNCERTIFIED — cannot serve)', 'note'));
      list.appendChild(li);
    }
    syncInstallButton();
  }
  async function search(query) {
    setText('ms-status', 'searching ModelScope…');
    try {
      const res = await fetch('/api/modelscope/search?q=' + encodeURIComponent(String(query || '').trim()));
      const answer = await readResponse(res);
      const body = answer.body;
      if (!answer.ok || !body || body.ok !== true) {
        setText('ms-status', 'search refused: ' + refusal(body, answer.status));
        return;
      }
      setText('ms-status', 'search read: ' + String(body.total_count ?? (body.models || []).length) + ' total · showing ' + String((body.models || []).length) + ' · tags are hints only; header is authoritative');
      renderResults(body.models || []);
    } catch (error) {
      setText('ms-status', 'search failed: ' + String(error && error.message ? error.message : error));
    }
  }
  async function show(owner, repo) {
    if (!owner || !repo) return;
    state.owner = owner;
    state.repo = repo;
    setText('ms-status', 'reading ' + owner + '/' + repo + '…');
    try {
      const res = await fetch('/api/modelscope/model?owner=' + encodeURIComponent(owner) + '&repo=' + encodeURIComponent(repo));
      const answer = await readResponse(res);
      const body = answer.body;
      if (!answer.ok || !body || body.ok !== true) {
        setText('ms-status', 'model refused: ' + refusal(body, answer.status));
        return;
      }
      state.model = body.model || {};
      renderQuants(body);
      setText('ms-status', 'model read: ' + String((body.quants || []).length) + ' quant(s) · install writes to E: or L: only and registers UNCERTIFIED');
    } catch (error) {
      setText('ms-status', 'model read failed: ' + String(error && error.message ? error.message : error));
    }
  }
  async function install() {
    if (state.busy || !state.owner || !state.repo || !state.selectedQuant) return;
    const driveNode = node('ms-drive');
    const drive = (driveNode && driveNode.value) || 'E';
    state.busy = true;
    syncInstallButton();
    setText('ms-install-note', 'installing ' + state.selectedQuant + ' to ' + drive + ': …');
    setText('ms-status', 'download in progress — nothing is served from an installed model');
    try {
      const headers = { 'content-type': 'application/json' };
      if (state.csrf) headers['x-cipher-csrf'] = state.csrf;
      const res = await fetch('/api/modelscope/install', {
        method: 'POST',
        headers,
        body: JSON.stringify({ owner: state.owner, repo: state.repo, quant: state.selectedQuant, drive }),
      });
      const answer = await readResponse(res);
      const body = answer.body;
      if (!answer.ok || !body || body.ok !== true) {
        setText('ms-install-note', 'install refused: ' + refusal(body, answer.status));
      } else {
        const inst = body.installed || {};
        setText('ms-install-note', 'installed ' + String(inst.id || '') + ' to ' + String(inst.directory || '—')
          + ' · registered UNCERTIFIED · servable: ' + String(inst.servable === true ? 'yes' : 'no — certification required'));
      }
    } catch (error) {
      setText('ms-install-note', 'install failed: ' + String(error && error.message ? error.message : error));
    } finally {
      state.busy = false;
      syncInstallButton();
    }
  }
  async function boot() {
    if (!state.bound) {
      const form = node('ms-search-form');
      if (form) form.addEventListener('submit', (event) => {
        if (event && event.preventDefault) event.preventDefault();
        const queryNode = node('ms-query');
        void search(queryNode ? queryNode.value : '');
      });
      const btn = node('ms-install');
      if (btn) btn.addEventListener('click', () => { void install(); });
      state.bound = true;
    }
    try {
      const res = await fetch('/api/session');
      const answer = await readResponse(res);
      state.csrf = answer.body && answer.body.csrf ? String(answer.body.csrf) : null;
    } catch { state.csrf = null; }
    syncInstallButton();
  }
  return { boot, search, show, install, state };
}

if (typeof document !== 'undefined') {
  const controller = createModelScopePanel({ document, fetch: fetch.bind(globalThis) });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => { void controller.boot(); });
  else void controller.boot();
}
