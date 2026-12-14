// ADOPT A PROJECT - the operator's way to give Cipher working access to a repo.
//
// Two things must be true before Cipher can read a project's CONTENT:
//   1. the project must be REGISTERED (name -> path), and
//   2. the actor must be its ACTIVE owner in the Worker Mesh.
//
// THE LAW OF THIS TOOL: it NEVER writes a file it could not read. An earlier
// version fell back to an empty object when the read failed and wrote that
// over the live mesh state, destroying 31 assignment records. Now an
// unreadable state file is a refusal, not a default.
import fs from 'node:fs';
import path from 'node:path';
import { assertSafeCipherHome } from '../src/home-guard.mjs';

const HARNESS = process.env.WORKER_HARNESS_ROOT || 'E:\\NomadicLabs\\WorkerHarness';
const TEAM_STATE = path.join(HARNESS, 'mesh', 'team-state.json');
// This script never imports src/config.mjs, so it checks the home itself
// before it can write a registry into a directory Cipher does not own.
const HOME = assertSafeCipherHome(process.env.CIPHER_HOME || 'E:\\CipherHome', 'the local project registry');
const LOCAL_REGISTRY = path.join(HOME, 'state', 'projects.json');

const argv = process.argv.slice(2);
const target = argv[0];
const flag = (n, d) => (argv.includes(n) ? argv[argv.indexOf(n) + 1] : d);
const owner = flag('--owner', 'cipher');
const status = flag('--status', 'ACTIVE');
const mission = flag('--mission', 'OPERATOR ADOPTION: Cipher may read, organise and build this project under the normal authority, admission and evidence gates.');
if (!target) {
  console.error('usage: node scripts/adopt-project.mjs <path> [--owner cipher] [--status ACTIVE] [--mission "..."]');
  process.exit(2);
}
const abs = path.resolve(target);
if (!fs.existsSync(abs)) { console.error('not found: ' + abs); process.exit(2); }
const name = path.basename(abs).toLowerCase();

function readJsonStrict(file) {
  const raw = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
  return JSON.parse(raw);   // throws on purpose: never fall back to an empty state
}
function backup(file) {
  const b = `${file}.pre-adopt-${Date.now()}.bak`;
  try { fs.copyFileSync(file, b); return b; } catch { return null; }
}

const ts = readJsonStrict(TEAM_STATE);           // refuses rather than clobbers
const backedUp = backup(TEAM_STATE);
ts.assignments = Array.isArray(ts.assignments) ? ts.assignments : [];
const now = new Date().toISOString();
const record = { project: name, owner, status, mission, source: 'operator-adopt-' + Date.now(), updatedAt: now };
const found = ts.assignments.find((a) => String(a.project || '').toLowerCase() === name);
if (found) Object.assign(found, record); else ts.assignments.push(record);
ts.updatedAt = now;
fs.writeFileSync(TEAM_STATE, JSON.stringify(ts, null, 2), 'utf8');

const local = readJsonStrict(LOCAL_REGISTRY);
local.projects = Array.isArray(local.projects) ? local.projects : [];
const known = local.projects.some((p) => (typeof p === 'string' ? p : (p && p.path) || '').toLowerCase() === abs.toLowerCase());
if (!known) { local.projects.push(abs); fs.writeFileSync(LOCAL_REGISTRY, JSON.stringify(local, null, 2), 'utf8'); }

console.log(JSON.stringify({
  ok: true, project: name, path: abs, owner, status,
  registry_entry_added: !known, registry_entries: local.projects.length,
  mesh_assignments: ts.assignments.length, backup: backedUp,
}, null, 2));