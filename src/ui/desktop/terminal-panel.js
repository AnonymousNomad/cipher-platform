// THE TERMINAL PANEL - the AGENT feed: the model's terminal runs, followed.
//
// Read-only: the panel writes each recorded terminal_execute run into an
// xterm.js view (vendored 6.0.0, MIT; imported dynamically so this module
// stays importable in node tests). It never accepts input - the composer
// stays the one place the operator types. Pure parts first: the theme, the
// ANSI block, the feed controller.

export const TERMINAL_PANEL_SCHEMA = 'cipher-terminal-panel/1';

export const TERMINAL_THEME = Object.freeze({
  plate: '#13171b', blue: '#39c5e6', pink: '#ff4fb8', green: '#3fb950', blueSoft: '#b9d7e8',
  ink: '#c8d0d8', dim: '#4d5762', bad: '#e5484d', line: '#252c34',
});

export function xtermTheme(theme = TERMINAL_THEME) {
  return {
    background: theme.plate, foreground: theme.ink, cursor: theme.pink, cursorAccent: theme.plate,
    selectionBackground: theme.line,
    black: theme.plate, red: theme.bad, green: theme.green, yellow: theme.pink, blue: theme.blue, magenta: theme.pink, cyan: theme.blueSoft, white: theme.ink,
    brightBlack: theme.dim, brightRed: theme.bad, brightGreen: theme.green, brightYellow: theme.pink, brightBlue: theme.blue, brightMagenta: theme.pink, brightCyan: theme.blueSoft, brightWhite: theme.ink,
  };
}

function hexToRgb(hex) { const n = parseInt(String(hex).slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
export function sgr(hex, text) { const [r, g, b] = hexToRgb(hex); return '\x1b[38;2;' + r + ';' + g + ';' + b + 'm' + text + '\x1b[39m'; }

const exitText = (run) => (run.timed_out ? 'TIMED OUT' : (typeof run.code === 'number' ? 'exit ' + run.code : 'exit not recorded'));
const msText = (run) => (typeof run.ms === 'number' ? run.ms + ' ms' : 'duration not recorded');

// One run as one box-lead block of ANSI text (xterm parses the colours).
export function runBlock(run, theme = TERMINAL_THEME) {
  const r = run && typeof run === 'object' ? run : {};
  const cwd = r.cwd ? String(r.cwd) : 'cwd not recorded';
  const code = typeof r.code === 'number' ? r.code : null;
  const codeColour = r.timed_out ? theme.pink : (code === 0 ? theme.green : (code === null ? theme.ink : theme.bad));
  const lines = [];
  lines.push(sgr(theme.blue, '┌─[') + sgr(theme.green, 'terminal') + sgr(theme.blue, ']─[') + sgr(theme.blue, cwd) + sgr(theme.dim, ']── ') + sgr(codeColour, exitText(r)) + sgr(theme.dim, ' · ' + msText(r) + ' · ' + String(r.layer || 'host')));
  const argv = Array.isArray(r.argv) && r.argv.length ? r.argv.join(' ') : 'argv not recorded';
  lines.push(sgr(theme.dim, '│ ') + sgr(theme.ink, argv));
  const out = typeof r.out_tail === 'string' ? r.out_tail : '';
  if (out) for (const line of out.split(/\r?\n/)) lines.push(sgr(theme.dim, '│ ') + line);
  if (r.error) lines.push(sgr(theme.dim, '│ ') + sgr(theme.bad, 'error ' + String(r.error)));
  if (r.truncated === true) lines.push(sgr(theme.dim, '│ [tail shown: ' + String(r.out_bytes) + ' bytes total' + (r.log ? ' · full log ' + String(r.log) : '') + ']'));
  lines.push(sgr(theme.blue, '└─'));
  return lines.join('\r\n') + '\r\n\r\n';
}

export function createTerminalFeed({ fetchImpl = fetch, TerminalCtor, root, intervalMs = 1200, setTimer = setInterval, clearTimer = clearInterval }) {
  let term = null;
  let timer = null;
  let after = 0;
  let busy = false;
  const state = { runs: 0, open: false, error: null };
  function ensure() {
    if (term || !root || !TerminalCtor) return term;
    term = new TerminalCtor({
      convertEol: true, disableStdin: true, cursorBlink: false, cursorStyle: 'bar', scrollback: 4000,
      theme: xtermTheme(), fontFamily: 'ui-monospace, "Cascadia Mono", Consolas, monospace', fontSize: 11,
      // OSC 8 hyperlinks in model output must never open a browser from this
      // panel: xterm's default handler opens a new browsing context; this one is inert.
      linkHandler: { activate() { /* links are not opened from the terminal panel */ } },
    });
    term.open(root);
    const cols = Math.max(32, Math.floor(((root.clientWidth || 300) - 12) / 7));
    try { term.resize(cols, 34); } catch { /* a terminal that cannot resize still shows wrapped text */ }
    return term;
  }
  async function refresh({ reset = false } = {}) {
    if (busy || !term) return;
    busy = true;
    try {
      if (reset) { after = 0; term.clear(); term.reset(); state.runs = 0; }
      const res = await fetchImpl('/api/terminal/runs?after=' + encodeURIComponent(String(after)) + '&limit=50');
      let body = null; try { body = await res.json(); } catch { body = null; }
      if (!body || !Array.isArray(body.runs)) { state.error = body && body.error ? String(body.error) : 'HTTP ' + res.status; return; }
      state.error = null;
      for (const run of body.runs) { term.write(runBlock(run)); after = run.seq; state.runs += 1; }
    } catch (error) { state.error = String(error && error.message ? error.message : error); }
    finally { busy = false; }
  }
  function open() { ensure(); state.open = true; void refresh({ reset: true }); if (!timer) timer = setTimer(() => { void refresh(); }, intervalMs); }
  function close() { state.open = false; if (timer) { clearTimer(timer); timer = null; } }
  return { open, close, refresh, state, terminal: () => term };
}

// THE YOURS VIEW (slice 3): the operator's own PTY sessions. Keystrokes go to
// /api/terminals/:id/input; output is polled from /api/terminals/:id/output and
// written into an input-enabled xterm. The owner wall lives on the server - the
// model's capabilities never see these sessions - and this view never shows or
// drives the model's sessions: the AGENT feed above stays read-only.
export const YOURS_DEFAULTS = Object.freeze({ shell: 'pwsh', cols: 100, rows: 30, intervalMs: 300 });

export function createYoursView({
  fetchImpl = fetch,
  TerminalCtor,
  root,
  intervalMs = YOURS_DEFAULTS.intervalMs,
  setTimer = setInterval,
  clearTimer = clearInterval,
  onList = null,
  onNote = null,
} = {}) {
  let term = null;
  let poll = null;
  let currentId = null;
  let cursor = 0;
  let gen = 0;
  let busy = false;
  let pending = '';
  let flushing = false;
  let visible = false;
  const state = { sessions: [], current: null, cursor: 0, alive: null, exit_code: null, error: null, visible: false };

  const note = (text) => { if (onNote) onNote(text || ''); };
  const emitList = () => { if (onList) onList(state.sessions, currentId); };

  let csrf = null;
  let csrfTried = false;
  async function ensureCsrf() {
    if (csrf || csrfTried) return csrf;
    csrfTried = true;
    try {
      const res = await fetchImpl('/api/session');
      const body = res && typeof res.json === 'function' ? await res.json() : null;
      if (body && body.csrf) csrf = String(body.csrf);
    } catch { /* no cookie session (or a CSRF-free context): POSTs simply carry no header */ }
    return csrf;
  }

  async function req(url, opts) {
    const res = await (opts ? fetchImpl(url, opts) : fetchImpl(url));
    let body = null;
    try { body = await res.json(); } catch { body = null; }
    return body && typeof body === 'object' ? body : { ok: false, error: 'HTTP ' + (res && res.status) };
  }
  async function post(url, payload) {
    const token = await ensureCsrf();
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers['x-cipher-csrf'] = token;
    return req(url, { method: 'POST', headers, body: JSON.stringify(payload || {}) });
  }

  function ensure() {
    if (term || !root || !TerminalCtor) return term;
    term = new TerminalCtor({
      convertEol: false, disableStdin: false, cursorBlink: true, cursorStyle: 'bar', scrollback: 4000,
      theme: xtermTheme(), fontFamily: 'ui-monospace, "Cascadia Mono", Consolas, monospace', fontSize: 11,
      // The one outbound path of xterm (OSC 8 hyperlinks) stays inert here too.
      linkHandler: { activate() { /* links are not opened from the terminal panel */ } },
    });
    term.open(root);
    const cols = Math.max(20, Math.floor(((root.clientWidth || 300) - 12) / 7));
    const rows = Math.max(6, Math.floor(((root.clientHeight || 300) - 12) / 17));
    try { term.resize(cols, rows); } catch { /* a terminal that cannot resize still shows text */ }
    if (typeof term.onData === 'function') term.onData((data) => { queueInput(data); });
    return term;
  }

  function queueInput(data) {
    if (!currentId || typeof data !== 'string' || data.length === 0) return;
    pending += data;
    if (flushing) return;
    flushing = true;
    void flushInput();
  }
  async function flushInput() {
    try {
      while (pending) {
        const id = currentId;
        if (!id) { pending = ''; break; }
        const chunk = pending;
        pending = '';
        const body = await post('/api/terminals/' + encodeURIComponent(id) + '/input', { data: chunk });
        if (!body.ok) { state.error = String(body.error || 'INPUT_FAILED'); pending = ''; break; }
      }
    } catch (error) {
      state.error = String(error && error.message ? error.message : error);
      pending = '';
    } finally {
      flushing = false;
    }
  }

  function stopPolling() { if (poll) { clearTimer(poll); poll = null; } }
  function startPolling() { if (poll || !visible || !currentId) return; poll = setTimer(() => { if (visible && currentId) void pump(); }, intervalMs); }

  function detach(text) {
    currentId = null;
    state.current = null;
    cursor = 0;
    state.cursor = 0;
    state.alive = null;
    state.exit_code = null;
    pending = '';
    stopPolling();
    if (term) { try { term.reset(); } catch { /* view reset is best effort */ } }
    emitList();
    note(text || '');
  }

  async function refreshList() {
    try {
      const body = await req('/api/terminals');
      if (!body || !Array.isArray(body.sessions)) { state.error = String((body && body.error) || 'LIST_FAILED'); return state.sessions; }
      state.sessions = body.sessions;
      state.error = null;
      emitList();
      if (currentId && !state.sessions.some((s) => s.id === currentId)) detach('session closed');
      return state.sessions;
    } catch (error) {
      state.error = String(error && error.message ? error.message : error);
      return state.sessions;
    }
  }

  async function pump() {
    if (!currentId || busy) return;
    const myGen = gen;
    const id = currentId;
    busy = true;
    try {
      for (let pass = 0; pass < 16; pass++) {
        const r = await req('/api/terminals/' + encodeURIComponent(id) + '/output?after=' + encodeURIComponent(String(cursor)));
        if (myGen !== gen) return;
        if (!r.ok) {
          if (r.error === 'SESSION_NOT_FOUND') detach('session closed');
          else state.error = String(r.error || 'READ_FAILED');
          return;
        }
        const chunks = Array.isArray(r.chunks) ? r.chunks : [];
        const text = chunks.map((c) => (c && typeof c.text === 'string' ? c.text : '')).join('');
        if (text && term) term.write(text);
        const advanced = typeof r.cursor === 'number' && r.cursor !== cursor;
        if (typeof r.cursor === 'number') { cursor = r.cursor; state.cursor = cursor; }
        state.alive = r.alive !== false;
        state.exit_code = typeof r.exit_code === 'number' ? r.exit_code : null;
        note(state.alive ? '' : 'session ended' + (state.exit_code !== null ? ' \u00b7 exit ' + state.exit_code : ''));
        if (!state.alive) { stopPolling(); return; }
        if (!chunks.length || !advanced) return;
      }
    } catch (error) {
      state.error = String(error && error.message ? error.message : error);
    } finally {
      busy = false;
    }
  }

  async function select(id) {
    ensure();
    const s = state.sessions.find((x) => x.id === id);
    gen += 1;
    currentId = id;
    state.current = id;
    cursor = 0;
    state.cursor = 0;
    state.alive = s ? s.alive !== false : null;
    state.exit_code = null;
    pending = '';
    if (term) { try { term.reset(); } catch { /* view reset is best effort */ } }
    emitList();
    note('');
    await pump();
    startPolling();
    return { ok: true, id };
  }

  async function newTerminal() {
    ensure();
    try {
      const cols = term ? term.cols : YOURS_DEFAULTS.cols;
      const rows = term ? term.rows : YOURS_DEFAULTS.rows;
      const body = await post('/api/terminals', { shell: YOURS_DEFAULTS.shell, cols, rows });
      if (!body.ok) {
        state.error = String(body.error || 'OPEN_FAILED');
        note('open refused: ' + state.error);
        return body;
      }
      state.error = null;
      await refreshList();
      await select(body.id);
      return body;
    } catch (error) {
      state.error = String(error && error.message ? error.message : error);
      note('open failed: ' + state.error);
      return { ok: false, error: state.error };
    }
  }

  async function closeCurrent() {
    if (!currentId) return { ok: false, error: 'NO_SESSION' };
    const id = currentId;
    try {
      const body = await post('/api/terminals/' + encodeURIComponent(id) + '/close', {});
      if (body.ok) {
        detach('session closed');
        await refreshList();
      } else {
        state.error = String(body.error || 'CLOSE_FAILED');
        note('close refused: ' + state.error);
      }
      return body;
    } catch (error) {
      state.error = String(error && error.message ? error.message : error);
      return { ok: false, error: state.error };
    }
  }

  async function ctrlC() {
    if (!currentId) return { ok: false, error: 'NO_SESSION' };
    try {
      return await post('/api/terminals/' + encodeURIComponent(currentId) + '/signal', { name: 'ctrl-c' });
    } catch (error) {
      state.error = String(error && error.message ? error.message : error);
      return { ok: false, error: state.error };
    }
  }

  async function resize(cols, rows) {
    const c = Math.max(20, Math.min(500, Math.floor(Number(cols) || 0)));
    const r = Math.max(5, Math.min(300, Math.floor(Number(rows) || 0)));
    if (!term) return { ok: false, error: 'NO_TERMINAL' };
    try { term.resize(c, r); } catch { /* ignore */ }
    if (!currentId) return { ok: true, cols: c, rows: r };
    try {
      return await post('/api/terminals/' + encodeURIComponent(currentId) + '/resize', { cols: c, rows: r });
    } catch (error) {
      state.error = String(error && error.message ? error.message : error);
      return { ok: false, error: state.error };
    }
  }

  function show() {
    visible = true;
    state.visible = true;
    ensure();
    void refreshList().then(async () => {
      if (!visible) return;
      if (currentId) { await pump(); startPolling(); return; }
      if (state.sessions.length) {
        const live = state.sessions.find((s) => s.alive) || state.sessions[0];
        await select(live.id);
      } else {
        note('');
      }
    });
  }
  function hide() {
    visible = false;
    state.visible = false;
    stopPolling();
  }

  return {
    state, show, hide, select, newTerminal, closeCurrent, ctrlC, resize, refreshList, pump,
    terminal: () => term,
    typeText: (text) => queueInput(text),
  };
}

// The face wires it: the right-rail STATUS | TERMINAL tabs, the TERMINAL card's
// AGENT | YOURS sub-tabs, and both xterm views.
if (typeof document !== 'undefined') {
  const $ = (id) => document.getElementById(id);
  const tabStatus = $('rail-tab-status');
  const tabTerm = $('rail-tab-terminal');
  const statusPane = $('rail-status');
  const termPane = $('rail-terminal');
  const view = $('term-view');
  if (tabStatus && tabTerm && statusPane && termPane && view) {
    let feed = null;
    let yours = null;
    let xtermMod = null;
    let rail = 'status';
    let sub = 'agent';
    let chain = Promise.resolve();

    const subAgent = $('term-sub-agent');
    const subYours = $('term-sub-yours');
    const paneAgent = $('term-pane-agent');
    const paneYours = $('term-pane-yours');
    const yoursView = $('yours-view');
    const yoursList = $('yours-list');
    const yoursNote = $('yours-note');
    const yoursNew = $('yours-new');
    const yoursClose = $('yours-close');
    const yoursCtrlC = $('yours-ctrlc');

    const loadXterm = async () => { if (!xtermMod) xtermMod = await import('/desktop/vendor/xterm/xterm.mjs'); return xtermMod; };
    const setYoursNote = (text) => { if (yoursNote) yoursNote.textContent = text || 'Your own sessions. The model never sees them.'; };
    const renderYoursList = (sessions, current) => {
      if (!yoursList) return;
      yoursList.textContent = '';
      for (const s of sessions) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'rail-tab-btn yours-session' + (s.id === current ? ' on' : '');
        b.textContent = s.shell + (s.alive ? '' : ' \u00b7 ended');
        b.title = s.id + ' \u00b7 ' + s.cwd;
        b.addEventListener('click', () => { if (yours) void yours.select(s.id); });
        yoursList.appendChild(b);
      }
    };
    const ensureYours = async () => {
      if (yours) return yours;
      const mod = await loadXterm();
      yours = createYoursView({ TerminalCtor: mod.Terminal, root: yoursView, intervalMs: 300, onList: renderYoursList, onNote: setYoursNote });
      if (typeof ResizeObserver !== 'undefined' && yoursView) {
        const ro = new ResizeObserver(() => {
          const t = yours && yours.terminal();
          if (!t) return;
          const cols = Math.max(20, Math.floor(((yoursView.clientWidth || 300) - 12) / 7));
          const rows = Math.max(5, Math.floor(((yoursView.clientHeight || 400) - 12) / 17));
          if (cols !== t.cols || rows !== t.rows) void yours.resize(cols, rows);
        });
        ro.observe(yoursView);
      }
      if (yoursNew) yoursNew.addEventListener('click', () => { if (yours) void yours.newTerminal(); });
      if (yoursClose) yoursClose.addEventListener('click', () => { if (yours) void yours.closeCurrent(); });
      if (yoursCtrlC) yoursCtrlC.addEventListener('click', () => { if (yours) void yours.ctrlC(); });
      return yours;
    };

    const apply = async () => {
      const onTerminal = rail === 'terminal';
      const onYours = sub === 'yours';
      statusPane.hidden = onTerminal;
      termPane.hidden = !onTerminal;
      tabStatus.setAttribute('aria-pressed', String(!onTerminal));
      tabTerm.setAttribute('aria-pressed', String(onTerminal));
      if (tabStatus.classList) tabStatus.classList.toggle('on', !onTerminal);
      if (tabTerm.classList) tabTerm.classList.toggle('on', onTerminal);
      if (paneAgent) paneAgent.hidden = onYours;
      if (paneYours) paneYours.hidden = !onYours;
      if (subAgent) {
        if (subAgent.classList) subAgent.classList.toggle('on', !onYours);
        subAgent.setAttribute('aria-pressed', String(!onYours));
      }
      if (subYours) {
        if (subYours.classList) subYours.classList.toggle('on', onYours);
        subYours.setAttribute('aria-pressed', String(onYours));
      }
      try { globalThis.localStorage.setItem('cipher.railTab', rail); globalThis.localStorage.setItem('cipher.termSub', sub); } catch { /* private mode */ }
      if (onTerminal && !onYours) {
        if (!feed) {
          const mod = await loadXterm();
          feed = createTerminalFeed({ TerminalCtor: mod.Terminal, root: view });
        }
        feed.open();
      } else if (feed) feed.close();
      if (onTerminal && onYours) {
        const c = await ensureYours();
        c.show();
      } else if (yours) yours.hide();
    };
    const schedule = () => { chain = chain.then(apply, apply); };

    tabStatus.addEventListener('click', () => { rail = 'status'; schedule(); });
    tabTerm.addEventListener('click', () => { rail = 'terminal'; schedule(); });
    if (subAgent) subAgent.addEventListener('click', () => { sub = 'agent'; schedule(); });
    if (subYours) subYours.addEventListener('click', () => { sub = 'yours'; schedule(); });

    let savedRail = 'status';
    let savedSub = 'agent';
    try {
      savedRail = globalThis.localStorage.getItem('cipher.railTab') || 'status';
      savedSub = globalThis.localStorage.getItem('cipher.termSub') || 'agent';
    } catch { savedRail = 'status'; savedSub = 'agent'; }
    rail = savedRail === 'terminal' ? 'terminal' : 'status';
    sub = savedSub === 'yours' ? 'yours' : 'agent';
    schedule();
  }
}
