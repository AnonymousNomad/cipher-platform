import fs from 'node:fs';
import path from 'node:path';

function stripBom(text) {
  // Operator-authored mesh/tooling JSON frequently carries a UTF-8 BOM
  // (PowerShell Out-File default). A leading U+FEFF makes JSON.parse throw,
  // which would read as "state unavailable" — strip it before parsing.
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

export function readJson(file, fallback) {
  try {
    return JSON.parse(stripBom(fs.readFileSync(file, 'utf8')));
  } catch {
    return fallback;
  }
}

export function writeJsonAtomic(file, obj) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2));
  fs.renameSync(tmp, file);
}

export function appendJsonl(file, obj) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.appendFileSync(file, `${JSON.stringify(obj)}\n`);
}

// A line that does not parse is no longer dropped in silence: readJsonlReport
// returns it so a caller can say what it could not read. readJsonl keeps its
// array contract for every existing caller.
export function readJsonlReport(file, limit = 0) {
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch {
    return { records: [], skipped: [], missing: true };
  }
  const lines = text.split('\n').filter(Boolean);
  const offset = limit > 0 ? Math.max(0, lines.length - limit) : 0;
  const slice = limit > 0 ? lines.slice(-limit) : lines;
  const records = [];
  const skipped = [];
  for (let i = 0; i < slice.length; i += 1) {
    const line = slice[i];
    try {
      records.push(JSON.parse(line));
    } catch {
      skipped.push({ index: offset + i, bytes: Buffer.byteLength(line, 'utf8') });
    }
  }
  return { records, skipped, missing: false };
}

export function readJsonl(file, limit = 0) {
  return readJsonlReport(file, limit).records;
}

export function exists(file) {
  try {
    fs.accessSync(file);
    return true;
  } catch {
    return false;
  }
}
