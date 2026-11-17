import fs from 'node:fs';
import path from 'node:path';
import { CIPHER_HOME } from './config.mjs';

export const HOME_DIRS = [
  'identity',
  'memory',
  'memory/archive',
  'journal',
  'scratchpad',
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
  fs.mkdirSync(CIPHER_HOME, { recursive: true });
  for (const dir of HOME_DIRS) {
    fs.mkdirSync(path.join(CIPHER_HOME, dir), { recursive: true });
  }
  return CIPHER_HOME;
}

export function homePath(...parts) {
  // The home is read at CALL time, not captured at import. A harness that
  // redirects CIPHER_HOME must not write into the operator's LIVE state -
  // and a daemon whose home is changed at runtime must follow it.
  const home = process.env.CIPHER_HOME || CIPHER_HOME;
  return path.join(home, ...parts);
}
