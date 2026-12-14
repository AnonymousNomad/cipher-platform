// One process's attempt at a mission. It stops abruptly after the named step,
// so the parent can prove that a resume loses nothing and repeats nothing.

import { createMissionJournal, runMission } from '../../src/harness/mission-journal.mjs';

const dir = process.argv[2];
const missionId = process.argv[3];
const dieAfterStep = process.argv[4] && process.argv[4] !== 'none' ? process.argv[4] : null;

const journal = createMissionJournal({ dir, missionId });
const steps = ['step-1', 'step-2', 'step-3', 'step-4'].map((id) => ({
  id,
  run: () => 'did ' + id,
}));

const result = runMission({ journal, missionId, steps, dieAfterStep });
process.stdout.write(JSON.stringify(result) + '\n');
// An abrupt exit: nothing pending may be relied on to finish.
process.exit(0);
