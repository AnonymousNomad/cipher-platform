// GET A MODEL FROM HUGGING FACE - the HF browser and installer panel.
//
// Self-contained like modelscope-panel.js: it binds its own markup, so app.js
// needs no edit. It never downloads without an explicit Install click, it sends
// no token to Hugging Face (the daemon makes the anonymous read), and it
// reports every installed model as UNCERTIFIED (cannot serve).
//
// Routes (wired by the daemon):
//   GET  /api/hf/search?q=<query>
//   GET  /api/hf/model?owner=<o>&repo=<r>
//   POST /api/hf/install   { owner, repo, file, drive }

import { verdictClass, formatBytesUi } from './modelscope-panel.js';

export function createHfPanel({ document, fetch }) {
  const state = { csrf: null, busy: false, bound: false, owner: null, repo: null, model: null, selectedFile: null, files: [] };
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
  function splitId(id) {
    const text = String(id || '');
    const at = text.indexOf('/');
    if (at <= 0 || at === text.length - 1) return { owner: null, repo: null };
    return { owner: text.slice(0, at), repo: text.slice(at + 1) };
  }
  function renderResults(results) {
    const list = node('hf-results');
    if (!list) return;
    clear(list);
    if (!Array.isArray(results) || !results.length) {
      list.appendChild(make('li', 'no models matched', 'empty'));
      return;
    }
    for (const m of results) {
      const li = make('li', null);
      const ref = splitId(m && m.id);
      const button = make('button', String((m && m.id) || '?'), 'mode');
      button.type = 'button';
      button.title = 'read repository files';
      button.addEventListener('click', () => { void show(ref.owner, ref.repo); });
      li.appendChild(button);
      if (m && m.gated) li.appendChild(make('span', ' GATED', 'tag bad'));
      if (m && m.licence) li.appendChild(make('span', ' licence ' + m.licence, 'tag'));
      else li.appendChild(make('span', ' licence not stated', 'note'));
      if (m && m.downloads !== null && m.downloads !== undefined) li.appendChild(make('span', ' ' + String(m.downloads) + ' downloads', 'note'));
      if (m && m.likes !== null && m.likes !== undefined) li.appendChild(make('span', ' · ' + String(m.likes) + ' likes', 'note'));
      if (m && m.pipeline) li.appendChild(make('span', ' · ' + String(m.pipeline), 'note'));
      if (m && Array.isArray(m.tags) && m.tags.length) li.appendChild(make('div', m.tags.join(' · '), 'note'));
      list.appendChild(li);
    }
  }
  function syncInstallButton() {
    const btn = node('hf-install');
    if (btn) btn.disabled = state.busy || !state.selectedFile;
  }
  function renderFiles(payload) {
    const detail = node('hf-detail');
    if (detail) detail.hidden = false;
    const model = payload.model && typeof payload.model === 'object' ? payload.model : payload;
    const id = model.id || (state.owner && state.repo ? state.owner + '/' + state.repo : '—');
    const licence = model.licence !== undefined ? model.licence : model.license;
    setText('hf-model-id', id || '—');
    setText('hf-license', licence || 'not stated');
    const listing = payload.listing && typeof payload.listing === 'object' ? payload.listing : null;
    if (listing) {
      setText('hf-listing', listing.truncated
        ? 'TRUNCATED listing — files may be missing'
        : (String(listing.count ?? 0) + ' entries · complete'));
    } else {
      const all = Array.isArray(payload.files) ? payload.files : [];
      setText('hf-listing', String(all.length) + ' entries');
    }
    const list = node('hf-files');
    if (!list) return;
    clear(list);
    state.files = Array.isArray(payload.files) ? payload.files : [];
    state.selectedFile = null;
    if (!state.files.length) {
      list.appendChild(make('li', 'no files listed', 'empty'));
      syncInstallButton();
      return;
    }
    const installable = (f) => Boolean(f && f.path && f.lfs === true && typeof f.sha256 === 'string' && /^[a-f0-9]{64}$/i.test(f.sha256));
    for (const f of state.files) {
      const li = make('li', null);
      const radio = make('input', null);
      radio.type = 'radio';
      radio.name = 'hf-file';
      radio.value = String(f.path || '');
      radio.disabled = !installable(f);
      radio.addEventListener('change', () => {
        if (radio.checked) { state.selectedFile = f.path; syncInstallButton(); }
      });
      if (!state.selectedFile && installable(f)) { radio.checked = true; state.selectedFile = f.path; }
      li.appendChild(radio);
      const size = f.bytes === null || f.bytes === undefined ? 'size not stated' : formatBytesUi(f.bytes);
      li.appendChild(make('span', ' ' + String(f.path || '?') + ' · ' + size + ' ', 'tag'));
      if (installable(f)) {
        li.appendChild(make('span', 'sha256 ' + String(f.sha256).slice(0, 12) + '… · LFS', 'note'));
      } else {
        li.appendChild(make('span', 'NO PUBLISHER HASH — install will refuse', 'tag bad'));
      }
      list.appendChild(li);
    }
    syncInstallButton();
  }
  async function search(query) {
    setText('hf-status', 'searching Hugging Face…');
    try {
      const res = await fetch('/api/hf/search?q=' + encodeURIComponent(String(query || '').trim()));
      const answer = await readResponse(res);
      const body = answer.body;
      if (!answer.ok || !body || body.ok !== true) {
        setText('hf-status', 'search refused: ' + refusal(body, answer.status));
        return;
      }
      const results = Array.isArray(body.results) ? body.results : [];
      setText('hf-status', 'search read: ' + String(results.length) + ' result(s) · anonymous public API · tags are hints only; per-file hashes come from the repository tree');
      renderResults(results);
    } catch (error) {
      setText('hf-status', 'search failed: ' + String(error && error.message ? error.message : error));
    }
  }
  async function show(owner, repo) {
    if (!owner || !repo) return;
    state.owner = owner;
    state.repo = repo;
    setText('hf-status', 'reading ' + owner + '/' + repo + '…');
    try {
      const res = await fetch('/api/hf/model?owner=' + encodeURIComponent(owner) + '&repo=' + encodeURIComponent(repo));
      const answer = await readResponse(res);
      const body = answer.body;
      if (!answer.ok || !body || body.ok !== true) {
        setText('hf-status', 'model refused: ' + refusal(body, answer.status));
        return;
      }
      state.model = body;
      renderFiles(body);
      const files = Array.isArray(body.files) ? body.files : [];
      const installableCount = files.filter((f) => f && f.lfs === true && typeof f.sha256 === 'string' && /^[a-f0-9]{64}$/i.test(f.sha256)).length;
      setText('hf-status', 'model read: ' + String(files.length) + ' file(s) · ' + String(installableCount)
        + ' with a publisher hash · install writes to E: or L: only and registers UNCERTIFIED');
    } catch (error) {
      setText('hf-status', 'model read failed: ' + String(error && error.message ? error.message : error));
    }
  }
  async function install() {
    if (state.busy || !state.owner || !state.repo || !state.selectedFile) return;
    const driveNode = node('hf-drive');
    const drive = (driveNode && driveNode.value) || 'E';
    state.busy = true;
    syncInstallButton();
    setText('hf-install-note', 'installing ' + state.selectedFile + ' to ' + drive + ': …');
    setText('hf-status', 'download in progress — nothing is served from an installed model');
    try {
      const headers = { 'content-type': 'application/json' };
      if (state.csrf) headers['x-cipher-csrf'] = state.csrf;
      const res = await fetch('/api/hf/install', {
        method: 'POST',
        headers,
        body: JSON.stringify({ owner: state.owner, repo: state.repo, file: state.selectedFile, drive }),
      });
      const answer = await readResponse(res);
      const body = answer.body;
      if (!answer.ok || !body || body.ok !== true) {
        setText('hf-install-note', 'install refused: ' + refusal(body, answer.status));
        return;
      }
      const inst = body.installed && typeof body.installed === 'object' ? body.installed : {};
      const where = body.path || inst.directory || '—';
      const sha = body.sha256 ? ' · sha256 ' + String(body.sha256).slice(0, 12) + '…' : '';
      const certification = body.certification || inst.certification || 'UNCERTIFIED';
      const servable = body.servable === true || inst.servable === true;
      setText('hf-install-note', 'installed ' + String(inst.id || body.id || state.selectedFile) + ' to ' + String(where) + sha
        + ' · registered ' + String(certification) + ' · servable: ' + (servable ? 'yes' : 'no — certification required'));
    } catch (error) {
      setText('hf-install-note', 'install failed: ' + String(error && error.message ? error.message : error));
    } finally {
      state.busy = false;
      syncInstallButton();
    }
  }
  async function boot() {
    if (!state.bound) {
      setText('hf-note', 'Hugging Face catalogue — anonymous public API, no token is sent. Installs go to E: or L: only, are SHA-256 verified against the publisher LFS oid, and register UNCERTIFIED (cannot serve).');
      const form = node('hf-search-form');
      if (form) form.addEventListener('submit', (event) => {
        if (event && event.preventDefault) event.preventDefault();
        const queryNode = node('hf-query');
        void search(queryNode ? queryNode.value : '');
      });
      const searchBtn = node('hf-search-btn');
      if (searchBtn && (!form || searchBtn.type !== 'submit')) {
        searchBtn.addEventListener('click', () => {
          const queryNode = node('hf-query');
          void search(queryNode ? queryNode.value : '');
        });
      }
      const btn = node('hf-install');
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
  const controller = createHfPanel({ document, fetch: fetch.bind(globalThis) });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => { void controller.boot(); });
  else void controller.boot();
}
