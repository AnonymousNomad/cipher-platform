// SLASH COMMANDS — the composer grammar (owner 2026-12-20; every command binds
// an existing route or client action, no command invents backend behaviour).
// Pure: parse and filter; the DOM wiring lives in app.js.

export const SLASH_COMMANDS = Object.freeze([
  { name: 'compact', args: '', desc: 'Compact the conversation now (automatic at the checkpoint)' },
  { name: 'mode', args: '<talk|plan|build>', desc: 'Change the composer mode' },
  { name: 'model', args: '', desc: 'Open the model menu (local tiers, on-disk, cloud)' },
  { name: 'thinking', args: '', desc: 'Toggle thinking on / off' },
  { name: 'advisor', args: '', desc: 'Open Settings → Advisor' },
  { name: 'help', args: '', desc: 'List the composer commands' },
]);

// Parse one composer line. Returns null when the text is not a slash command
// (empty, does not start with '/', or is multi-line).
export function parseSlash(text) {
  const raw = String(text == null ? '' : text);
  if (!raw.startsWith('/') || /[\r\n]/.test(raw)) return null;
  const trimmed = raw.trim();
  if (trimmed === '/') return { name: '', args: [], raw: trimmed };
  const parts = trimmed.slice(1).split(/\s+/);
  const name = String(parts.shift() || '').toLowerCase();
  return { name, args: parts, raw: trimmed };
}

// Candidates for the open palette. The palette is active only while the user is
// still typing the command name (no argument yet); once an argument is typed
// the plain Enter path executes the full command line.
export function slashCandidates(input) {
  const p = parseSlash(input);
  if (!p) return { active: false, items: [] };
  if (p.args.length > 0) return { active: false, items: [] };
  const items = SLASH_COMMANDS.filter((c) => c.name.startsWith(p.name));
  return { active: items.length > 0, items };
}
