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
  return path.join(CIPHER_HOME, ...parts);
}
