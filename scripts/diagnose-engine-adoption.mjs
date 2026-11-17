// A ONE-RUN diagnostic: why did the supervisor not re-adopt its engine?
// It copies the supervisor with one extra export and calls the internals.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const SRC = 'E:/pc-manager/src/engine/supervisor.mjs';
const COPY = 'E:/pc-manager/src/engine/__diag-supervisor.mjs';

const src = fs.readFileSync(SRC, 'utf8');
const patched = src.replace(
  'export function startSupervisor() {',
  `export function __diag() {
    const r = readOwnerRecord();
    let err = null, adopted = null;
    try { adopted = readoptRecordedEngine(); } catch (e) { err = String(e?.message || e); }
    return { record: r, adopted, err };
  }
export function startSupervisor() {`,
);
fs.writeFileSync(COPY, patched);
try {
  const m = await import(pathToFileURL(COPY).href);
  const d = m.__diag();
  console.log('  record  =', JSON.stringify(d.record));
  console.log('  adopted =', JSON.stringify(d.adopted));
  console.log('  error   =', d.err);
} finally {
  try { fs.unlinkSync(COPY); } catch { /* ignore */ }
}
