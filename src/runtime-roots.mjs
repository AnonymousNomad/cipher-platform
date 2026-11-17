// THE ROOTS - one source of truth for where Cipher may read and write.
//
// THE DEFECT THIS FIXES
// =====================
// MEASURED (2026-11-17, live resident): the prompt told the model its write
// roots were (E:\\CipherHome, E:\\black-vector) while the RUNTIME actually
// permitted (E:\\CipherHome, C:\\CipherMissions). The two sets did not
// match.
//
// The consequence was direct and repeatable:
//   - the model REFUSED legal work ("I cannot create a file at
//     C:\\CipherMissions\\... because that path is outside the authorized
//     Cipher Home directory"),
//   - and it was TOLD a root it could not actually use.
//
// A model that is told the wrong scope will do the wrong thing, and no
// amount of prompting fixes a fact the runtime is contradicting. The scope
// the model is SHOWN and the scope the runtime ENFORCES must be the same
// list, produced by the same code.
//
// THE LAW
// =======
// The roots are a RUNTIME FACT. They are not derived from what the operator
// happens to have open, and they never change because a project was
// discovered. A project root is only writable when the assignment gate
// says that project is ACTIVE and owned by the acting worker - and that is
// reported separately, because it is a DIFFERENT kind of permission.
//
// Cipher owns TWO areas:
//   - CIPHER_HOME          the durable home: identity, memory, documents
//   - CIPHER_MISSION_ROOT  the mission workspace: run scopes and goals
//
// A third area - an operator's own project - is reachable only through the
// assignment gate, never by being listed as a root.

import { CIPHER_HOME, CIPHER_MISSION_ROOT } from './config.mjs';

/** The roots Cipher may WRITE in, always. */
export function runtimeWriteRoots() {
  const roots = [CIPHER_HOME];
  if (CIPHER_MISSION_ROOT) roots.push(CIPHER_MISSION_ROOT);
  return roots;
}

/** The roots Cipher may READ in, always. */
export function runtimeReadRoots() {
  const roots = [CIPHER_HOME];
  if (CIPHER_MISSION_ROOT) roots.push(CIPHER_MISSION_ROOT);
  return roots;
}

/**
 * The roots to SHOW the model, and how to describe them.
 *
 * `projectRoots` are the assignment-approved project roots for the acting
 * worker. They are reported as a separate, clearly-labelled set because a
 * project root is gated by OWNERSHIP, not by being a root.
 */
export function visibleRoots(projectRoots = []) {
  const own = runtimeWriteRoots();
  const projects = (projectRoots || []).filter(Boolean);
  return {
    own,
    projects,
    // One flat list for the prompt. A model that has to reconcile two lists
    // will reconcile them wrongly.
    all: [...own, ...projects],
    ownLine: `WRITE ROOTS (yours): ${own.join(', ')}`,
    projectLine: projects.length
      ? `PROJECT ROOTS (assignment-approved only): ${projects.join(', ')}`
      : null,
  };
}
