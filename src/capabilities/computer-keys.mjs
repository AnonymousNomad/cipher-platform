// KEY VOCABULARY (Phase A.2, 2026-12-19). The live cloud run (D158) died on
// UNKNOWN_KEY: meta because models speak modern key names and the Win32 layer
// only knew a smaller alias set. This pure module maps model vocabulary onto
// the product's BEFORE a keystroke is sent: a table and a split - no Win32,
// no side effects, no I/O. Contract: tests/computer-keys.test.mjs.
//
// KNOWN mirrors the PowerShell layer's alias set (computer-use.ps1 Resolve-Vk);
// ALIASES are the extra names models actually say (meta/cmd/super, arrowup...).
// Single characters pass through untouched - the PS layer uppercases them.
const KNOWN = ['ctrl', 'control', 'shift', 'alt', 'win', 'enter', 'return', 'esc', 'escape', 'tab', 'space', 'backspace', 'delete', 'insert', 'home', 'end', 'pageup', 'pagedown', 'up', 'down', 'left', 'right', 'f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8', 'f9', 'f10', 'f11', 'f12'];
const ALIASES = { meta: 'win', cmd: 'win', command: 'win', super: 'win', windows: 'win', arrowup: 'up', arrowdown: 'down', arrowleft: 'left', arrowright: 'right', escape: 'esc' };

export function normalizeKeyCombo(combo) {
  const raw = String(combo == null ? '' : combo).trim();
  if (!raw) return { ok: false, error: 'KEYS_REQUIRED', detail: 'pass a key or a chord like "ctrl+l" or "enter"' };
  const parts = raw.split('+').map((p) => p.trim()).filter(Boolean);
  if (!parts.length) return { ok: false, error: 'KEYS_REQUIRED', detail: 'no key parts in "' + raw + '"' };
  const out = [];
  for (const p of parts) {
    const n = p.toLowerCase();
    if (ALIASES[n]) { out.push(ALIASES[n]); continue; }
    if (KNOWN.includes(n)) { out.push(n); continue; }
    if (p.length === 1) { out.push(p); continue; }
    return { ok: false, error: 'UNKNOWN_KEY', detail: 'unknown key "' + p + '" in "' + raw + '"; known: ' + KNOWN.join(', ') + '; also accepted: ' + Object.keys(ALIASES).join(', ') + ', or a single character' };
  }
  return { ok: true, keys: out.join('+'), parts: out };
}
