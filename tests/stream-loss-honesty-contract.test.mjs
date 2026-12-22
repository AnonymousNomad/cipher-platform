// RETIRED 2026-12-20 (D168/D171): the stream-loss honesty contract.
//
// WHY: the contract evaluated circuit/app.js + constellation/cipher-chat.js - both
// removed with the old face. The approved v6 face reads /api/events through a
// native EventSource lane (app.js). The old subjects are gone; the mechanism
// cannot evaluate them.
//
// FLAGGED GAP (D171): the stream-loss law (name the lost stream; never present a
// stale stream-derived reading as current; never claim the backend is still
// answering; say so if the stream cannot be re-opened) has NO contract on the
// shipped face, and the shipped lane's behavior differs from the old custom client
// (native EventSource auto-reconnects, which the old client did not). A new
// contract must pin the SHIPPED lane's behavior, not the old one. V1 item.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../', import.meta.url));
const read = (rel) => fs.readFileSync(path.join(REPO, rel), 'utf8');

test('RETIRED: the old stream-loss subjects are gone; the shipped lane is a native EventSource', () => {
  // The old subjects must stay absent.
  for (const f of ['src/ui/circuit/app.js', 'src/ui/constellation/cipher-chat.js']) {
    assert.equal(fs.existsSync(path.join(REPO, f)), false, f + ' must not return without an owner decision');
  }
  // The shipped face reads the event stream through a native EventSource lane.
  const app = read('src/ui/desktop/app.js');
  assert.ok(/new EventSource\('\/api\/events'\)/.test(app),
    'the shipped face must keep its /api/events lane');
  // Control: the face exists.
  assert.ok(fs.existsSync(path.join(REPO, 'src/ui/desktop/index.html')));
});
