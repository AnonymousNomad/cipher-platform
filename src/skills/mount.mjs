// THE SKILL MOUNT - which roots Cipher reads, what a model may see, and the
// review gate between them.
//
// A skill is text that can direct tool calls, so the mount is deliberately
// narrow: it READS skill directories and never writes into another
// application's tree; it lists every skill it finds; and it hands a body to a
// model only when those exact bytes were reviewed by the operator.

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { CIPHER_HOME } from '../config.mjs';
import { listSkills, reviewState, reviewSkill } from '../harness/skills.mjs';

export const SKILL_MOUNT_SCHEMA = 'cipher-skill-mount/1';

const CONFIG_FILE = () => path.join(CIPHER_HOME, 'skills.json');
const REVIEW_FILE = () => path.join(CIPHER_HOME, 'state', 'skill-reviews.json');

// The roots a fresh install looks at. Every entry is read-only.
export function candidateRoots() {
  const home = os.homedir();
  return [
    { id: 'cipher', label: 'Cipher home', path: path.join(CIPHER_HOME, 'skills') },
    { id: 'agents', label: 'Global agent skills', path: path.join(home, '.agents', 'skills') },
    { id: 'minimax', label: 'MiniMax Code skills', path: 'C:\\MiniMaxData\\skills' },
    { id: 'zcode', label: 'Z Code skills', path: path.join(home, '.zcode', 'skills') },
    { id: 'opencode', label: 'OpenCode skills', path: path.join(home, '.config', 'opencode', 'skills') },
  ];
}

// The roots actually mounted: the operator's skills.json when it exists,
// otherwise the candidates that are real directories on this machine.
export function configuredRoots() {
  let configured = null;
  try {
    const raw = JSON.parse(fs.readFileSync(CONFIG_FILE(), 'utf8'));
    if (raw && Array.isArray(raw.roots)) configured = raw.roots;
  } catch { configured = null; }
  const roots = (configured || candidateRoots())
    .map((r) => ({ id: String(r.id || r.path), label: String(r.label || r.path), path: String(r.path || '') }))
    .filter((r) => r.path);
  return roots.filter((r) => { try { return fs.statSync(r.path).isDirectory(); } catch { return false; } });
}

export function readReviews() {
  try {
    const raw = JSON.parse(fs.readFileSync(REVIEW_FILE(), 'utf8'));
    return raw && Array.isArray(raw.reviews) ? raw.reviews : [];
  } catch { return []; }
}

function writeReviews(reviews) {
  fs.mkdirSync(path.dirname(REVIEW_FILE()), { recursive: true });
  const tmp = REVIEW_FILE() + '.tmp-' + process.pid;
  fs.writeFileSync(tmp, JSON.stringify({ schema: SKILL_MOUNT_SCHEMA, reviews }, null, 2) + '\n', 'utf8');
  fs.renameSync(tmp, REVIEW_FILE());
}

// Every skill the mount can see, with its review state. Bodies are NOT here.
export function listMountedSkills({ query = null, includeUnreviewed = true } = {}) {
  const reviews = readReviews();
  const wanted = String(query || '').trim().toLowerCase();
  const out = [];
  const seen = new Set();
  for (const root of configuredRoots()) {
    for (const skill of listSkills(root.path)) {
      if (seen.has(skill.dir)) continue;
      seen.add(skill.dir);
      const state = reviewState(skill, { reviews });
      if (!includeUnreviewed && !state.usable) continue;
      if (wanted) {
        const hay = (skill.name + ' ' + skill.description).toLowerCase();
        if (!hay.includes(wanted)) continue;
      }
      out.push({
        name: skill.name,
        description: skill.description,
        root: root.id,
        root_label: root.label,
        dir: skill.dir,
        sha256: skill.sha256,
        bytes: skill.bytes,
        usable: state.usable,
        reason: state.reason,
        reviewed_by: state.review ? state.review.by : null,
        reviewed_at: state.review ? state.review.at : null,
      });
    }
  }
  out.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  return out;
}

// THE MODEL-FACING SEARCH. Only reviewed skills are ever offered.
export function searchSkills(args = {}) {
  const query = String(args.query || args.q || '').trim();
  const limit = Math.max(1, Math.min(50, Number(args.limit) || 12));
  const all = listMountedSkills({ query, includeUnreviewed: false });
  return {
    ok: true,
    name: 'skill_search',
    query,
    count: all.length,
    skills: all.slice(0, limit).map((s) => ({ name: s.name, description: s.description, root: s.root, reviewed_by: s.reviewed_by })),
    note: all.length > limit ? 'more matches exist; narrow the query' : null,
  };
}

// THE MODEL-FACING READ. A body is returned only for reviewed bytes.
export function readMountedSkill(args = {}) {
  const name = String(args.name || '').trim();
  if (!name) return { ok: false, name: 'skill_read', error: 'SKILL_NAME_REQUIRED' };
  const reviews = readReviews();
  for (const root of configuredRoots()) {
    for (const skill of listSkills(root.path)) {
      if (skill.name !== name) continue;
      const state = reviewState(skill, { reviews });
      if (!state.usable) {
        return { ok: false, name: 'skill_read', error: state.reason, skill: name, dir: skill.dir, detail: 'an unreviewed skill is listed, never readable' };
      }
      return {
        ok: true,
        name: 'skill_read',
        skill: skill.name,
        description: skill.description,
        root: root.id,
        dir: skill.dir,
        sha256: skill.sha256,
        reviewed_by: state.review.by,
        reviewed_at: state.review.at,
        body: skill.body,
      };
    }
  }
  return { ok: false, name: 'skill_read', error: 'SKILL_NOT_FOUND', skill: name };
}

// THE OPERATOR'S REVIEW. One skill by name, or a whole root by id.
export function reviewMountedSkill({ name = null, root = null, by = 'operator', note = null } = {}) {
  const reviews = readReviews();
  const added = [];
  for (const r of configuredRoots()) {
    if (root && r.id !== root) continue;
    for (const skill of listSkills(r.path)) {
      if (name && skill.name !== name) continue;
      const record = reviewSkill(skill, { by, note });
      const at = reviews.findIndex((x) => x && x.dir === record.dir);
      if (at >= 0) reviews[at] = record; else reviews.push(record);
      added.push({ name: record.name, dir: record.dir, sha256: record.sha256 });
    }
  }
  if (!added.length) return { ok: false, error: 'SKILL_NOT_FOUND', name, root };
  writeReviews(reviews);
  return { ok: true, reviewed: added.length, skills: added };
}
