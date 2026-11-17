// PARALLEL CHUNKED DOWNLOAD.
//
// A single curl connection gave 712 KB/s for a 5.28 GiB file - about two
// hours, and the deep-reasoner tier cannot be certified until it lands.
// The HF CDN serves ranges, so the file is fetched in parallel chunks
// straight into the target at the right offsets.
//
//   node scripts/parallel-download.mjs <url> <target> [connections]
//
// RESUMABLE. The target's current length is treated as already downloaded
// (a plain curl -C - resume produces exactly that), and a sidecar progress
// file records the chunks that are done.
//
// STREAMED. Each chunk is written to its offset as it arrives, so the rate
// is measurable and a chunk's progress is never lost to a buffer.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const [, , url, target, connArg] = process.argv;
if (!url || !target) {
  console.log('usage: node scripts/parallel-download.mjs <url> <target> [connections]');
  process.exit(2);
}
const CONNECTIONS = Math.max(1, Number(connArg) || 4);
const CHUNK = 8 * 1024 * 1024;
const progressFile = target + '.chunks.json';

let fetched = 0;
const started = Date.now();
function log(msg) {
  const rate = fetched / 1024 / Math.max((Date.now() - started) / 1000, 0.001);
  console.log(`  ${new Date().toISOString().slice(11, 19)} ${msg}  [${(rate / 1024).toFixed(0)} KB/s avg]`);
}

/* ---- the server's answer about the file ---------------------------------- */
const head = await fetch(url, { method: 'HEAD', redirect: 'follow' });
if (!head.ok) { console.log(`  HEAD failed: ${head.status}`); process.exit(1); }
const total = Number(head.headers.get('content-length') || 0);
if (!total) { console.log('  the server did not report a content-length'); process.exit(1); }

/* ---- resume state -------------------------------------------------------- */
fs.mkdirSync(path.dirname(target), { recursive: true });
let have = 0;
try { have = fs.statSync(target).size; } catch { have = 0; }
if (have > total) {
  log(`the target is LARGER than the file (${have} > ${total}) - starting over`);
  fs.truncateSync(target, 0);
  have = 0;
}
let progress = { done: [] };
try { progress = JSON.parse(fs.readFileSync(progressFile, 'utf8')); } catch { /* fresh */ }
if (!Array.isArray(progress.done)) progress.done = [];

const chunks = [];
for (let start = have; start < total; start += CHUNK) {
  const end = Math.min(total - 1, start + CHUNK - 1);
  const id = Math.floor(start / CHUNK);
  if (progress.done.includes(id)) continue;
  chunks.push({ id, start, end });
}
log(`total ${(total / 1e9).toFixed(2)} GB | resuming at ${(have / 1e9).toFixed(2)} GB | ${chunks.length} chunk(s) | ${CONNECTIONS} connections`);

const fd = fs.openSync(target, 'r+');

async function fetchChunk(c) {
  for (let attempt = 1; attempt <= 8; attempt++) {
    try {
      const r = await fetch(url, {
        headers: { Range: `bytes=${c.start}-${c.end}` },
        redirect: 'follow',
        signal: AbortSignal.timeout(15 * 60 * 1000),
      });
      if (r.status !== 206 && r.status !== 200) throw new Error(`http ${r.status}`);
      const cr = r.headers.get('content-range');
      if (r.status === 206 && cr) {
        const m = /^bytes (\d+)-(\d+)\//.exec(cr);
        if (!m || Number(m[1]) !== c.start || Number(m[2]) !== c.end) {
          throw new Error(`the server answered a different range: ${cr}`);
        }
      }
      const expected = c.end - c.start + 1;
      let written = 0;
      let position = c.start;
      for await (const piece of r.body) {
        const buf = Buffer.isBuffer(piece) ? piece : Buffer.from(piece);
        fs.writeSync(fd, buf, 0, buf.length, position);
        position += buf.length;
        written += buf.length;
        fetched += buf.length;
      }
      if (written !== expected) throw new Error(`short read: ${written} of ${expected}`);
      progress.done.push(c.id);
      fs.writeFileSync(progressFile, JSON.stringify(progress));
      return written;
    } catch (e) {
      // The bytes already written for this chunk stay on disk and are
      // re-fetched next time; the chunk is only marked done when it is
      // COMPLETE, so a partial chunk is never mistaken for a finished one.
      fetched -= 0;
      if (attempt === 8) throw e;
      const wait = Math.min(30_000, 2000 * attempt);
      log(`chunk ${c.id} attempt ${attempt} failed (${String(e?.message || e).slice(0, 70)}) - retry in ${wait / 1000}s`);
      await new Promise((res) => setTimeout(res, wait));
    }
  }
  return 0;
}

let done = 0;
async function worker() {
  for (;;) {
    const c = chunks.shift();
    if (!c) return;
    await fetchChunk(c);
    done += 1;
    log(`chunk ${c.id} done (${done}/${done + chunks.length})`);
  }
}
await Promise.all(Array.from({ length: CONNECTIONS }, () => worker()));

fs.closeSync(fd);

const finalSize = fs.statSync(target).size;
if (finalSize !== total) { log(`INCOMPLETE: ${finalSize} of ${total} bytes`); process.exit(1); }
log(`complete: ${(finalSize / 1e9).toFixed(2)} GB`);

const h = crypto.createHash('sha256');
await new Promise((resolve, reject) => {
  const s = fs.createReadStream(target);
  s.on('data', (d) => h.update(d));
  s.on('end', resolve);
  s.on('error', reject);
});
log(`sha256 = ${h.digest('hex')}`);
try { fs.unlinkSync(progressFile); } catch { /* ignore */ }
