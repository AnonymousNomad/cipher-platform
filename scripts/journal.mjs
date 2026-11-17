// Append a journal entry to the project log (newest-first, under RUNNING LOG).
import fs from 'node:fs';

const FILE = 'E:/covert-engine/AGENT_NOTES.md';
const entry = process.argv[2];
if (!entry) { console.log('usage: node scripts/journal.mjs <entry-file>'); process.exit(2); }

const text = fs.readFileSync(entry, 'utf8').replace(/\r\n/g, '\n').replace(/\s+$/, '');
const raw = fs.readFileSync(FILE, 'utf8');
const lines = raw.split(/\r?\n/);
const at = lines.findIndex((l) => l.trim() === '## RUNNING LOG');
if (at < 0) { console.log('  FAIL: no RUNNING LOG section'); process.exit(1); }

// The log is newest-first: the entry goes directly under the heading, above
// whatever was there before.
const head = lines.slice(0, at + 1);
const tail = lines.slice(at + 1);
const out = [...head, '', ...text.split('\n'), '', ...tail].join('\n');
fs.writeFileSync(FILE, out);
console.log('  journal entry appended to ' + FILE);
