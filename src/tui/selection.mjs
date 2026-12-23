// THE TERMINAL CLIENT'S MODEL SELECTION - one persisted choice.
//
// The terminal's /model command has two kinds of target:
//   - a LOCAL roster tier (e.g. cipher-omni) - swaps the Covert Engine brain
//     through POST /api/models/swap, as it always has;
//   - a CLOUD model (e.g. cloud:nvidia:qwen/qwen4-35b-a3b) - routes plain
//     messages to POST /api/cloud/mission for that provider + model, so the
//     operator can use a hosted model from the same prompt.
//
// The choice lives in CipherHome/state/tui-selection.json so a -p one-shot
// in another process follows the same selection the interactive client set.
// Selecting a local tier clears the cloud choice; selecting a cloud model
// leaves the local engine alone (the daemon and its brain stay up).

import fs from 'node:fs';
import path from 'node:path';
import { homePath } from '../home.mjs';

export const SELECTION_SCHEMA = 'cipher-tui-selection/1';

const SELECTION_FILE = () => homePath('state', 'tui-selection.json');

export function readSelection() {
  try {
    const j = JSON.parse(fs.readFileSync(SELECTION_FILE(), 'utf8'));
    if (j && j.schema === SELECTION_SCHEMA && j.cloud && typeof j.cloud.provider === 'string' && typeof j.cloud.model === 'string') {
      return { cloud: { provider: j.cloud.provider, model: j.cloud.model }, at: j.at || null };
    }
  } catch { /* no selection file yet */ }
  return { cloud: null, at: null };
}

export function writeSelection(sel) {
  const next = { schema: SELECTION_SCHEMA, cloud: sel && sel.cloud ? { provider: String(sel.cloud.provider), model: String(sel.cloud.model) } : null, at: new Date().toISOString() };
  try {
    fs.mkdirSync(path.dirname(SELECTION_FILE()), { recursive: true });
    fs.writeFileSync(SELECTION_FILE(), JSON.stringify(next, null, 2), 'utf8');
  } catch { /* selection is a convenience; a failed write does not crash the shell */ }
  return next;
}

export function clearSelection() {
  return writeSelection({ cloud: null });
}

// "cloud:<provider>:<model>" -> { kind: 'cloud', provider, model }
// "cloud:<provider>"          -> { kind: 'cloud', provider, model: null } (means: list its models)
// anything else               -> { kind: 'tier', id }
export function parseModelTarget(arg) {
  const raw = String(arg || '').trim();
  if (!raw) return { kind: 'none' };
  if (/^cloud$/i.test(raw)) return { kind: 'cloud-list' };
  const m = /^cloud:([a-z0-9._-]+)(?::(.+))?$/i.exec(raw);
  if (m) return { kind: 'cloud', provider: m[1].toLowerCase(), model: m[2] ? m[2].trim() : null };
  return { kind: 'tier', id: raw.split(/\s+/)[0] };
}

export function cloudLabel(cloud) {
  return cloud ? ('cloud:' + cloud.provider + ':' + cloud.model) : '';
}
