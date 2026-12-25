// THE TERMINAL PANEL - the AGENT feed: the model's terminal runs, followed.
//
// Read-only: the panel writes each recorded terminal_execute run into an
// xterm.js view (vendored 6.0.0, MIT; imported dynamically so this module
// stays importable in node tests). It never accepts input - the composer
// stays the one place the operator types. Pure parts first: the theme, the
// ANSI block, the feed controller.

export const TERMINAL_PANEL_SCHEMA = 'cipher-terminal-panel/1';

export const TERMINAL_THEME = Object.freeze({
  plate: '#101317', blue: '#39c5e6', pink: '#ff4fb8', green: '#3dff8f', blueSoft: '#9fdcff',
  ink: '#b9c3cd', dim: '#4d5762', bad: '#ff5566', line: '#27303a',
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

// The face wires it: the right-rail STATUS | TERMINAL tabs and the xterm view.
if (typeof document !== 'undefined') {
  const $ = (id) => document.getElementById(id);
  const tabStatus = $('rail-tab-status');
  const tabTerm = $('rail-tab-terminal');
  const statusPane = $('rail-status');
  const termPane = $('rail-terminal');
  const view = $('term-view');
  if (tabStatus && tabTerm && statusPane && termPane && view) {
    let feed = null;
    const show = async (which) => {
      const onTerminal = which === 'terminal';
      statusPane.hidden = onTerminal;
      termPane.hidden = !onTerminal;
      tabStatus.setAttribute('aria-pressed', String(!onTerminal));
      tabTerm.setAttribute('aria-pressed', String(onTerminal));
      if (tabStatus.classList) tabStatus.classList.toggle('on', !onTerminal);
      if (tabTerm.classList) tabTerm.classList.toggle('on', onTerminal);
      try { globalThis.localStorage.setItem('cipher.railTab', which); } catch { /* private mode */ }
      if (onTerminal) {
        if (!feed) {
          const mod = await import('/desktop/vendor/xterm/xterm.mjs');
          feed = createTerminalFeed({ TerminalCtor: mod.Terminal, root: view });
        }
        feed.open();
      } else if (feed) feed.close();
    };
    tabStatus.addEventListener('click', () => { void show('status'); });
    tabTerm.addEventListener('click', () => { void show('terminal'); });
    let saved = 'status';
    try { saved = globalThis.localStorage.getItem('cipher.railTab') || 'status'; } catch { saved = 'status'; }
    void show(saved === 'terminal' ? 'terminal' : 'status');
  }
}
