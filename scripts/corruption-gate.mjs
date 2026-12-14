#!/usr/bin/env node
// corruption-gate.mjs -- repeatable wrapper around the canonical corruption gate.
//
// The canonical gate lives at C:\CipherProtect\gate\gate.mjs and is owned by
// the operator, not by this repository. This wrapper only fans it out over a
// list of files and writes one machine-readable report, so that "the gate was
// run" is a reproducible command rather than a claim in a chat message.
//
// Usage:
//   node scripts/corruption-gate.mjs --out <report.json> <file> [<file> ...]
//
// Exit 0 when every file is clean, 1 when any file is dirty, 2 on usage error.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const DEFAULT_GATE = 'C:\\CipherProtect\\gate\\gate.mjs';

const argv = process.argv.slice(2);
let out = null;
let gatePath = DEFAULT_GATE;
const files = [];

for (let i = 0; i < argv.length; i += 1) {
  const arg = argv[i];
  if (arg === '--out') {
    out = argv[i + 1] || null;
    i += 1;
  } else if (arg === '--gate') {
    gatePath = argv[i + 1] || DEFAULT_GATE;
    i += 1;
  } else if (arg.startsWith('--')) {
    console.error('unknown option: ' + arg);
    process.exit(2);
  } else {
    files.push(arg);
  }
}

if (!files.length) {
  console.error('usage: node scripts/corruption-gate.mjs [--out <report.json>] [--gate <gate.mjs>] <file> ...');
  process.exit(2);
}

if (!fs.existsSync(gatePath)) {
  console.error('gate not found: ' + gatePath);
  process.exit(2);
}

function kindFor(file) {
  const ext = path.extname(file).toLowerCase();
  if (ext === '.js' || ext === '.mjs' || ext === '.cjs') return 'js';
  if (ext === '.md') return 'md';
  return 'text';
}

const results = [];
for (const file of files) {
  const abs = path.resolve(file);
  if (!fs.existsSync(abs)) {
    results.push({ path: abs, clean: false, suspicious: 0, syntaxOk: false, error: 'FILE_MISSING' });
    continue;
  }
  const run = spawnSync(process.execPath, [gatePath, abs, '--kind', kindFor(abs)], { encoding: 'utf8' });
  let parsed = null;
  try {
    parsed = JSON.parse(run.stdout);
  } catch {
    parsed = null;
  }
  if (!parsed) {
    results.push({
      path: abs,
      clean: false,
      suspicious: 0,
      syntaxOk: false,
      error: 'GATE_OUTPUT_UNPARSEABLE',
      stderr: String(run.stderr || '').slice(-600),
    });
    continue;
  }
  results.push({
    path: parsed.file || abs,
    clean: parsed.clean === true,
    suspicious: Number(parsed.suspicious || 0),
    syntaxOk: parsed.syntax ? parsed.syntax.ok !== false : true,
    head: parsed.head || null,
    error: parsed.error || null,
  });
}

const dirty = results.filter((r) => !r.clean);
const report = {
  gate: gatePath,
  at: new Date().toISOString(),
  files: results.length,
  dirty: dirty.length,
  results,
};

const text = JSON.stringify(report, null, 2);
if (out) {
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  fs.writeFileSync(path.resolve(out), text + '\n', 'utf8');
}
console.log(text);
console.log('GATE ' + (dirty.length ? 'DIRTY ' + dirty.length + '/' + results.length : 'CLEAN ' + results.length + '/' + results.length));
process.exit(dirty.length ? 1 : 0);
