// THE IN-USE SESSION.
//
// WHY THIS EXISTS
// MEASURED 2026-12-19: the operator watched a cloud model drive the desktop
// and saw NO pink glow for the whole 77-second task. The overlay host showed
// the glow for 2.6 s after each signal and then hid, so every moment between
// two actions was blank. The indicator has to last the ACTION SEQUENCE, not
// the last click.
//
// The session is a durable file, so the indicator survives a host restart and
// can be read by any process that needs to know the computer is in use.

import fs from 'node:fs';
import path from 'node:path';

export const COMPUTER_USE_SESSION_SCHEMA = 'cipher-computer-use-session/1';

function nowIso() { return new Date().toISOString(); }

export function createUseSession(options = {}) {
  const dir = String(options.dir || '').trim();
  if (!dir) throw new Error('COMPUTER_SESSION_DIR_REQUIRED');
  const file = path.join(dir, 'computer-use-session.json');
  const now = typeof options.now === 'function' ? options.now : nowIso;
  fs.mkdirSync(dir, { recursive: true });

  function state() {
    try {
      const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (raw && raw.schema === COMPUTER_USE_SESSION_SCHEMA) {
        return { ...raw, active: raw.active === true };
      }
    } catch { /* no session, or an unreadable one */ }
    return { schema: COMPUTER_USE_SESSION_SCHEMA, active: false, capability: null, started_at: null, last_action_at: null };
  }

  function write(value) {
    const tmp = file + '.tmp-' + process.pid + '-' + Date.now();
    fs.writeFileSync(tmp, JSON.stringify(value, null, 2), 'utf8');
    fs.renameSync(tmp, file);
    return value;
  }

  // THE FIRST ACTION OPENS THE SESSION. A session that is already open is
  // NOT restarted: the operator must be able to see that one continuous use
  // is in progress, not a series of separate flickers.
  function begin({ capability = null } = {}) {
    const current = state();
    if (current.active) return touch({ capability });
    return write({ schema: COMPUTER_USE_SESSION_SCHEMA, active: true, capability: capability || null, started_at: now(), last_action_at: now() });
  }

  function touch({ capability = null } = {}) {
    const current = state();
    if (!current.active) return begin({ capability });
    return write({ ...current, capability: capability || current.capability || null, last_action_at: now() });
  }

  function end() {
    return write({ schema: COMPUTER_USE_SESSION_SCHEMA, active: false, capability: null, started_at: null, last_action_at: null });
  }

  return { file, state, begin, touch, end };
}
