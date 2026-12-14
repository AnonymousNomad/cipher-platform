// CONTENT AND FILE SEARCH.
//
// WHY THIS EXISTS
// ---------------
// There was no way to search a codebase. `rg` is probed by the environment
// probe and then never invoked; `doc_find` only matches file NAMES. A model
// that cannot grep cannot work in a real repository - it re-reads files one at
// a time and burns its context to do it.
//
// This is pure JavaScript with no dependencies, because nothing is installed
// on this machine to do the job and the platform carries no third-party
// runtime. It is bounded on every axis: depth, file count, bytes read, and
// matches returned.
//
// WHAT IS SKIPPED, and why it is not a bug
// ----------------------------------------
// node_modules, .git, dist, build, out, target, bin, obj, vendor, .next,
// .cache, __pycache__, venv, .venv and friends are skipped by default.
// They are generated, enormous, and almost never what you are looking for.
// Pass include_generated:true when you want them.

import fs from 'node:fs';
import path from 'node:path';
import { resolveInside } from './fs.mjs';

const SKIP_DIRS = new Set([
  'node_modules', '.git', '.hg', '.svn', 'dist', 'build', 'out', 'target',
  'bin', 'obj', 'vendor', '.next', '.nuxt', '.cache', '.venv', 'venv',
  '__pycache__', '.pytest_cache', '.mypy_cache', '.tox', 'coverage',
  '.idea', '.vscode', '.gradle', 'Pods', 'DerivedData', '.turbo', '.parcel-cache',
]);
const MAX_FILE_BYTES = 1024 * 1024;
const MAX_FILES = 20000;
const MAX_BYTES_TOTAL = 128 * 1024 * 1024;
const MAX_DEPTH = 14;

function mkErr(code, extra = {}) {
  const e = new Error(code);
  e.code = code;
  Object.assign(e, extra);
  return e;
}

function isProbablyBinary(buf) {
  const n = Math.min(buf.length, 4096);
  for (let i = 0; i < n; i++) if (buf[i] === 0) return true;
  return false;
}

/**
 * Search file CONTENTS.
 * root: directory to search (defaults to the first allowed root)
 * pattern: the text to look for
 * regex: treat pattern as a regular expression
 * caseSensitive: default false
 * glob: optional simple filename filter, e.g. "*.js" or "*.{ts,tsx}"
 */
export function search({
  roots, root, pattern, regex = false, caseSensitive = false,
  maxResults = 200, maxFiles = MAX_FILES, include_generated = false,
  glob = null, fixedStrings = false,
} = {}) {
  if (typeof pattern !== 'string' || !pattern.length) throw mkErr('PATTERN_REQUIRED');
  const base = resolveInside(roots, root || roots[0]);
  const st = fs.statSync(base);
  if (!st.isDirectory()) throw mkErr('ROOT_MUST_BE_A_DIRECTORY', { root: base });

  let matcher;
  if (regex) {
    try {
      matcher = new RegExp(pattern, caseSensitive ? 'g' : 'gi');
    } catch (e) {
      throw mkErr('INVALID_REGEX', { pattern, detail: String(e?.message || e) });
    }
  } else {
    const needle = fixedStrings ? pattern : pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    matcher = new RegExp(needle, caseSensitive ? 'g' : 'gi');
  }

  const globRe = glob ? globToRegExp(glob) : null;
  const matches = [];
  const filesScanned = [];
  let filesSeen = 0;
  let bytesRead = 0;
  let truncated = false;

  const walk = (dir, depth) => {
    if (depth > MAX_DEPTH || filesSeen >= maxFiles || bytesRead >= MAX_BYTES_TOTAL) { truncated = true; return; }
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (filesSeen >= maxFiles || bytesRead >= MAX_BYTES_TOTAL) { truncated = true; return; }
      const full = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (!include_generated && SKIP_DIRS.has(e.name)) continue;
        if (e.name.startsWith('.') && !include_generated && e.name !== '.github') continue;
        walk(full, depth + 1);
        continue;
      }
      if (!e.isFile()) continue;
      if (globRe && !globRe.test(e.name)) continue;
      filesSeen += 1;
      let stt;
      try { stt = fs.statSync(full); } catch { continue; }
      if (stt.size > MAX_FILE_BYTES) { filesScanned.push({ path: full, skipped: 'TOO_LARGE' }); continue; }
      let buf;
      try { buf = fs.readFileSync(full); } catch { continue; }
      bytesRead += buf.length;
      if (isProbablyBinary(buf)) { filesScanned.push({ path: full, skipped: 'BINARY' }); continue; }
      const text = buf.toString('utf8');
      const lines = text.split('\n');
      let hit = false;
      for (let i = 0; i < lines.length; i++) {
        matcher.lastIndex = 0;
        if (!matcher.test(lines[i])) continue;
        hit = true;
        if (matches.length < maxResults) {
          matches.push({
            path: full,
            relative: path.relative(base, full),
            line: i + 1,
            text: lines[i].slice(0, 400),
          });
        } else { truncated = true; break; }
      }
      filesScanned.push({ path: full, hits: hit ? countHits(lines, matcher) : 0 });
      if (matches.length >= maxResults) { truncated = true; return; }
    }
  };

  walk(base, 0);
  return {
    ok: true,
    root: base,
    pattern,
    regex: Boolean(regex),
    matches,
    match_count: matches.length,
    files_scanned: filesSeen,
    files_with_hits: filesScanned.filter((f) => f.hits > 0).length,
    bytes_read: bytesRead,
    truncated,
    note: truncated ? 'results bounded; narrow the root or the pattern for the rest' : null,
  };
}

function countHits(lines, matcher) {
  let n = 0;
  for (const l of lines) { matcher.lastIndex = 0; if (matcher.test(l)) n++; }
  return n;
}

/** Find files by NAME. Complements content search. */
export function findFiles({ roots, root, pattern, maxResults = 200, include_generated = false } = {}) {
  if (typeof pattern !== 'string' || !pattern.length) throw mkErr('PATTERN_REQUIRED');
  const base = resolveInside(roots, root || roots[0]);
  const re = globToRegExp(pattern);
  const found = [];
  let filesSeen = 0;
  const walk = (dir, depth) => {
    if (depth > MAX_DEPTH || found.length >= maxResults) return;
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (found.length >= maxResults) return;
      if (e.isDirectory()) {
        if (!include_generated && SKIP_DIRS.has(e.name)) continue;
        if (e.name.startsWith('.') && !include_generated && e.name !== '.github') continue;
        walk(path.join(dir, e.name), depth + 1);
        continue;
      }
      filesSeen += 1;
      if (re.test(e.name)) {
        let size = 0;
        try { size = fs.statSync(path.join(dir, e.name)).size; } catch { /* ignore */ }
        found.push({ path: path.join(dir, e.name), relative: path.relative(base, path.join(dir, e.name)), bytes: size });
      }
    }
  };
  walk(base, 0);
  return { ok: true, root: base, pattern, matches: found, match_count: found.length, files_scanned: filesSeen };
}

/** "*.js" / "*.{ts,tsx}" / "src/**" -> RegExp */
export function globToRegExp(glob) {
  const g = String(glob);
  let out = '';
  let i = 0;
  while (i < g.length) {
    const c = g[i];
    if (c === '*' && g[i + 1] === '*') {
      out += '.*'; i += 2;
      if (g[i] === '/') { out += '/?'; i++; }
      continue;
    }
    if (c === '*') { out += '[^/]*'; i++; continue; }
    if (c === '?') { out += '[^/]'; i++; continue; }
    if (c === '{') {
      const close = g.indexOf('}', i);
      if (close !== -1) {
        const parts = g.slice(i + 1, close).split(',').map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
        out += '(' + parts.join('|') + ')';
        i = close + 1;
        continue;
      }
    }
    if ('.+^$()[]|'.includes(c)) { out += '\\' + c; i++; continue; }
    out += c; i++;
  }
  return new RegExp('^' + out + '$');
}
