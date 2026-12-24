// THE PRODUCT WIRING FOR R1 - background subagents.
//
// One process-wide task service whose runner is the shipped resident turn with
// the role's tools and its own empty context. The durable store is under
// CIPHER_HOME/state/subagents, so a queued task survives a restart and a task
// that was RUNNING is recovered honestly as FAILED / SUBAGENT_INTERRUPTED.
//
// The operator's Settings (src/harness/subagent-settings.mjs) are ENFORCED
// here, not only shown: a spawn the settings forbid is refused by name, a
// spawn that names no role gets the configured default, and a task that
// outlives max_runtime_ms is cancelled.

import { homePath } from './home.mjs';
import { createSubagentService } from './harness/subagents.mjs';
import { createResidentSubagentRunner } from './harness/subagent-runner.mjs';
import { resolveSubagents, SUBAGENT_ROLES } from './harness/subagent-settings.mjs';
import { readHooks, handlersFor } from './hooks/config.mjs';
import { runHooks } from './hooks/runner.mjs';
import { CIPHER_HOME } from './config.mjs';
import { residentTurn } from './resident.mjs';
import { invoke, listCapabilities } from './workstation/index.mjs';

let singleton = null;

export function subagents() {
  if (singleton) return singleton;
  const runner = createResidentSubagentRunner({ residentTurn, invoke, listCapabilities });
  singleton = createSubagentService({
    dir: homePath('state', 'subagents'),
    concurrency: resolveSubagents().concurrency,
    runner,
  });
  // A daemon that just started picks up QUEUED tasks that survived the restart.
  singleton.start();
  // LIFECYCLE HOOKS - SubagentStart and SubagentStop, from the service's own
  // events. Fire-and-forget: a hook never delays or breaks a task.
  singleton.onEvent((line) => {
    const type = line && line.type;
    const event = type === 'subagent.started' ? 'SubagentStart'
      : (type === 'subagent.completed' || type === 'subagent.failed' || type === 'subagent.cancelled') ? 'SubagentStop' : null;
    if (!event) return;
    const cfg = readHooks();
    if (!cfg.handlers.length) return;
    runHooks(handlersFor(cfg, event), {
      event, task_id: line.task_id || null, role: line.role || null, home: CIPHER_HOME, at: new Date().toISOString(),
    }).catch(() => { /* a hook never breaks a task */ });
  });
  return singleton;
}

export async function spawnSubagent(input = {}) {
  const settings = resolveSubagents();
  if (!settings.enabled) {
    return { ok: false, error: 'SUBAGENTS_DISABLED', detail: 'the operator turned subagents off in Settings' };
  }
  // A spawn must NAME its role: the service contract refuses a missing role
  // with SUBAGENT_ROLE_REQUIRED and this wrapper keeps that refusal.
  const requested = input && input.role ? String(input.role).trim().toLowerCase() : '';
  if (!requested) return { ok: false, error: 'SUBAGENT_ROLE_REQUIRED' };
  if (!SUBAGENT_ROLES.includes(requested)) {
    return { ok: false, error: 'UNKNOWN_SUBAGENT_ROLE', detail: String(requested).slice(0, 60) };
  }
  if (!settings.allowed_roles.includes(requested)) {
    return { ok: false, error: 'SUBAGENT_ROLE_NOT_ALLOWED', detail: requested + ' is not in the operator allow-list' };
  }
  const result = await subagents().spawn({ ...(input || {}), role: requested });
  if (result && result.ok && result.task && settings.max_runtime_ms > 0) {
    const id = result.task.id;
    const timer = setTimeout(() => {
      try { subagents().stop(id); } catch { /* the task may already be terminal */ }
    }, settings.max_runtime_ms);
    if (typeof timer.unref === 'function') timer.unref();
  }
  return result;
}
