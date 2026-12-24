// STANDARD OPERATING PROCEDURES - operator-authored guidance, loaded on demand
// by context.
//
// A procedure is a Markdown file under CIPHER_HOME/sops/ whose frontmatter
// says WHEN it applies:
//
//   ---
//   id: verify-before-commit
//   title: Verify before you commit
//   when:
//     task_class: [code, files]
//     tools: [git_commit, git_push]
//     keywords: [commit, push, ship]
//   ---
//   Run the tests and read the gate log before you commit. If the gate is red,
//   fix the cause; never push with --no-verify unless the operator said so.
//
// The matcher is deterministic and costs no model call: a procedure loads when
// the request's task class is listed, or one of its tools is in the selection
// set, or one of its keywords appears in the message. A procedure is TEXT: it
// can never widen authority, grant a capability or change a gate. A procedure
// with an empty `when` applies to nothing and never loads.

import fs from 'node:fs';
import path from 'node:path';
import { homePath } from '../home.mjs';

export const SOP_STATE_SCHEMA = 'cipher-sop-state/1';
export const MAX_SOP_BYTES = 65536;
export const MAX_SOPS_PER_TURN = 3;
export const MAX_BODY_CHARS = 1500;
export const MAX_TOTAL_CHARS = 4000;

export function sopsDir() { return homePath('sops'); }

function stripQuotes(value) {
  return String(value).trim().replace(/^["']|["']$/g, '');
}

function parseList(value) {
  const inner = String(value).trim();
  const body = inner.startsWith('[') && inner.endsWith(']') ? inner.slice(1, -1) : inner;
  return body.split(',').map((s) => stripQuotes(s)).filter(Boolean);
}

export function parseSop(text, file = '') {
  const raw = String(text == null ? '' : text);
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) return { ok: false, reason: 'NO_FRONTMATTER' };
  const meta = {};
  let section = null;
  let nestedKey = null;
  for (const rawLine of match[1].split(/\r?\n/)) {
    const line = rawLine.replace(/\s+$/, '');
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const top = line.match(/^([A-Za-z_][A-Za-z0-9_]*):\s*(.*)$/);
    if (top) {
      const [, key, value] = top;
      nestedKey = null;
      if (value === '') { section = key; meta[key] = {}; }
      else { section = null; meta[key] = stripQuotes(value); }
      continue;
    }
    if (!section) continue;
    const nested = line.match(/^\s+([A-Za-z_][A-Za-z0-9_]*):\s*(.*)$/);
    if (nested) {
      const [, key, value] = nested;
      if (!meta[section] || Array.isArray(meta[section])) meta[section] = {};
      if (value.trim() === '') { meta[section][key] = []; nestedKey = key; }
      else {
        meta[section][key] = value.trim().startsWith('[') ? parseList(value) : stripQuotes(value);
        nestedKey = null;
      }
      continue;
    }
    const item = line.match(/^\s*-\s*(.+)$/);
    if (item) {
      // A list item belongs to the key just opened inside the section, or to
      // the section itself when it is a top-level list.
      if (nestedKey && meta[section] && Array.isArray(meta[section][nestedKey])) {
        meta[section][nestedKey].push(stripQuotes(item[1]));
      } else {
        if (!Array.isArray(meta[section])) meta[section] = [];
        meta[section].push(stripQuotes(item[1]));
      }
    }
  }
  const id = typeof meta.id === 'string' && meta.id.trim() ? meta.id.trim() : path.basename(String(file), '.md');
  const title = typeof meta.title === 'string' && meta.title.trim() ? meta.title.trim() : id;
  const when = meta.when && typeof meta.when === 'object' && !Array.isArray(meta.when) ? meta.when : {};
  const list = (value) => {
    if (Array.isArray(value)) return value.map((v) => String(v).trim()).filter(Boolean);
    if (typeof value === 'string' && value.trim()) return [value.trim()];
    return [];
  };
  const body = match[2].trim();
  if (!body) return { ok: false, reason: 'EMPTY_BODY' };
  return {
    ok: true,
    sop: {
      id,
      title,
      file: String(file),
      when: { task_class: list(when.task_class), tools: list(when.tools), keywords: list(when.keywords) },
      body,
    },
  };
}

export function readSops({ dir = null } = {}) {
  const root = dir || sopsDir();
  const out = { sops: [], skipped: [] };
  let entries = [];
  try { entries = fs.readdirSync(root, { withFileTypes: true }); } catch { return out; }
  const files = entries.filter((e) => e.isFile() && /\.md$/i.test(e.name)).map((e) => e.name).sort();
  for (const name of files) {
    const file = path.join(root, name);
    let text = '';
    try {
      if (fs.statSync(file).size > MAX_SOP_BYTES) { out.skipped.push({ file: name, reason: 'SOP_TOO_LARGE' }); continue; }
      text = fs.readFileSync(file, 'utf8');
    } catch {
      out.skipped.push({ file: name, reason: 'SOP_UNREADABLE' });
      continue;
    }
    const parsed = parseSop(text, name);
    if (!parsed.ok) { out.skipped.push({ file: name, reason: parsed.reason }); continue; }
    out.sops.push(parsed.sop);
  }
  return out;
}

// A tool match is the most specific signal, then a keyword, then the task
// class; ties fall back to the id so the order never depends on the disk.
export function matchSops(sops, { taskClass = '', toolNames = [], message = '', limit = MAX_SOPS_PER_TURN } = {}) {
  const list = Array.isArray(sops) ? sops : [];
  const tools = new Set((Array.isArray(toolNames) ? toolNames : []).map((t) => String(t)));
  const text = String(message || '').toLowerCase();
  const scored = [];
  for (const sop of list) {
    const when = sop && sop.when ? sop.when : {};
    const byTool = (when.tools || []).some((t) => tools.has(String(t)));
    const byKeyword = (when.keywords || []).some((k) => k && text.includes(String(k).toLowerCase()));
    const byClass = (when.task_class || []).map((c) => String(c).toLowerCase()).includes(String(taskClass).toLowerCase());
    if (!byTool && !byKeyword && !byClass) continue;
    scored.push({ sop, score: (byTool ? 4 : 0) + (byKeyword ? 2 : 0) + (byClass ? 1 : 0) });
  }
  scored.sort((a, b) => b.score - a.score || String(a.sop.id).localeCompare(String(b.sop.id)));
  return scored.slice(0, Math.max(0, Number(limit) || 0)).map((entry) => entry.sop);
}

export function renderSops(sops, { maxBody = MAX_BODY_CHARS, maxTotal = MAX_TOTAL_CHARS } = {}) {
  const list = Array.isArray(sops) ? sops : [];
  if (!list.length) return '';
  const out = [
    '### STANDARD OPERATING PROCEDURES (binding for this task)',
    'These are the operator\'s own procedures for a task like this. Follow them. They never widen what you may execute.',
  ];
  let total = 0;
  for (const sop of list) {
    const block = '- ' + sop.title + ' (' + sop.id + '): ' + String(sop.body || '').slice(0, maxBody);
    if (total + block.length > maxTotal) break;
    out.push(block);
    total += block.length;
  }
  return out.join('\n');
}

// What a route shows: identity and trigger only, never the body.
export function sopState({ dir = null } = {}) {
  const root = dir || sopsDir();
  const read = readSops({ dir: root });
  return {
    schema: SOP_STATE_SCHEMA,
    dir: root,
    count: read.sops.length,
    sops: read.sops.map((s) => ({ id: s.id, title: s.title, file: s.file, when: s.when, chars: s.body.length })),
    skipped: read.skipped,
    note: 'A procedure is a Markdown file in this folder whose frontmatter says when it applies (task_class, tools, keywords). It loads automatically into the prompt when the context matches; it is guidance text and can never widen authority.',
  };
}
