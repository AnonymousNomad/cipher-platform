import { fileURLToPath } from 'node:url';
import path from 'node:path';
import os from 'node:os';

const here = path.dirname(fileURLToPath(import.meta.url));

export const ROOT = path.resolve(here, '..');
export const SRC = here;

export const CIPHER_HOME = process.env.CIPHER_HOME || 'E:\\CipherHome';

export const HOST = process.env.CIPHER_HOST || '127.0.0.1';
export const PORT = Number(process.env.CIPHER_PORT || 8741);

export const ENGINE_HOST = process.env.COVERT_HOST || '127.0.0.1';
export const ENGINE_PORT = Number(process.env.COVERT_PORT || 8788);
export const ENGINE_TOKEN_FILE =
  process.env.COVERT_TOKEN_FILE ||
  path.join(process.env.LOCALAPPDATA || os.homedir(), 'covert-engine', 'token');

export const DEFAULT_MODEL = process.env.CIPHER_MODEL || 'LFM2.5-2.6B-Q4_K_M';

export const VERSION = '0.1.0';
