// RETIRED 2026-12-20 (D168/D175): deck-pane-honesty-contract.
//
// WHY: the contract read the OLD src/ui/app.js pane seams (whole-file ENOENT). The engine-card honesty law survives and IS covered by the passing chat-engine-card.test.mjs (UNREACHABLE); the broader pane-honesty law folds into the panel-honesty V1 item (D173).
//
// Engine-card honesty: covered (chat-engine-card). Broader pane honesty: V1 panel-honesty re-authoring item.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../', import.meta.url));
const read = (rel) => fs.readFileSync(path.join(REPO, rel), 'utf8');

test('RETIRED: the old subject is absent; the approved face stands', () => {
  assert.equal(fs.existsSync(path.join(REPO, 'src/ui/app.js')), false,
    'src/ui/app.js must not return without an owner decision');
  assert.ok(/UNREACHABLE/.test(read('tests/chat-engine-card.test.mjs')), 'the covering chat-engine-card contract must pin UNREACHABLE');
  // Control: the approved face exists.
  assert.ok(fs.existsSync(path.join(REPO, 'src/ui/desktop/index.html')));
});
