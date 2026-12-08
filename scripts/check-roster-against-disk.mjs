// Which models does the roster claim, and which are actually on disk?
// Read-only: it stats files, it never loads a model.
import fs from 'node:fs';
import { MODEL_REGISTRY } from 'file:///E:/pc-manager/src/models/registry.mjs';

const rows = [];
for (const record of MODEL_REGISTRY) {
  const file = typeof record.file === 'string' ? record.file : null;
  if (!file) { rows.push({ id: record.id, file: null, state: 'NO_FILE_NAMED' }); continue; }
  let exists = false;
  let bytes = null;
  try { const st = fs.statSync(file); exists = true; bytes = st.size; } catch { exists = false; }
  const claimed = Number.isFinite(record.bytes) ? record.bytes : null;
  rows.push({
    id: record.id,
    file,
    exists,
    bytes_on_disk: bytes,
    bytes_claimed: claimed,
    state: !exists ? 'MISSING_ON_DISK' : (claimed !== null && claimed !== bytes ? 'SIZE_MISMATCH' : 'PRESENT'),
  });
}
console.log(JSON.stringify(rows, null, 2));
