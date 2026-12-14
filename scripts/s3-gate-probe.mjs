// Child-process probe for the certified-gate tests.
//
// The gate resolves its endpoint, pinned build id and pinned binary hash from
// config/env at IMPORT time, so each case runs in its own process.
//
//   node scripts/s3-gate-probe.mjs

import { verifyCertifiedEngine } from '../src/engine/certified-gate.mjs';

const verdict = await verifyCertifiedEngine();
process.stdout.write(JSON.stringify(verdict));
