import { record } from '../src/evidence.mjs';
import { writeJournal } from '../src/journal.mjs';

const entry = record('milestone', {
  milestone: 'S2-authority-and-memory',
  authority: {
    policy: { 0: 'read', 1: 'action', 2: 'destructive' },
    destructive: ['adb_reboot', 'adb_uninstall'],
    wired: 'src/workstation/index.mjs invoke()',
    server: 'opBody() marks operator actions approval:true; routes GET /api/authority{,/grant,/revoke}',
    verdict: 'auth-test.mjs 12/12 PASS',
  },
  memory: {
    fields: 20,
    consolidation_states: ['none', 'candidate', 'review_needed', 'rejected', 'promoted'],
    features: ['memoryObject normalizer', 'isStale {stale,reason}', 'supersede (append-only tombstone)', 'allMemories fold', 'supersession-aware retrieve'],
    fix: 'allMemories() now folds tombstones so superseded records do not appear twice',
    verdict: 'mem-test.mjs 25/25 PASS',
  },
  suites: {
    'spin5.mjs': '14/14 PASS',
    'ui-test.mjs': '13/13 PASS',
    'auth-test.mjs': '12/12 PASS',
    'mem-test.mjs': '25/25 PASS',
  },
  note: 'Reads (class 0) pass without approval; model-originated actions (class 1/2) require explicit approval or a standing grant. Memory != authorization preserved.',
});

writeJournal('S2 done: Authority is wired into the capability invoke path and verified. Reads pass, model actions need approval or a standing grant, destructive ops refuse standing grants. Hardened the memory module (20-field directive object, supersession tombstones, staleness) and fixed a duplicate leak in allMemories. All suites green: auth 12/12, memory 25/25, spin5 14/14, ui 13/13.', { event: 'milestone', milestone: 'S2-authority-and-memory' });

console.log(JSON.stringify(entry, null, 2));
