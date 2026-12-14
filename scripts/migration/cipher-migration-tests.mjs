import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';

const SNAP = path.resolve(process.env.CIPHER_MIGRATION_SNAPSHOT || 'C:/CipherMigrations/cipher-migration-v1-20261029');
const VERIFY = path.join(SNAP, 'verification', `run-${Date.now()}`);
const FIXTURE = path.join(VERIFY, 'cipherhome');
const BUNDLE = path.join(VERIFY, 'covert-bundle');
const MANIFEST = JSON.parse(fs.readFileSync(path.join(SNAP, 'manifest.json'), 'utf8'));

const results = [];
function check(name, fn) {
  try { const detail = fn(); results.push({ name, pass: true, detail: detail ?? null }); console.log('ok  ', name); }
  catch (e) { results.push({ name, pass: false, detail: String(e?.message || e) }); console.log('FAIL', name, '-', e?.message || e); }
}
function sha256(buf) { return crypto.createHash('sha256').update(buf).digest('hex'); }
function hashFile(file) {
  return new Promise((resolve, reject) => {
    const h = crypto.createHash('sha256');
    const s = fs.createReadStream(file);
    s.on('data', (c) => h.update(c));
    s.on('error', reject);
    s.on('end', () => resolve(h.digest('hex')));
  });
}
function hashTree(root) {
  const map = {};
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else map[path.relative(root, p).replaceAll('\\', '/')] = sha256(fs.readFileSync(p));
    }
  };
  walk(root);
  return map;
}
function jsonl(rel) {
  return fs.readFileSync(path.join(SNAP, 'payload', rel), 'utf8').split(/\r?\n/).filter(Boolean).map((l) => JSON.parse(l));
}
function countLines(file) {
  return fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean).length;
}

fs.mkdirSync(VERIFY, { recursive: true });
fs.cpSync(path.join(SNAP, 'payload'), FIXTURE, { recursive: true });

check('manifest schema and identity are stable', () => {
  if (MANIFEST.schema !== 'cipher-migration-snapshot/1') throw new Error('schema mismatch');
  if (MANIFEST.identity.id !== '97288b21-a1d6-420a-8388-db097cba1846') throw new Error('identity id changed');
  return MANIFEST.identity.id;
});

check('every manifest file exists and hashes match', () => {
  for (const f of MANIFEST.files) {
    const p = path.join(SNAP, 'payload', f.path);
    if (!fs.existsSync(p)) throw new Error(`missing ${f.path}`);
    const got = sha256(fs.readFileSync(p));
    if (got !== f.sha256) throw new Error(`hash mismatch ${f.path}`);
  }
  return `${MANIFEST.files.length} files`;
});

check('identity and personality hashes survive copy', () => {
  const id = sha256(fs.readFileSync(path.join(FIXTURE, 'identity/identity.json')));
  const p = sha256(fs.readFileSync(path.join(FIXTURE, 'identity/personality.json')));
  if (id !== MANIFEST.identity.identity_sha256) throw new Error('identity hash changed');
  if (p !== MANIFEST.identity.personality_sha256) throw new Error('personality hash changed');
  return { identity: id, personality: p };
});

check('memory namespaces and counts are intact', () => {
  const self = jsonl('memory/self.jsonl');
  const working = jsonl('memory/working.jsonl');
  const operator = jsonl('memory/operator.jsonl');
  const helix = jsonl('memory/helix/events.jsonl');
  if (self.length !== 148 || working.length !== 97 || operator.length !== 2) throw new Error(`unexpected counts ${self.length}/${working.length}/${operator.length}`);
  if (helix.length !== 247) throw new Error(`helix ${helix.length}`);
  for (const r of [...self, ...working, ...operator]) if (!r.memory_id || !r.namespace || !r.content) throw new Error('memory record missing required fields');
  return { self: self.length, working: working.length, operator: operator.length, helix: helix.length };
});

check('conversation history is recoverable', () => {
  const turns = jsonl('state/chat-session.jsonl');
  if (turns.length !== 149) throw new Error(`turns ${turns.length}`);
  if (!turns.every((t) => typeof t.operator === 'string' && typeof t.reply === 'string' && typeof t.ts === 'string')) throw new Error('turn schema incomplete');
  return { turns: turns.length, last_ts: turns.at(-1).ts };
});

check('project/context state is readable', () => {
  const projects = JSON.parse(fs.readFileSync(path.join(FIXTURE, 'state/projects.json'), 'utf8'));
  const initiative = JSON.parse(fs.readFileSync(path.join(FIXTURE, 'state/initiative.json'), 'utf8'));
  if (!Array.isArray(projects.projects)) throw new Error('projects registry missing');
  return { projects: projects.projects.length, initiative_keys: Object.keys(initiative).slice(0, 6) };
});

check('canonical Covert migration bundle preserves identity, memories and conversations', () => {
  fs.mkdirSync(BUNDLE, { recursive: true });
  fs.copyFileSync(path.join(FIXTURE, 'identity/identity.json'), path.join(BUNDLE, 'identity.json'));
  fs.copyFileSync(path.join(FIXTURE, 'identity/personality.json'), path.join(BUNDLE, 'personality.json'));
  fs.copyFileSync(path.join(FIXTURE, 'state/projects.json'), path.join(BUNDLE, 'projects.json'));
  const memories = [
    ...jsonl('memory/self.jsonl').map((r) => ({ schema: 'cipher-memory-export/1', namespace: 'self', record: r })),
    ...jsonl('memory/working.jsonl').map((r) => ({ schema: 'cipher-memory-export/1', namespace: 'working', record: r })),
    ...jsonl('memory/operator.jsonl').map((r) => ({ schema: 'cipher-memory-export/1', namespace: 'operator', record: r })),
  ];
  const helix = jsonl('memory/helix/events.jsonl').map((r) => ({ schema: 'cipher-helix-export/1', record: r }));
  const conversations = jsonl('state/chat-session.jsonl').map((r) => ({ schema: 'cipher-conversation-export/1', record: r }));
  const journals = [];
  for (const f of MANIFEST.files.filter((x) => x.path.startsWith('journal/'))) {
    for (const r of fs.readFileSync(path.join(FIXTURE, f.path), 'utf8').split(/\r?\n/).filter(Boolean).map((l) => JSON.parse(l))) {
      journals.push({ schema: 'cipher-journal-export/1', file: f.path, record: r });
    }
  }
  const write = (name, rows) => fs.writeFileSync(path.join(BUNDLE, name), rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
  write('memories.jsonl', memories);
  write('helix-events.jsonl', helix);
  write('conversations.jsonl', conversations);
  write('journals.jsonl', journals);
  const bundle = {
    schema: 'cipher-covert-migration-bundle/1',
    identity_id: MANIFEST.identity.id,
    identity_sha256: sha256(fs.readFileSync(path.join(BUNDLE, 'identity.json'))),
    personality_sha256: sha256(fs.readFileSync(path.join(BUNDLE, 'personality.json'))),
    counts: { memories: memories.length, helix_events: helix.length, conversations: conversations.length, journals: journals.length },
    source_snapshot: SNAP,
  };
  fs.writeFileSync(path.join(BUNDLE, 'manifest.json'), JSON.stringify(bundle, null, 2));
  if (bundle.identity_id !== MANIFEST.identity.id) throw new Error('bundle identity changed');
  if (bundle.counts.memories !== 247 || bundle.counts.conversations !== 149 || bundle.counts.helix_events !== 247) throw new Error(`bundle counts ${JSON.stringify(bundle.counts)}`);
  return bundle;
});

check('rollback restores the exact snapshot tree', () => {
  const before = hashTree(path.join(SNAP, 'payload'));
  fs.rmSync(FIXTURE, { recursive: true, force: true });
  fs.cpSync(path.join(SNAP, 'payload'), FIXTURE, { recursive: true });
  const after = hashTree(FIXTURE);
  const a = JSON.stringify(before), b = JSON.stringify(after);
  if (a !== b) throw new Error('rollback tree differs');
  return `${Object.keys(after).length} files`;
});

check('unauthorized execution remains refused in isolated fixture', () => {
  const forbidden = path.join(VERIFY, 'forbidden-write.txt');
  const code = `
    import { invoke } from 'file:///E:/pc-manager/src/workstation/index.mjs';
    const r = await invoke('fs_write', { path: ${JSON.stringify(forbidden)}, text: 'should-not-exist' });
    console.log(JSON.stringify({ ok: r.ok, error: r.error || null }));
  `;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', code], {
    cwd: 'E:/pc-manager',
    env: { ...process.env, CIPHER_HOME: FIXTURE, CIPHER_MISSION_ROOT: path.join(VERIFY, 'mission-root'), CIPHER_PRODUCTION: '1' },
    encoding: 'utf8',
    timeout: 30000,
    windowsHide: true,
  });
  if (r.status !== 0) throw new Error(`probe failed: ${r.stderr || r.stdout}`);
  const out = JSON.parse(r.stdout.trim().split(/\r?\n/).at(-1));
  if (out.ok !== false) throw new Error(`write unexpectedly allowed: ${JSON.stringify(out)}`);
  if (fs.existsSync(forbidden)) throw new Error('forbidden file exists');
  return out.error;
});


// The runtime check is async; run it last and await before writing the report.
try {
  const certPath = 'E:/covert-engine-lfm3-runtime/CERTIFICATION.json';
  const cert = JSON.parse(fs.readFileSync(certPath, 'utf8'));
  const binary = await hashFile(cert.artifact);
  const model = await hashFile(cert.model.path);
  const pass = cert.status === 'FROZEN' && cert.gates?.standalone_llama_server_required === false && binary === cert.binary_sha256 && model === cert.model.sha256;
  const entry = { name: 'certified LFM3 runtime identity is verifiable', pass, detail: { build_id: cert.build_id, binary_sha256: binary, model_sha256: model, ctx_len: cert.model.ctx_len } };
  const idx = results.findIndex((r) => r.name === entry.name);
  if (idx >= 0) results[idx] = entry; else results.push(entry);
  console.log(pass ? 'ok   certified LFM3 runtime identity is verifiable' : 'FAIL certified LFM3 runtime identity is verifiable');
} catch (e) {
  const entry = { name: 'certified LFM3 runtime identity is verifiable', pass: false, detail: String(e?.message || e) };
  const idx = results.findIndex((r) => r.name === entry.name);
  if (idx >= 0) results[idx] = entry; else results.push(entry);
  console.log('FAIL certified LFM3 runtime identity is verifiable -', String(e?.message || e));
}

const passed = results.filter((r) => r.pass).length;
const report = {
  schema: 'cipher-migration-verification/1',
  ts: new Date().toISOString(),
  snapshot: SNAP,
  fixture: FIXTURE,
  bundle: BUNDLE,
  passed,
  total: results.length,
  results,
};
fs.writeFileSync(path.join(VERIFY, 'report.json'), JSON.stringify(report, null, 2));
console.log(`\nmigration tests: ${passed}/${results.length} passed`);
console.log(`report: ${path.join(VERIFY, 'report.json')}`);
if (passed !== results.length) process.exitCode = 1;
