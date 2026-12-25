// THE MODEL'S TERMINAL RUN RECORD - what the AGENT feed reads.
//
// Every terminal_execute run that reached a spawn is appended to
// CipherHome/state/terminal/runs.jsonl. The full output is written once to
// state/terminal/logs/run-<id>.log; the index holds the tail (TAIL_CHARS) so a
// route answer stays small. seq is a MONOTONIC counter stored in each record,
// never a line index: pruning keeps the kept records' seq values, so a client
// cursor stays valid across a prune. A torn line is skipped, never fatal.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { homePath } from '../../home.mjs';

export const TERMINAL_RUNS_SCHEMA = 'cipher-terminal-run/1';
export const MAX_RUN_LINES = 200;
export const TAIL_CHARS = 4096;

const dir = () => { const d = path.resolve(homePath('state', 'terminal')); fs.mkdirSync(path.join(d, 'logs'), { recursive: true }); return d; };
const file = () => path.join(dir(), 'runs.jsonl');
const readLines = () => { try { return fs.readFileSync(file(), 'utf8').split(/\r?\n/).filter(Boolean); } catch { return []; } };
const tail = (s, n) => (s.length <= n ? s : s.slice(s.length - n));

export function recordTerminalRun(entry = {}) {
  try {
    const d = dir();
    const id = 'run-' + Date.now().toString(36) + '-' + crypto.randomBytes(3).toString('hex');
    const out = String(entry.stdout ?? '');
    const err = String(entry.stderr ?? '');
    const combined = out + (err ? (out ? '\n' : '') + '--- stderr ---\n' + err : '');
    // A caller that already owns a full log (a background job) names it here;
    // otherwise the combined tail is written to a run log like before.
    let log = null;
    if (typeof entry.log === 'string' && entry.log) {
      log = entry.log;
    } else if (combined.length) {
      try { fs.writeFileSync(path.join(d, 'logs', id + '.log'), combined, 'utf8'); log = 'state/terminal/logs/' + id + '.log'; } catch { log = null; }
    }
    const lines = readLines();
    let lastStored = 0;
    try { lastStored = Number(JSON.parse(lines[lines.length - 1] || '{}').seq) || 0; } catch { lastStored = 0; }
    const run = {
      schema: TERMINAL_RUNS_SCHEMA, id, seq: lastStored + 1, at: new Date().toISOString(),
      argv: Array.isArray(entry.argv) ? entry.argv.map(String) : [],
      env: entry.env || null, cwd: entry.cwd || null, layer: entry.layer || 'host',
      code: typeof entry.code === 'number' ? entry.code : null,
      ms: typeof entry.ms === 'number' ? entry.ms : null,
      timed_out: entry.timed_out === true,
      error: entry.error ? String(entry.error) : null,
      out_bytes: typeof entry.out_bytes === 'number' ? entry.out_bytes : combined.length, out_tail: tail(combined, TAIL_CHARS), truncated: entry.truncated === true || combined.length > TAIL_CHARS, log,
    };
    lines.push(JSON.stringify(run));
    let keep = lines;
    if (lines.length > MAX_RUN_LINES) {
      keep = lines.slice(lines.length - Math.floor(MAX_RUN_LINES / 2));
      const kept = new Set(keep.map((l) => { try { return JSON.parse(l).id; } catch { return null; } }));
      for (const f of fs.readdirSync(path.join(d, 'logs'))) {
        const rid = f.replace(/\.log$/, '');
        if (!kept.has(rid)) { try { fs.unlinkSync(path.join(d, 'logs', f)); } catch { /* best effort */ } }
      }
    }
    fs.writeFileSync(file(), keep.join('\n') + '\n', 'utf8');
    return { id, seq: run.seq, run };
  } catch { return null; }
}

export function listTerminalRuns({ after = 0, limit = 50 } = {}) {
  const lines = readLines();
  const runs = [];
  let highest = 0;
  const max = Math.max(1, Math.min(200, Number(limit) || 50));
  for (const line of lines) {
    let r; try { r = JSON.parse(line); } catch { continue; /* a torn line is skipped, never fatal */ }
    if (!r || !r.id || typeof r.seq !== 'number') continue;
    if (r.seq > highest) highest = r.seq;
    if (r.seq > after && runs.length < max) runs.push(r);
  }
  return { schema: 'cipher-terminal-runs/1', runs, last_seq: runs.length ? runs[runs.length - 1].seq : highest };
}
