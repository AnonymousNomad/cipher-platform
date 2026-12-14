import test from 'node:test';
import assert from 'assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const launcher = fs.readFileSync(path.join(repo, 'scripts', 'cipher-service.cmd'), 'utf8');

test('the production launcher binds the owner-accepted dossier by path, never a credential', () => {
  assert.match(launcher, /^set CIPHER_DOSSIER_BIN=E:\\covert-engine\\target\\debug\\covert-dossier.exe$/m);
  assert.match(launcher, /^set CIPHER_DOSSIER_STORE=E:\\pc-manager\\artifacts\\dossier-resident-20261213\\store$/m);
  assert.match(launcher, /accepted revision|owner-accepted/i, 'the launcher must distinguish accepted evidence from a fixture');
  assert.doesNotMatch(launcher, /CIPHER_CLOUD_[A-Z0-9_]*KEY/);
});
