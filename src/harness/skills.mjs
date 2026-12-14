// THE SKILL READ/AUTHOR PATH.
//
// A skill is a directory with SKILL.md carrying `name` and `description`
// frontmatter. That is the whole format, and it is deliberately small.
//
// THE RISK IS THE POINT. A skill's body is text that can direct tool calls and
// code execution. So this module:
//   - never executes anything from a skill - it returns TEXT, and the caller
//     decides what to do with text;
//   - records a digest of SKILL.md, so a review is bound to the bytes that were
//     reviewed;
//   - refuses to mark a skill usable until it has been reviewed, and invalidates
//     that review the moment the bytes change.
//
// An unreviewed skill is listed, never usable.

import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

export const SKILL_SCHEMA = 'cipher-skill/1';

function parseFrontmatter(text) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text);
  if (!match) return null;
  const fields = {};
  for (const line of match[1].split(/\r?\n/)) {
    const sep = line.indexOf(':');
    if (sep === -1) continue;
    const key = line.slice(0, sep).trim();
    const value = line.slice(sep + 1).trim();
    if (key) fields[key] = value;
  }
  // The blank line that conventionally follows the frontmatter is not content.
  return { fields, body: text.slice(match[0].length).replace(/^\r?\n+/, '') };
}

/** Read one skill directory. Never executes anything in it. */
export function readSkill(dir) {
  if (typeof dir !== 'string' || !dir) throw new Error('SKILL_DIR_REQUIRED');
  const file = path.join(dir, 'SKILL.md');
  if (!fs.existsSync(file)) return { ok: false, reason: 'SKILL_MD_MISSING', dir };

  const text = fs.readFileSync(file, 'utf8');
  const parsed = parseFrontmatter(text);
  if (!parsed) return { ok: false, reason: 'SKILL_FRONTMATTER_MISSING', dir };
  const name = parsed.fields.name;
  const description = parsed.fields.description;
  if (typeof name !== 'string' || !name) return { ok: false, reason: 'SKILL_NAME_MISSING', dir };
  if (typeof description !== 'string' || !description) return { ok: false, reason: 'SKILL_DESCRIPTION_MISSING', dir };

  return {
    ok: true,
    reason: null,
    schema: SKILL_SCHEMA,
    dir,
    file,
    name,
    description,
    // THE PROVENANCE. A review is bound to these bytes.
    sha256: createHash('sha256').update(text, 'utf8').digest('hex'),
    bytes: Buffer.byteLength(text, 'utf8'),
    // The body is DATA. Nothing in this module runs it.
    body: parsed.body,
  };
}

/** Read every skill directory under a root. */
export function listSkills(root) {
  if (typeof root !== 'string' || !root) throw new Error('SKILL_ROOT_REQUIRED');
  let entries = [];
  try { entries = fs.readdirSync(root, { withFileTypes: true }); } catch { entries = []; }
  const skills = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const read = readSkill(path.join(root, entry.name));
    if (read.ok) skills.push(read);
  }
  return skills;
}

/**
 * The review state of a skill. A review is bound to the digest it saw: if the
 * bytes changed, the review is void.
 */
export function reviewState(skill, { reviews = [] } = {}) {
  const review = reviews.find((r) => r && r.dir === skill.dir) || null;
  if (!review) return { usable: false, reason: 'SKILL_NOT_REVIEWED', review: null };
  if (review.sha256 !== skill.sha256) {
    return { usable: false, reason: 'SKILL_CHANGED_SINCE_REVIEW', review };
  }
  return { usable: true, reason: null, review };
}

/** Record a review. `by` is required: an anonymous review is not a review. */
export function reviewSkill(skill, { by, at = new Date().toISOString(), note = null } = {}) {
  if (!skill || skill.ok !== true) throw new Error('SKILL_REQUIRED');
  if (typeof by !== 'string' || !by.trim()) throw new Error('SKILL_REVIEWER_REQUIRED');
  return { dir: skill.dir, name: skill.name, sha256: skill.sha256, by, at, note };
}
