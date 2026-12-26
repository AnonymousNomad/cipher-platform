import fs from 'node:fs';
import path from 'node:path';
import { CIPHER_HOME } from './config.mjs';
import { assertSafeCipherHome } from './home-guard.mjs';

export const HOME_DIRS = [
  'identity',
  'memory',
  'memory/archive',
  'journal',
  'scratchpad',
  'captures',
  'inbox',
  'outbox',
  'documents',
  'research',
  'tasks',
  'calendar',
  'sandbox',
  'state',
  'state/evidence',
];

export function ensureHome() {
  try {
    fs.mkdirSync(CIPHER_HOME, { recursive: true });
    for (const dir of HOME_DIRS) {
      fs.mkdirSync(path.join(CIPHER_HOME, dir), { recursive: true });
    }
  } catch (cause) {
    const error = new Error(
      'CIPHER_HOME_UNAVAILABLE: cannot create Cipher home at ' + CIPHER_HOME + ' - ' +
      (cause && cause.message ? cause.message : String(cause)) +
      '. Set CIPHER_HOME to a writable directory Cipher may own.'
    );
    error.code = 'CIPHER_HOME_UNAVAILABLE';
    error.cause = cause;
    throw error;
  }
  return CIPHER_HOME;
}

export function homePath(...parts) {
  // The home is read at CALL time, not captured at import. A harness that
  // redirects CIPHER_HOME must not write into the operator's LIVE state -
  // and a daemon whose home is changed at runtime must follow it.
  // The environment can change after import, so the guard is re-checked here
  // rather than trusted from the import-time refusal in config.mjs.
  const home = assertSafeCipherHome(process.env.CIPHER_HOME || CIPHER_HOME, 'a home path');
  return path.join(home, ...parts);
}
