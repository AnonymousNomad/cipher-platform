// THE PRODUCTION OWN COMPUTER - the one place that decides what the harness may
// see and write on this machine.
//
// WHY THIS FILE EXISTS
// --------------------
// MEASURED 2026-12-05: the seam could bind an own computer, the write path was
// proven, the approval surface worked - and no production service bound one. An
// approved file_write therefore answered FILE_WRITE_NO_BUS, and a mission's
// context carried only the session.
//
// THE SCOPE IS ONE OPERATOR-CONFIGURED PROJECT, AND NOTHING ELSE.
//   * The earlier plan was projectRoots(). MEASURED: on this machine that is 31
//     roots, every one a discovery-scan entry (status DISCOVERED_UNASSIGNED)
//     owned by six different workers, and the first root is arbitrary. Declaring
//     that as the harness scope would tell a model its workspace is a project it
//     may not even read, while the write path's containment would accept all 31.
//   * The seam's own-computer shape is one root and one repo, so a single project
//     is also the only scope it can DECLARE honestly.
//   * So the scope comes from CIPHER_HARNESS_PROJECT, read when this factory is
//     called. Unset, blank, relative, or inside the operator exclusion means NO
//     own computer at all: the seam then stays exactly as it was and an approved
//     write refuses by name. Nothing is guessed and no first root is invented.
//
// OWNERSHIP IS NOT DECIDED HERE. Every read and every write goes through the
// workstation bus, so the Assignment gate, the Authority gate and the receipt
// ledger all still apply, live, per call. This module declares a scope; the
// gates decide whether the actor may act in it.
//
// THE CHECKPOINT ROOT IS CIPHER'S OWN STATE. The write path needs it to exist
// before the first checkpoint - the bus resolves a root's real path before it
// writes - so the factory creates it: under Cipher home, never inside a project,
// and never inside the operator exclusion.

import fs from 'node:fs';
import path from 'node:path';
import { CIPHER_HOME } from '../config.mjs';
import { isExcludedPath } from '../workstation/v0/assignment.mjs';
import * as workstation from '../workstation/index.mjs';

export const PRODUCTION_OWN_COMPUTER_SCHEMA = 'cipher-harness-production-own-computer/1';
export const PRODUCTION_OWN_COMPUTER_ENV = 'CIPHER_HARNESS_PROJECT';

export function createProductionOwnComputer() {
  const configured = String(process.env[PRODUCTION_OWN_COMPUTER_ENV] || '').trim();
  if (!configured) return null;
  if (!path.isAbsolute(configured)) return null;
  const root = path.resolve(configured);
  if (isExcludedPath(root)) return null;
  const checkpointRoot = path.join(CIPHER_HOME, 'state', 'write-checkpoints');
  if (isExcludedPath(checkpointRoot)) return null;
  fs.mkdirSync(checkpointRoot, { recursive: true });
  return {
    schema: PRODUCTION_OWN_COMPUTER_SCHEMA,
    bus: {
      invoke: (name, args) => workstation.invoke(name, args),
      invokeOperatorApproved: (name, args) => workstation.invokeOperatorApproved(name, args),
    },
    root,
    roots: [root],
    repo: root,
    paths: [],
    namedFiles: [],
    checkpointRoot,
  };
}
