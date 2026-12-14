// One process's attempt to claim an idempotency key. Used by the cross-process
// race test: both children start at once and exactly one may win.

import { createIdempotencyLedger } from '../../src/harness/idempotency.mjs';

const dir = process.argv[2];
const key = process.argv[3];
const label = process.argv[4];

const ledger = createIdempotencyLedger({ dir });
const result = ledger.claim(key, { recordId: 'pending-1' });
process.stdout.write(JSON.stringify({ label, ok: result.ok, reason: result.reason, pid: process.pid }) + '\n');
