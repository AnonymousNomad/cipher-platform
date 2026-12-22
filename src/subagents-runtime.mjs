// THE PRODUCT WIRING FOR R1 - background subagents.
//
// One process-wide task service whose runner is the shipped resident turn with
// the role's tools and its own empty context. The durable store is under
// CIPHER_HOME/state/subagents, so a queued task survives a restart and a task
// that was RUNNING is recovered honestly as FAILED / SUBAGENT_INTERRUPTED.

import { homePath } from './home.mjs';
import { createSubagentService } from './harness/subagents.mjs';
import { createResidentSubagentRunner } from './harness/subagent-runner.mjs';
import { residentTurn } from './resident.mjs';
import { invoke, listCapabilities } from './workstation/index.mjs';

let singleton = null;

export function subagents() {
  if (singleton) return singleton;
  const runner = createResidentSubagentRunner({ residentTurn, invoke, listCapabilities });
  singleton = createSubagentService({
    dir: homePath('state', 'subagents'),
    concurrency: Number(process.env.CIPHER_SUBAGENT_CONCURRENCY) || 2,
    runner,
  });
  // A daemon that just started picks up QUEUED tasks that survived the restart.
  singleton.start();
  return singleton;
}
