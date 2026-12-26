// SETTINGS HUB - the left-nav sections, the section search and the hash route.
// Every settings card stays in the document; only one hub-section is visible
// at a time. #projects, #models, #advisor, ... so a reload or the browser Back
// button lands on the same section. No inline script (served CSP).
const SECTIONS = ['projects', 'models', 'advisor', 'subagents', 'mcp', 'sops', 'hooks', 'cloud'];

const $ = (id) => document.getElementById(id);
const items = () => Array.from(document.querySelectorAll('.set-nav-item'));
const panels = () => Array.from(document.querySelectorAll('.hub-section'));

function labelOf(button) {
  return String(button.textContent || '').trim();
}

function setNote(extra) {
  const note = $('set-nav-note');
  if (!note) return;
  const on = items().find((b) => b.classList.contains('on'));
  const index = on ? SECTIONS.indexOf(on.dataset.section) : -1;
  const base = on ? 'SECTION ' + (index + 1) + ' OF ' + SECTIONS.length + ' \u00B7 ' + labelOf(on) : 'NO SECTION';
  note.textContent = extra ? base + ' \u00B7 ' + extra : base;
}

function activate(name, options = {}) {
  const target = SECTIONS.includes(name) ? name : SECTIONS[0];
  for (const p of panels()) p.hidden = p.dataset.section !== target;
  for (const b of items()) {
    const on = b.dataset.section === target;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
  }
  if (options.writeHash !== false && location.hash !== '#' + target) location.hash = target;
  setNote(options.extra || '');
}

function filter() {
  const input = $('set-search');
  const needle = String(input && input.value ? input.value : '').trim().toLowerCase();
  let shown = 0;
  for (const b of items()) {
    const match = !needle || labelOf(b).toLowerCase().includes(needle) || String(b.dataset.section || '').includes(needle);
    b.hidden = !match;
    if (match) shown += 1;
  }
  setNote(needle ? shown + ' OF ' + SECTIONS.length + ' SECTIONS MATCH' : '');
  return shown;
}

function boot() {
  const list = $('set-nav-list');
  if (!list) return;
  list.addEventListener('click', (ev) => {
    const button = ev.target && ev.target.closest ? ev.target.closest('.set-nav-item') : null;
    if (!button) return;
    activate(button.dataset.section);
  });
  $('set-search')?.addEventListener('input', filter);
  $('set-search')?.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Enter') return;
    ev.preventDefault();
    const first = items().find((b) => !b.hidden);
    if (first) activate(first.dataset.section);
  });
  window.addEventListener('hashchange', () => {
    const name = String(location.hash || '').replace(/^#/, '');
    if (SECTIONS.includes(name)) activate(name, { writeHash: false });
  });
  const initial = String(location.hash || '').replace(/^#/, '');
  activate(SECTIONS.includes(initial) ? initial : 'projects', { writeHash: false });
}

if (typeof document !== 'undefined' && typeof window !== 'undefined') boot();
