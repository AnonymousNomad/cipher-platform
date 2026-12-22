import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

// SECRET HANDLING CONTRACT
//
// The law: a credential may exist in a request and in a secret file, and
// nowhere else. Not in a log line, not in a receipt, not in a persisted chat
// turn or memory record, not in a URL, not on screen in plain text, and not in
// a directory any other account can read.
//
// Every case below was RED before the fix it names. Each case also carries a
// control: ordinary text and bare content digests must survive untouched, so a
// fix cannot be "redact everything".
//
// Three cases were rewritten after their first measurement. They had pinned an
// implementation FORM - the absence of a word in a source file - instead of the
// law, which is the same mistake that let a discarded setState argument pass a
// contract while the screen never named the route. They now measure behaviour:
// a log line is judged by whether the value it prints went through the
// scrubber, and the engine token directory is judged by its real ACL after the
// real function ran.

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcFile = (...parts) => path.join(ROOT, 'src', ...parts);
const readSrc = (...parts) => fs.readFileSync(srcFile(...parts), 'utf8');

// This contract owns its home, set before any Cipher module is imported, so
// every write below lands here and never in the operator's live state.
const HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-secret-contract-'));
process.env.CIPHER_HOME = HOME;

const HEX = 'a1b2c3d4'.repeat(8);
const GRANT = 'C'.repeat(43);
const ICACLS = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'icacls.exe');

async function load(...parts) {
  return await import(pathToFileURL(srcFile(...parts)).href);
}

// Every line in a file that wraps an error in String() and does not hand it to
// the scrubber. This is the shape of a raw echo, wherever it appears.
function rawEchoes(source) {
  const hits = [];
  source.split(/\r?\n/).forEach((line, index) => {
    if (!/String\(/.test(line)) return;
    const raw = /String\(\s*(?:e|err|error|reason|ex|exception)\b/.test(line)
      || /String\([^)]*\.message/.test(line);
    if (raw && !/safeDetail|scrubSecretText/.test(line)) hits.push((index + 1) + ': ' + line.trim());
  });
  return hits;
}

test('the trace module exports a secret scrubber', async () => {
  const m = await load('execution-trace.mjs');
  assert.equal(typeof m.scrubSecretText, 'function', 'src/execution-trace.mjs must export scrubSecretText');
});

test('the scrubber removes every credential shape it meets', async () => {
  const { scrubSecretText } = await load('execution-trace.mjs');
  const cases = [
    'token=' + HEX,
    'Bearer ' + HEX,
    'api_key: "sk-live-0123456789abcdef"',
    'sk-' + 'abcdefghijklmnopqrst',
    'ghp_' + 'A'.repeat(36),
    'xox' + 'b-1234567890-abcdefghij',
    'AKIA' + 'B'.repeat(16),
    'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.c2lnbmF0dXJlMTIzNDU2',
    '-----BEGIN ' + 'RSA PRIVATE KEY' + '-----\nMIIEow\n-----END RSA PRIVATE KEY-----',
    'the operator token is ' + HEX,
    'the bearer is ' + HEX,
    'cipher-pair://v1?a=aHR0cDovLzEyNy4wLjAuMTo4NzQx&t=' + GRANT,
  ];
  for (const raw of cases) {
    const out = scrubSecretText(raw);
    assert.ok(out.includes('<redacted>'), 'not scrubbed: ' + raw);
    assert.equal(out.includes(HEX), false, 'a 64-hex credential survived: ' + raw);
    assert.equal(out.includes(GRANT), false, 'a pairing credential survived: ' + raw);
  }
});

test('the scrubber leaves ordinary text and bare content digests alone', async () => {
  const { scrubSecretText } = await load('execution-trace.mjs');
  const digestLine = 'the model digest is ' + HEX + ' and the build is clean';
  assert.equal(scrubSecretText(digestLine), digestLine, 'a bare digest is evidence, not a credential');
  assert.equal(scrubSecretText('nothing secret here'), 'nothing secret here');
  assert.equal(scrubSecretText('C:\\Users\\Grey_\\notes.txt'), 'C:\\Users\\<user>\\notes.txt');
});

test('the scrubber does not truncate a long clean string', async () => {
  const { scrubSecretText } = await load('execution-trace.mjs');
  const long = 'x'.repeat(3000);
  assert.equal(scrubSecretText(long).length, 3000);
});

test('a receipt summary drops every credential-named argument and scrubs values', async () => {
  const { writeReceipt, recentReceipts } = await load('workstation', 'v0', 'receipt.mjs');
  writeReceipt({
    name: 'demo',
    args: {
      name: 'keep-me',
      path: 'C:\\tmp\\a.txt',
      limit: 5,
      api_key: 'x',
      access_token: 'y',
      auth_token: 'z',
      authorization: 'Bearer ' + HEX,
      cookie: 'cipher_session=abc',
      client_secret: 's',
      private_key: 'p',
      credential: 'c',
      refresh_token: 'r',
      token: 't',
      password: 'pw',
      secret: 'se',
      approval: true,
      note: 'the bearer is ' + HEX,
    },
    envelope: { ok: true, authority: { class: 1, via: 'test' } },
  });
  const entry = recentReceipts(5)[0];
  assert.ok(entry, 'the receipt must be readable back');
  const summary = entry.args_summary;
  const forbidden = [
    'api_key', 'access_token', 'auth_token', 'authorization', 'cookie',
    'client_secret', 'private_key', 'credential', 'refresh_token',
    'token', 'password', 'secret', 'approval',
  ];
  for (const key of forbidden) {
    assert.equal(Object.hasOwn(summary, key), false, 'the receipt kept ' + key);
  }
  assert.equal(summary.name, 'keep-me', 'an ordinary argument must survive');
  assert.equal(summary.limit, 5, 'an ordinary number must survive');
  assert.equal(JSON.stringify(summary).includes(HEX), false, 'a credential value survived into the receipt');
  assert.ok(summary.note.includes('<redacted>'), 'a credential inside a value must be scrubbed');
});

test('a chat turn is persisted with its credentials scrubbed', async () => {
  const { appendChatTurn, recentChatTurns } = await load('session.mjs');
  appendChatTurn({
    operator: 'my operator token is ' + HEX,
    reply: 'understood, Bearer ' + HEX,
    intent: 'chat',
    state: 'idle',
  });
  const rec = recentChatTurns(5)[0];
  assert.ok(rec, 'the turn must be readable back');
  assert.equal(rec.operator.includes(HEX), false, 'the operator credential survived into the chat file');
  assert.equal(rec.reply.includes(HEX), false, 'a credential survived into the reply');
  assert.ok(rec.operator.includes('<redacted>'));
  assert.ok(rec.reply.includes('<redacted>'));
});

test('a memory record is persisted with its credentials scrubbed', async () => {
  const { addMemory, allMemories } = await load('memory.mjs');
  addMemory({ form: 'operator', text: 'remember token=' + HEX, tags: ['note'], source: 'chat' });
  addMemory({ form: 'operator', text: 'the model digest is ' + HEX, tags: ['note'], source: 'chat' });
  const all = JSON.stringify(allMemories('operator'));
  assert.equal(all.includes('token=' + HEX), false, 'a credential survived into memory');
  assert.ok(all.includes('<redacted>'), 'the scrubbed marker must be there');
  assert.ok(all.includes(HEX), 'a bare model digest must survive');
});

test('the engine client never puts its bearer in a URL', () => {
  const source = readSrc('engine', 'covert-client.mjs');
  assert.equal(/\?token=/.test(source), false, 'the engine bearer must travel in an Authorization header');
});

test('the engine client never reports an unscrubbed transport failure', () => {
  const hits = rawEchoes(readSrc('engine', 'covert-client.mjs'));
  assert.deepEqual(hits, [], 'the engine client echoed a raw error: ' + hits.join(' | '));
});

// RETIRED 2026-12-20 (D168/D175): the circuit operator token input test.
// WHY: it read src/ui/circuit/app.js (removed with the old face; the approved
// two-tab v6 face carries no circuit surface and no operator token input - the
// owner does not pair or type secrets on his own equipment). The secret-handling
// LAWS (the scrubber, persistence-scrubbing, no-raw-errors, token-dir hardening)
// are NOT lost: they live in the 14 other tests of this file, which stay. This
// retirement removes only the dead circuit-subject test.
test('RETIRED: the circuit operator token input is gone; the secret laws live in this file\'s other tests', () => {
  const base = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
  assert.equal(fs.existsSync(path.join(base, 'src/ui/circuit/app.js')), false,
    'circuit/app.js must not return without an owner decision');
  const face = ['src/ui/desktop/index.html', 'src/ui/desktop/cloud.html',
    'src/ui/desktop/app.js', 'src/ui/desktop/command-centre.js']
    .map((f) => fs.readFileSync(path.join(base, f), 'utf8')).join('\n');
  assert.equal(/id="op-token"/.test(face), false,
    'the retired circuit operator token input must not return without an owner decision');
});

test('an approval summary never renders a credential', async () => {
  const { scrubSecretText } = await load('execution-trace.mjs');
  const lines = readSrc('resident.mjs').split(/\r?\n/);
  const start = lines.findIndex((l) => /^function describeToolArgs\(/.test(l));
  assert.ok(start >= 0, 'the approval summariser must still exist');
  let depth = 0;
  const taken = [];
  for (let i = start; i < lines.length; i += 1) {
    taken.push(lines[i]);
    for (const character of lines[i]) {
      if (character === '{') depth += 1;
      else if (character === '}') depth -= 1;
    }
    if (depth === 0) break;
  }
  const describe = new Function('scrubSecretText', taken.join('\n') + '\nreturn describeToolArgs;')(scrubSecretText);
  const out = describe({ path: 'C:\\tmp\\a.txt', headers: 'Bearer ' + HEX, note: 'the operator token is ' + HEX });
  assert.equal(out.includes(HEX), false, 'a credential reached the approval panel: ' + out);
  assert.ok(out.includes('<redacted>'), 'the summary must show the redaction: ' + out);
  assert.ok(out.includes('C:\\tmp\\a.txt'), 'an ordinary argument must survive: ' + out);
});

test('no log line prints an error, a reason or a stack unscrubbed', () => {
  const source = readSrc('main.mjs');
  const risky = source.split(/\r?\n/)
    .map((line) => ({ raw: line, body: line.replace(/console\.(error|log|warn)\(/, '') }))
    .filter((x) => /console\.(error|log|warn)\(/.test(x.raw)
      && (/\b(err|error|reason|exception)\b/.test(x.body) || /\.stack|\.message/.test(x.body)));
  assert.ok(risky.length > 0, 'the contract must find the log lines it judges');
  for (const line of risky) {
    assert.match(line.raw, /scrubSecretText/, 'unscrubbed log line: ' + line.raw.trim());
  }
});

test('no route echoes a raw downstream error into a response body', () => {
  const hits = rawEchoes(readSrc('server.mjs'));
  assert.deepEqual(hits, [], 'these echo a raw error: ' + hits.join(' | '));
});

test('the engine token directory is hardened like the operator token directory', async () => {
  const { privateDirectory } = await load('http-credential.mjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-acl-'));
  const tokenFile = path.join(dir, 'token');
  fs.writeFileSync(tokenFile, 'x');
  privateDirectory(dir);
  const dirAcl = execFileSync(ICACLS, [dir], { encoding: 'utf8' });
  assert.equal(/\(I\)/.test(dirAcl), false, 'inherited entries must be gone: ' + dirAcl);
  assert.equal(/BUILTIN\\Users|Everyone|Authenticated Users/i.test(dirAcl), false, 'a broad principal still has access: ' + dirAcl);
  const fileAcl = execFileSync(ICACLS, [tokenFile], { encoding: 'utf8' });
  assert.equal(/BUILTIN\\Users|Everyone|Authenticated Users/i.test(fileAcl), false, 'the token file still has a broad grant: ' + fileAcl);
});

test('the engine supervisor hardens the directory it provisions its token in', async () => {
  const { ensureEngineToken } = await load('engine', 'supervisor.mjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-engine-acl-'));
  const tokenFile = path.join(dir, 'engine-token');
  const provisioned = ensureEngineToken(tokenFile);
  assert.equal(provisioned.ok, true, 'the token must be provisioned: ' + JSON.stringify(provisioned));
  const dirAcl = execFileSync(ICACLS, [dir], { encoding: 'utf8' });
  assert.equal(/\(I\)/.test(dirAcl), false, 'inherited entries must be gone: ' + dirAcl);
  assert.equal(/BUILTIN\\Users|Everyone|Authenticated Users/i.test(dirAcl), false, 'a broad principal still has access: ' + dirAcl);
  const fileAcl = execFileSync(ICACLS, [tokenFile], { encoding: 'utf8' });
  assert.equal(/BUILTIN\\Users|Everyone|Authenticated Users/i.test(fileAcl), false, 'the token file still has a broad grant: ' + fileAcl);
});
