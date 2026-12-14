// THE MISSION JOURNAL.
//
// A mission interrupted at any step must resume from its last checkpoint with
// ZERO LOST RECEIPTS. Two ways to lose one, and this closes both:
//
//   - a receipt written but not durable. Every append is synchronous, so a
//     killed process loses nothing that it claimed.
//   - a step re-run after a resume, producing a second receipt for work already
//     done. A step whose receipt exists is NEVER run again.
//
// The journal is append-only JSONL: one receipt per completed step, in order.
// It is the source of truth for what has been done - not a cache, not a
// summary. A resume reads it and continues from the first step that has no
// receipt.

import fs from 'node:fs';
import path from 'node:path';

export const MISSION_JOURNAL_SCHEMA = 'cipher-harness-mission-journal/1';

export function createMissionJournal({ dir, missionId }) {
  if (typeof dir !== 'string' || !dir) throw new Error('MISSION_DIR_REQUIRED');
  if (typeof missionId !== 'string' || !missionId) throw new Error('MISSION_ID_REQUIRED');
  const file = path.join(dir, `mission-${missionId}.jsonl`);

  function read() {
    try {
      return fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean).map((line) => {
        try { return JSON.parse(line); } catch { return { unparsed: true, raw: line }; }
      });
    } catch {
      return [];
    }
  }

  return {
    file,
    read,
    /** Append one receipt. Synchronous on purpose: a claim must be durable. */
    append(receipt) {
      fs.mkdirSync(dir, { recursive: true });
      fs.appendFileSync(file, JSON.stringify(receipt) + '\n', 'utf8');
      return receipt;
    },
    completedSteps() {
      return new Set(read().filter((r) => r && typeof r.step === 'string').map((r) => r.step));
    },
    /** The receipt for one step, or null. A resume asks this before it acts. */
    find(step) {
      return read().find((r) => r && r.step === step) || null;
    },
  };
}

/**
 * Run a mission, or resume one.
 *
 * `steps` is `[{ id, run }]`. A step whose receipt already exists is skipped;
 * everything else runs and is receipted. `dieAfterStep` exists for the
 * interruption test: the process stops abruptly after that step's receipt.
 */
export function runMission({ journal, missionId, steps, dieAfterStep = null, now = () => new Date().toISOString() }) {
  if (!Array.isArray(steps) || steps.length === 0) throw new Error('MISSION_STEPS_REQUIRED');
  const done = journal.completedSteps();
  const ran = [];
  const skipped = [];

  for (const step of steps) {
    if (done.has(step.id)) {
      skipped.push(step.id);
      continue;
    }
    const result = typeof step.run === 'function' ? step.run() : null;
    journal.append({
      schema: MISSION_JOURNAL_SCHEMA,
      mission: missionId,
      step: step.id,
      at: now(),
      result,
    });
    ran.push(step.id);
    if (dieAfterStep !== null && dieAfterStep === step.id) {
      return { interrupted: true, ran, skipped };
    }
  }
  return { interrupted: false, ran, skipped };
}
