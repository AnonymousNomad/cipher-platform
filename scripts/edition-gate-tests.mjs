// Edition identity gate: explicit env wins, a private-edition marker is read
// without inferring identity from a person's name, and invalid markers fail to
// the safe operator default.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const configUrl = pathToFileURL(path.resolve('src/config.mjs')).href;
const letterUrl = pathToFileURL(path.resolve('src/edition/letter.mjs')).href;
const checks = [];
function check(name, ok, detail = '') {
  checks.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
}

function runChild({ home, env = {}, code }) {
  return JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', code], {
    encoding: 'utf8',
    env: { ...process.env, ...env, CIPHER_HOME: home },
  }).trim());
}

function fixture(edition) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-edition-'));
  fs.mkdirSync(path.join(home, 'state'), { recursive: true });
  if (edition !== null) fs.writeFileSync(path.join(home, 'state', 'edition.json'), JSON.stringify({ edition }), 'utf8');
  return home;
}

const code = `const c = await import(${JSON.stringify(configUrl)}); const l = await import(${JSON.stringify(letterUrl)}); const s = l.letterStatus(); console.log(JSON.stringify({ edition: c.CIPHER_EDITION, collaborator: c.CIPHER_COLLABORATOR_ID, letter_edition: s.edition, letter_reason: s.reason, letter_available: s.available }));`;

const barryHome = fixture('barry');
const barry = runChild({
  home: barryHome,
  env: {
    CIPHER_EDITION: '',
    CIPHER_COLLABORATOR_ID: '',
    CIPHER_BARRY_LETTER_PATH: 'C:\\NomadicLabs\\control-plane\\private\\barry\\LETTER_FROM_NOMAD_APPROVED.md',
    CIPHER_BARRY_LETTER_MANIFEST: 'C:\\NomadicLabs\\control-plane\\private\\barry\\letter-manifest.json',
    CIPHER_BARRY_LETTER_SHA256: 'b4570345c98626b3cef592c5567aa0d7a849a851e190487fec51d5484f233f9a',
  },
  code,
});
check('Barry marker sets the Barry edition', barry.edition === 'barry' && barry.collaborator === 'barry');
check('letter gate recognizes the Barry marker', barry.letter_edition === 'barry' && barry.letter_reason === 'LETTER_PENDING_OPERATOR_APPROVAL', barry.letter_reason);

const explicit = runChild({
  home: barryHome,
  env: { CIPHER_EDITION: 'operator', CIPHER_COLLABORATOR_ID: 'operator' },
  code: `const c = await import(${JSON.stringify(configUrl)}); console.log(JSON.stringify({ edition: c.CIPHER_EDITION, collaborator: c.CIPHER_COLLABORATOR_ID }));`,
});
check('explicit edition overrides the marker', explicit.edition === 'operator' && explicit.collaborator === 'operator');

const invalidHome = fixture('administrator-from-marker');
const invalid = runChild({
  home: invalidHome,
  env: { CIPHER_EDITION: '', CIPHER_COLLABORATOR_ID: '' },
  code: `const c = await import(${JSON.stringify(configUrl)}); console.log(JSON.stringify({ edition: c.CIPHER_EDITION, collaborator: c.CIPHER_COLLABORATOR_ID }));`,
});
check('invalid marker fails to operator, not an invented edition', invalid.edition === 'operator' && invalid.collaborator === 'operator');

const plainHome = fixture(null);
const plain = runChild({
  home: plainHome,
  env: { CIPHER_EDITION: '', CIPHER_COLLABORATOR_ID: '' },
  code: `const c = await import(${JSON.stringify(configUrl)}); console.log(JSON.stringify({ edition: c.CIPHER_EDITION, collaborator: c.CIPHER_COLLABORATOR_ID }));`,
});
check('no marker keeps the operator default', plain.edition === 'operator' && plain.collaborator === 'operator');

for (const home of [barryHome, invalidHome, plainHome]) fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
const failed = checks.filter((c) => !c.ok);
console.log(`\n${failed.length ? 'EDITION_GATE_PARTIAL' : 'EDITION_GATE_ACCEPTED'} — ${checks.length - failed.length}/${checks.length}`);
if (failed.length) process.exitCode = 1;
