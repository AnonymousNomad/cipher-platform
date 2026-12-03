import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { assertSafeCipherHome } from '../../src/home-guard.mjs';

// Cipher migration snapshot: metadata-only manifest plus a protected copy of
// persistent identity, memory, conversation, journal, task and project state.
// The snapshot is written outside the repository. It does not copy logs,
// scratch media, browser data, tokens or credential stores.

const H = assertSafeCipherHome(process.env.CIPHER_HOME || 'E:/CipherHome', 'a migration snapshot');
const VERSION = process.argv.includes('--version')
  ? process.argv[process.argv.indexOf('--version') + 1]
  : 'cipher-migration-v1-20261029';
const OUT = path.resolve(process.env.CIPHER_MIGRATION_OUT || `C:/CipherMigrations/${VERSION}`);

const SECRET_PATTERNS = [
  /sk-[A-Za-z0-9_-]{20,}/,
  /hf_[A-Za-z0-9]{20,}/,
  /BEGIN (RSA|OPENSSH|EC) PRIVATE KEY/,
  /"(?:api[_-]?key|password|secret|access[_-]?token|refresh[_-]?token)"\s*:\s*"[^"]{8,}"/i,
];

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function inside(root, file) {
  const rel = path.relative(root, file);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

function listFiles() {
  const files = [
    'identity/identity.json',
    'identity/personality.json',
    'memory/self.jsonl',
    'memory/working.jsonl',
    'memory/operator.jsonl',
    'memory/helix/events.jsonl',
    'memory/helix/state.json',
    'state/chat-session.jsonl',
    'state/authority.json',
    'state/projects.json',
    'state/initiative.json',
    'state/edition.json',
    'state/senses.json',
  ];
  const walk = (rel, filter) => {
    const dir = path.join(H, rel);
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(path.join(rel, entry.name), filter);
      else if (filter(entry.name)) files.push(path.join(rel, entry.name).replaceAll('\\', '/'));
    }
  };
  walk('journal', (name) => name.endsWith('.jsonl'));
  walk('tasks', (name) => name.endsWith('.json'));
  return [...new Set(files)].filter((rel) => fs.existsSync(path.join(H, rel)));
}

function schemaKeys(text) {
  const line = text.split(/\r?\n/).find((l) => l.trim());
  if (!line) return [];
  try {
    const obj = JSON.parse(line);
    return obj && typeof obj === 'object' ? Object.keys(obj) : [];
  } catch {
    return [];
  }
}

function scanSecrets(text) {
  return SECRET_PATTERNS.map((re) => re.test(text)).some(Boolean);
}

function acl(dir) {
  if (process.platform !== 'win32') return { attempted: false, reason: 'not-windows' };
  const user = process.env.USERNAME;
  if (!user) return { attempted: false, reason: 'USERNAME unavailable' };
  const r = spawnSync('icacls', [dir, '/inheritance:r', '/grant:r', `${user}:(OI)(CI)F`], { windowsHide: true, encoding: 'utf8' });
  return { attempted: true, ok: r.status === 0, status: r.status, stderr: String(r.stderr || '').trim().slice(0, 300) };
}

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, 'payload'), { recursive: true });

const files = [];
const excluded = [];
for (const rel of listFiles()) {
  const src = path.join(H, rel);
  const buf = fs.readFileSync(src);
  const text = buf.toString('utf8');
  const secretHit = scanSecrets(text);
  if (secretHit) {
    excluded.push({ path: rel, reason: 'SECRET_PATTERN_MATCH' });
    if (rel.startsWith('identity/')) {
      console.error(`SECURITY: refusing to snapshot identity file with secret-like content: ${rel}`);
      process.exitCode = 2;
    }
    continue;
  }
  const dest = path.join(OUT, 'payload', rel);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, buf);
  const lines = rel.endsWith('.jsonl') ? text.split(/\r?\n/).filter(Boolean).length : null;
  files.push({
    path: rel,
    bytes: buf.length,
    lines,
    sha256: sha256(buf),
    schema_keys: rel.endsWith('.jsonl') || rel.endsWith('.json') ? schemaKeys(text) : [],
  });
}

const identity = JSON.parse(fs.readFileSync(path.join(H, 'identity/identity.json'), 'utf8'));
const memoryFiles = files.filter((f) => f.path.startsWith('memory/') && f.path.endsWith('.jsonl'));
const conversations = files.find((f) => f.path === 'state/chat-session.jsonl');
const journals = files.filter((f) => f.path.startsWith('journal/'));
const manifest = {
  schema: 'cipher-migration-snapshot/1',
  version: VERSION,
  created_at: new Date().toISOString(),
  source: {
    cipher_home: H,
    cipher_head: process.env.CIPHER_HEAD || '05f3965b41035771268ccd33fa77a58bb5d39bf0',
    covert_canonical_head: process.env.COVERT_HEAD || 'b79d2480498e446cff36b26dd4b4faef7745726b',
    covert_worktree: 'E:/covert-nightshift-integration',
  },
  identity: {
    id: identity.id,
    name: identity.name,
    born: identity.born,
    identity_sha256: files.find((f) => f.path === 'identity/identity.json')?.sha256 || null,
    personality_sha256: files.find((f) => f.path === 'identity/personality.json')?.sha256 || null,
  },
  counts: {
    memory_records: memoryFiles.reduce((n, f) => n + (f.lines || 0), 0),
    memory_namespaces: memoryFiles.map((f) => ({ path: f.path, records: f.lines || 0 })),
    helix_events: files.find((f) => f.path === 'memory/helix/events.jsonl')?.lines || 0,
    conversation_turns: conversations?.lines || 0,
    journal_entries: journals.reduce((n, f) => n + (f.lines || 0), 0),
    journal_days: journals.length,
    task_files: files.filter((f) => f.path.startsWith('tasks/')).length,
  },
  files,
  excluded,
  acl: null,
  rollback: {
    method: 'restore payload/ over CIPHER_HOME after verifying every manifest sha256; keep the live tree until the restored tree hashes match',
    snapshot_payload: path.join(OUT, 'payload'),
    data_migration: false,
  },
};
manifest.acl = acl(OUT);
fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2));
fs.writeFileSync(path.join(OUT, 'README.txt'), [
  'Cipher migration snapshot (private).',
  'Contains identity, memory and conversation content. Keep access restricted.',
  'Manifest contains hashes/counts only; this payload contains private records.',
  'Do not commit to Git or transmit without operator approval.',
].join('\n'));
console.log(JSON.stringify({
  out: OUT,
  version: VERSION,
  identity: manifest.identity,
  counts: manifest.counts,
  files: files.length,
  excluded,
  acl: manifest.acl,
}, null, 2));
