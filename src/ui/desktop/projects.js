// PROJECTS - the Settings -> PROJECTS terminal tree (plans/DESIGN_REFERENCE
// §11). Read-only: GET /api/projects lists the commissioned projects,
// GET /api/projects/tree lists ONE level of a project's directories (operator
// only, path-contained on the daemon). The right pane is the selected
// project's file card built from the same /api/projects record.
//
// CSP: DOM nodes only (createElement / textContent), no innerHTML, no inline
// script. The pure helpers are exported so tests drive the same functions the
// browser runs.
import { branchPrefix, treeKey, shortSha, topLanguage, day, gitCell, projectCardRows } from './projects-helpers.js';

export { branchPrefix, treeKey, shortSha, topLanguage, day, gitCell, projectCardRows };

const $ = (id) => (typeof document === 'undefined' ? null : document.getElementById(id));

function node(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined && text !== null) n.textContent = String(text);
  return n;
}

async function getJson(url) {
  try {
    const res = await fetch(url);
    const body = await res.json().catch(() => null);
    return { ok: res.ok, status: res.status, body };
  } catch (err) {
    return { ok: false, status: 0, body: null, error: String(err && err.message ? err.message : err) };
  }
}

function initProjects() {
  const root = $('settings-projects');
  const tree = $('ptree');
  if (!root || !tree) return;
  const state = {
    projects: [],
    total: 0,
    commissioned: null,
    summary: null,
    generatedAt: null,
    roots: [],
    filter: '',
    selected: null,
    expanded: new Map(),
    note: '',
  };

  const summaryLine = () => {
    if (state.commissioned !== true) return 'no commissioning snapshot has been read';
    const s = state.summary || {};
    const parts = [];
    parts.push((s.projects !== undefined ? s.projects : state.total) + ' projects');
    if (s.repositories !== undefined) parts.push(s.repositories + ' repositories');
    if (s.dirty !== undefined) parts.push(s.dirty + ' dirty');
    if (s.ahead !== undefined && Number(s.ahead) > 0) parts.push(s.ahead + ' ahead');
    if (state.generatedAt) parts.push('snapshot ' + String(state.generatedAt));
    if (Array.isArray(state.roots) && state.roots.length) parts.push('roots ' + state.roots.join(' · '));
    if (state.filter) parts.push(state.filter + ' of ' + state.total + ' match "' + state.queryShown + '"');
    return parts.join('  ·  ');
  };

  function paintSummary() {
    const el = $('ptree-summary');
    if (el) el.textContent = summaryLine();
    const clear = $('ptree-clear');
    if (clear) clear.hidden = !state.filter;
    const note = $('ptree-note');
    if (note) note.textContent = state.note;
    const commission = $('ptree-commission');
    if (commission) commission.hidden = state.commissioned === true;
  }

  function row(classes, prefix, label, opts = {}) {
    const r = node('div', 'pt-row ' + classes);
    const main = node('span', 'pt-main');
    if (prefix) main.appendChild(node('span', 'pt-branch', prefix));
    if (opts.caret) {
      const c = node('button', 'pt-caret', opts.open ? '▾' : '▸');
      c.type = 'button';
      c.setAttribute('aria-label', (opts.open ? 'Collapse ' : 'Expand ') + label);
      c.setAttribute('aria-expanded', String(Boolean(opts.open)));
      c.addEventListener('click', (ev) => { ev.stopPropagation(); opts.onToggle(); });
      main.appendChild(c);
    } else if (opts.caretSpace) {
      main.appendChild(node('span', 'pt-caret pt-caret-none', ' '));
    }
    if (opts.onSelect) {
      const b = node('button', 'pt-name' + (opts.active ? ' on' : '') + (opts.dir ? ' dir' : ''), label);
      b.type = 'button';
      b.addEventListener('click', () => opts.onSelect());
      main.appendChild(b);
    } else {
      main.appendChild(node('span', 'pt-name' + (opts.dir ? ' dir' : ''), label));
    }
    r.appendChild(main);
    if (Array.isArray(opts.cols)) {
      for (const [text, cls] of opts.cols) r.appendChild(node('span', 'pt-col ' + (cls || ''), text));
    }
    return r;
  }

  function renderEntries(host, project, rel, entries, ancestors) {
    entries.forEach((entry, i) => {
      const isLast = i === entries.length - 1;
      const prefix = branchPrefix(ancestors, isLast);
      const childRel = rel ? rel + '/' + entry.name : entry.name;
      const key = treeKey(project, childRel);
      const isDir = entry.kind === 'dir';
      const exp = state.expanded.get(key);
      const label = isDir ? entry.name + '/' : entry.name;
      if (isDir) {
        const r = row('pt-sub pt-dir', prefix, label, {
          caret: true, dir: true, open: Boolean(exp && exp.open),
          onSelect: () => loadDir(project, childRel, key, isLast),
          onToggle: () => toggleDir(project, childRel, key, isLast),
        });
        host.appendChild(r);
        if (exp && exp.open) renderExpanded(host, project, childRel, exp, [...ancestors, !isLast]);
      } else {
        host.appendChild(row('pt-sub pt-file', prefix, label, { dir: false }));
      }
    });
  }

  function renderExpanded(host, project, rel, exp, ancestors) {
    const base = ancestors.map((more) => (more ? '│   ' : '    ')).join('');
    if (exp.loading) {
      host.appendChild(node('div', 'pt-sub pt-dim', base + '└── … reading'));
      return;
    }
    if (exp.error) {
      host.appendChild(node('div', 'pt-sub pt-bad', base + '└── ' + exp.error));
      return;
    }
    const entries = Array.isArray(exp.entries) ? exp.entries : [];
    if (!entries.length) {
      host.appendChild(node('div', 'pt-sub pt-dim', base + '└── (empty)'));
      return;
    }
    renderEntries(host, project, rel, entries, ancestors);
    if (exp.truncated) {
      const more = (exp.total || entries.length) - entries.length;
      host.appendChild(node('div', 'pt-sub pt-dim', base + '└── … ' + more + ' more'));
    }
  }

  function renderTree() {
    tree.textContent = '';
    if (state.commissioned !== true) {
      tree.appendChild(node('div', 'ptree-empty', 'the project registry is not commissioned yet'));
      return;
    }
    const projects = state.projects;
    if (!projects.length) {
      tree.appendChild(node('div', 'ptree-empty', state.filter ? 'no project matches the filter' : 'no project in the registry'));
      return;
    }
    projects.forEach((p, i) => {
      const isLast = i === projects.length - 1;
      const key = treeKey(p.name, '');
      const exp = state.expanded.get(key);
      const git = gitCell(p);
      const cols = [
        [git.dirty ? git.branch + ' ✚' : git.branch, git.dirty ? 'pt-git pt-dirty' : 'pt-git'],
        [topLanguage(p) || p.type || '—', 'pt-lang'],
        [day(p.last_commit_at || p.last_modified), 'pt-date'],
      ];
      const r = row('pt-project', branchPrefix([], isLast), p.name, {
        caret: true, caretSpace: false, open: Boolean(exp && exp.open), active: state.selected === p.name,
        cols,
        onSelect: () => select(p.name),
        onToggle: () => toggleDir(p.name, '', key, isLast),
      });
      tree.appendChild(r);
      if (exp && exp.open) renderExpanded(tree, p.name, '', exp, [!isLast]);
    });
  }

  function select(name) {
    state.selected = name;
    renderTree();
    renderCard();
  }

  function renderCard() {
    const body = $('pcard-body');
    const route = $('pcard-route');
    if (!body || !route) return;
    body.textContent = '';
    const p = state.projects.find((x) => x.name === state.selected);
    if (!p) {
      route.textContent = 'select a project';
      body.appendChild(node('p', 'note', 'Pick a project in the tree.'));
      return;
    }
    route.textContent = p.name;
    body.appendChild(node('p', 'pcard-path', String(p.path || '—')));
    const dl = node('dl', 'kv pcard-kv');
    for (const [label, value] of projectCardRows(p)) {
      dl.appendChild(node('dt', null, label));
      dl.appendChild(node('dd', null, value || '—'));
    }
    body.appendChild(dl);
    const link = node('p', 'note pcard-foot', 'Read-only file card · /api/projects/detail?q=' + encodeURIComponent(p.name));
    body.appendChild(link);
  }

  async function toggleDir(project, rel, key, isLast) {
    const exp = state.expanded.get(key);
    if (exp && exp.open) {
      exp.open = false;
      renderTree();
      return;
    }
    if (exp && exp.entries) {
      exp.open = true;
      renderTree();
      return;
    }
    await loadDir(project, rel, key, isLast, true);
  }

  async function loadDir(project, rel, key, isLast, openOnly) {
    const current = state.expanded.get(key) || { open: false, loading: false, entries: null, total: 0, truncated: false, error: null };
    current.open = true;
    current.loading = !current.entries;
    current.error = null;
    state.expanded.set(key, current);
    if (!openOnly && current.entries) { renderTree(); return; }
    renderTree();
    const url = '/api/projects/tree?q=' + encodeURIComponent(project) + (rel ? '&path=' + encodeURIComponent(rel) : '');
    const r = await getJson(url);
    current.loading = false;
    if (r.ok && r.body && r.body.ok === true) {
      current.entries = Array.isArray(r.body.entries) ? r.body.entries : [];
      current.total = Number.isFinite(r.body.total) ? r.body.total : current.entries.length;
      current.truncated = r.body.truncated === true;
    } else {
      current.error = (r.body && r.body.error) ? String(r.body.error) : ('HTTP ' + r.status);
    }
    state.expanded.set(key, current);
    renderTree();
  }

  async function loadProjects(query) {
    const q = String(query || '').trim();
    const url = '/api/projects' + (q ? '?q=' + encodeURIComponent(q) : '');
    const r = await getJson(url);
    if (!r.ok || !r.body) {
      state.note = 'projects could not be read: ' + (r.body && r.body.error ? String(r.body.error) : 'HTTP ' + r.status);
      paintSummary();
      return;
    }
    state.filter = q;
    state.queryShown = q;
    state.commissioned = r.body.commissioned === true;
    state.summary = r.body.summary || null;
    state.generatedAt = r.body.generated_at || null;
    state.roots = Array.isArray(r.body.roots) ? r.body.roots : [];
    state.total = state.summary && Number.isFinite(state.summary.projects) ? state.summary.projects : (Array.isArray(r.body.projects) ? r.body.projects.length : 0);
    state.projects = Array.isArray(r.body.projects) ? r.body.projects : [];
    if (!state.selected || !state.projects.some((p) => p.name === state.selected)) {
      state.selected = state.projects.length ? state.projects[0].name : null;
    }
    state.note = state.commissioned === true ? '' : 'Commissioning has not run. The project tree needs one read-only scan; it does not modify any project.';
    paintSummary();
    renderTree();
    renderCard();
  }

  async function startCommissioning() {
    const note = $('ptree-note');
    try {
      const s = await getJson('/api/session');
      const csrf = s.ok && s.body && s.body.csrf ? String(s.body.csrf) : '';
      const res = await fetch('/api/commission/start', {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...(csrf ? { 'x-cipher-csrf': csrf } : {}) },
        body: JSON.stringify({ consent: true, roots: [] }),
      });
      const body = await res.json().catch(() => null);
      state.note = res.ok ? 'Commissioning started (' + String(body && body.status ? body.status : 'accepted') + '). Reload this page when the scan completes.' : 'Commissioning was refused: ' + String(body && body.error ? body.error : 'HTTP ' + res.status);
    } catch (err) {
      state.note = 'Commissioning could not start: ' + String(err && err.message ? err.message : err);
    }
    if (note) note.textContent = state.note;
  }

  $('ptree-search-form')?.addEventListener('submit', (ev) => { ev.preventDefault(); loadProjects($('ptree-search')?.value || ''); });
  $('ptree-clear')?.addEventListener('click', () => { const input = $('ptree-search'); if (input) input.value = ''; loadProjects(''); });
  $('ptree-commission')?.addEventListener('click', () => { startCommissioning(); });
  loadProjects('');
}

if (typeof document !== 'undefined' && document.getElementById) initProjects();
