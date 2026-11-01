// Capture the backup verification as a MEASURED ARTEFACT.
//
// The operator's Decision 2 was about a specific defect in the verified
// backup. The numbers that describe it - 171 records for 169 unique paths,
// and the drill's refusal of the old manifest - are facts about files on
// disk, so they are captured here by RUNNING the drill and recording what it
// says. Nothing is transcribed.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const WS = 'C:\\MiniMaxData\\sessions\\mvs_b85dbe2b6ef64dff87a5a971d8d48b1a\\workspace';
const REPO = 'E:\\pc-manager';
const CLI = path.join(REPO, 'scripts', 'backup-restore.mjs');
const NODE = 'E:\\nodejs\\node-v26.4.0-win-x64\\node.exe';
const BACKUP_ROOT = 'C:\\CipherBackup';

function run(args) {
  try {
    const out = execFileSync(NODE, [CLI, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    return { exit: 0, json: JSON.parse(out) };
  } catch (e) {
    const out = String(e.stdout || '');
    let json = null;
    try { json = JSON.parse(out); } catch { /* the guard may have written plain text */ }
    return { exit: e.status ?? 1, json, stderr: String(e.stderr || '').slice(0, 400) };
  }
}

const dirs = fs.readdirSync(BACKUP_ROOT)
  .filter((n) => n.startsWith('cipher-backup-'))
  .sort();
const current = path.join(BACKUP_ROOT, dirs[dirs.length - 1]);
const previous = dirs.length > 1 ? path.join(BACKUP_ROOT, dirs[dirs.length - 2]) : null;

const drillCurrent = run(['drill', path.join(BACKUP_ROOT, '_drill-r3m'), current]);
const drillPrevious = previous ? run(['drill', path.join(BACKUP_ROOT, '_drill-r3m-old'), previous]) : null;

const currentManifest = JSON.parse(fs.readFileSync(path.join(current, 'manifest.json'), 'utf8'));
const previousManifest = previous ? JSON.parse(fs.readFileSync(path.join(previous, 'manifest.json'), 'utf8')) : null;

const artefact = {
  generated: new Date().toISOString(),
  what: 'R3m: the backup verification, measured by running the drill. The old backup is PRESERVED and its duplicate enumeration is now REFUSED by the drill.',
  tool: 'scripts/backup-restore.mjs',
  current_backup: {
    root: current,
    manifest_records: currentManifest.files.length,
    unique_paths: new Set(currentManifest.files.map((f) => f.path)).size,
    file_count_field: currentManifest.file_count,
    total_bytes: currentManifest.total_bytes,
    drill: drillCurrent.json,
    drill_exit: drillCurrent.exit,
  },
  previous_backup: previous ? {
    root: previous,
    manifest_records: previousManifest.files.length,
    unique_paths: new Set(previousManifest.files.map((f) => f.path)).size,
    file_count_field: previousManifest.file_count,
    total_bytes: previousManifest.total_bytes,
    drill: drillPrevious.json,
    drill_exit: drillPrevious.exit,
    preserved: true,
    note: 'PRESERVED, not deleted. The drill now REFUSES it: the manifest enumerates the same path more than once.',
  } : null,
  finding: {
    duplicate_enumeration_fixed:
      drillCurrent.json?.duplicate_paths?.length === 0
      && drillCurrent.json?.files_verified === drillCurrent.json?.unique_paths
      && drillCurrent.json?.restored_files_verified === drillCurrent.json?.unique_paths,
    restored_destination_is_hashed: drillCurrent.json?.restored_files_verified === drillCurrent.json?.unique_paths,
    old_manifest_is_refused: drillPrevious ? drillPrevious.exit !== 0 : null,
  },
};
const OUT = path.join(WS, 'r3m-backup-verification.json');
fs.writeFileSync(OUT, JSON.stringify(artefact, null, 2), 'utf8');
console.log('current :', artefact.current_backup.manifest_records, 'records /', artefact.current_backup.unique_paths, 'unique | drill verified =', drillCurrent.json?.verified);
console.log('previous:', previousManifest ? `${previousManifest.files.length} records / ${new Set(previousManifest.files.map((f) => f.path)).size} unique | drill refused = ${drillPrevious.exit !== 0}` : 'n/a');
console.log('written:', OUT);
