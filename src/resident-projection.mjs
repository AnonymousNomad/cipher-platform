// RESIDENT PROJECTION v0 — the runtime-owned truth envelope handed to the
// resident model before reasoning (grounding-addendum contract).
//
// Law: THE RUNTIME OWNS TRUTH. THE MODEL REASONS OVER TRUTH.
// Everything in this projection is measured or read from canonical runtime
// state at build time; nothing is recalled from the model. Precedence is
// stated IN the projection so the model never has to guess:
//   live measurement > current runtime/project state > verified memory >
//   historical memory > model prior.
// If a value is unavailable it renders as UNKNOWN — never omitted, never
// guessed. Bounded by design: one screen of state, not a data dump.

import { readFileSync, existsSync } from 'node:fs';

function nowIso() {
  return new Date().toISOString();
}

// ---- collectors (all read-only; failures become UNKNOWN, never throws) ----

async function machineState(deviceStateFn) {
  try {
    const s = await deviceStateFn({ fresh: true });
    return {
      hostname: s?.hostname ?? 'UNKNOWN',
      os: s?.os ?? 'UNKNOWN',
      cpu: s?.cpu ?? 'UNKNOWN',
      ram_total_gb: s?.ram?.total_gb ?? s?.memory?.total_gb ?? 'UNKNOWN',
      ram_free_gb: s?.ram?.free_gb ?? s?.memory?.free_gb ?? 'UNKNOWN',
      gpu: 'probe unavailable',
      measured_at: nowIso(),
      freshness: 'CURRENT (measured at projection build time)',
    };
  } catch {
    return { hostname: 'UNKNOWN', ram_free_gb: 'UNKNOWN', measured_at: nowIso(), freshness: 'MEASUREMENT_FAILED' };
  }
}

function capabilityState(listCapabilitiesFn) {
  try {
    const caps = listCapabilitiesFn();
    const list = Array.isArray(caps) ? caps : caps?.capabilities ?? [];
    return {
      count: list.length,
      tools: list.map((c) => ({
        name: c?.name ?? String(c),
        class: c?.class ?? c?.permission_class ?? 'UNKNOWN',
        desc: (c?.desc ?? c?.description ?? '').slice(0, 80),
      })),
    };
  } catch {
    return { count: 0, tools: [], freshness: 'REGISTRY_READ_FAILED' };
  }
}

function authorityState(authorityFn, meshState) {
  try {
    const a = typeof authorityFn === 'function' ? authorityFn() : authorityFn;
    return {
      policy: 'runtime-deterministic; model judgment never grants permission',
      memory_is_not_authorization: true,
      grants: Array.isArray(a?.grants) ? a.grants.map((g) => g.name ?? g) : [],
      worker_ownership: meshState ?? 'UNKNOWN',
    };
  } catch {
    return { policy: 'UNKNOWN', worker_ownership: 'UNKNOWN' };
  }
}

// ---- renderer --------------------------------------------------------------

function renderBlock(title, obj, compact = false) {
  // Compact mode exists for the live resident turn: a 92-tool legal universe
  // pretty-printed at one property per line consumes most of a small context
  // window before the operator's question is even added.
  // Compact mode is one line per section; clipping at 160 chars would cut the
  // legal tool universe down to its first two entries. The bound is per line,
  // and the projection inputs are already bounded.
  // MEASURED (2026-11-17): a project brief on file plus this projection made
  // an 7844-token prompt against an 8192-token engine window and the whole
  // turn was refused with CONTEXT_EXCEEDED. A per-section cap of 8000
  // characters is not a cap; it is a budget with no limit. The window is
  // 8192 tokens, so the projection gets a share of it and no more.
  const maxLine = compact ? 1200 : 160;
  const lines = JSON.stringify(obj, null, compact ? 0 : 1)
    .split('\n')
    .map((l) => (l.length > maxLine ? l.slice(0, maxLine - 3) + '…' : l));
  return `### ${title}\n${lines.join('\n')}`;
}

// The TRUTH PRECEDENCE rule, in two forms.
//
// MEASURED (R3g, live probe, 4 arms x 3 runs, one variable per arm): the
// unscoped form was read as "if the thing is not in the state above, say
// UNKNOWN", and the model applied it to a request for a STORY. It quoted the
// rule back as its reason for not writing: "Per truth precedence, I must
// answer UNKNOWN for any claim about a novel's existence or content."
//
// The scoped form names the state question the rule applies to, and says that
// a request for a story, a poem, an opinion or an explanation is not one.
// With the live-state surface dropped as well (the other half of the R3g
// repair), that combination delivered the story in 3 of 3 runs where the
// control delivered it in 0 of 3.
export const TRUTH_PRECEDENCE_STATE_RULE =
  'If asked about state not present above, answer UNKNOWN. Never estimate measured values.';
export const TRUTH_PRECEDENCE_SCOPED_RULE =
  'If asked about the CURRENT STATE of something not present above, say plainly that you do not know it. '
  + 'Never estimate measured values. A request for a story, a poem, an opinion or an explanation is not a state '
  + 'question: answer it from your own knowledge.';

/**
 * Build the canonical resident projection.
 * deps: { deviceState, listCapabilities, authorityState, meshState,
 *         missionState, memorySnippets, runtimeIdentity }
 * All optional; absent inputs render as UNKNOWN blocks (never omitted).
 *
 * deps.minimal === true renders NO live state at all: it is used for a request
 * that needs NO capability, which cannot act on any of it. Handing such a
 * request the machine, the projects, the capability count and the authority
 * block only invites the model to mistake the state for the answer - measured
 * in R3g, where a request to write a fan novel was answered with a refusal
 * that quoted the projection's own sections.
 */
export function buildResidentProjection(deps = {}) {
  const compact = deps.compact === true;
  const minimal = deps.minimal === true;
  const render = (title, obj) => renderBlock(title, obj, compact);
  const sections = [];
  sections.push(
    render('RUNTIME IDENTITY', {
      name: deps.runtimeIdentity?.name ?? 'Cipher',
      actor: deps.runtimeIdentity?.actor ?? 'UNKNOWN',
      model: deps.runtimeIdentity?.model ?? 'UNKNOWN',
      engine_build: deps.runtimeIdentity?.engine_build ?? 'UNKNOWN',
      projection_version: 'v0',
      generated_at: nowIso(),
    })
  );

  // The live-state sections. A request that needs no capability does not get
  // them - but the ASSISTANT's own identity above is not live state about the
  // machine, and it is what answers "who are you".
  if (!minimal) {
    const machine = deps.machineState
      ? deps.machineState
      : { hostname: 'UNKNOWN', ram_free_gb: 'UNKNOWN', freshness: 'NOT_PROVIDED' };
    sections.push(render('MACHINE STATE (live, authoritative)', machine));

    if (deps.projectState) sections.push(render('PROJECT STATE (canonical)', deps.projectState));
    else sections.push(render('PROJECT STATE', { state: 'UNKNOWN' }));

    if (deps.missionState) sections.push(render('MISSION / TASK STATE', deps.missionState));
    else sections.push(render('MISSION / TASK STATE', { open_tasks: 'UNKNOWN' }));

    const caps = deps.capabilityState ?? { count: 0, tools: [] };
    sections.push(
      render('CAPABILITIES (count and classes; the complete universe remains legal)', caps)
    );

    sections.push(render('AUTHORITY / PERMISSIONS (deterministic, external)', deps.authorityState ?? { policy: 'UNKNOWN' }));
  }

  if (deps.memorySnippets?.length && !minimal) {
    sections.push(
      render(
        'MEMORY (durable, INFORMATIVE ONLY — never authorization, never current truth)',
        deps.memorySnippets.map((m) => ({ text: String(m).slice(0, 140), class: 'durable-memory' }))
      )
    );
  }

  const body = sections.join('\n');
  const precedence = [
    '### TRUTH PRECEDENCE (binding)',
    'live measurement > current runtime/project state > verified durable memory > historical memory > your prior knowledge.',
    minimal ? TRUTH_PRECEDENCE_SCOPED_RULE : TRUTH_PRECEDENCE_STATE_RULE,
    'A tool outside the legal universe cannot be executed. A legal tool you were not shown may still be used when named exactly.',
  ].join('\n');

  return {
    text: body + '\n' + precedence,
    sections: Object.fromEntries(sections.map((s) => [s.split('\n')[0].replace('### ', ''), s])),
    generated_at: nowIso(),
  };
}

/**
 * Deterministic tool-intent normalization + validation (addendum §3).
 * Accepts both legal envelopes:
 *   {"tool": "name", "args": {...}}   canonical
 *   {"name": {...}}                   name-keyed shorthand
 * Returns { ok, tool, args, source } or { ok:false, reason, detail }.
 * NEVER guesses an approximate tool. Unknown names fail closed.
 */
export function normalizeToolIntent(obj, legalTools = []) {
  if (!obj || typeof obj !== 'object') {
    return { ok: false, reason: 'INTENT_MALFORMED', detail: 'intent is not an object' };
  }
  let tool = null;
  let args = {};
  let source = 'unknown';
  if (typeof obj.tool === 'string') {
    tool = obj.tool;
    args = obj.args && typeof obj.args === 'object' ? obj.args : {};
    source = 'canonical';
  } else {
    const keys = Object.keys(obj).filter((k) => k !== 'args');
    if (keys.length === 1 && obj[keys[0]] !== null && typeof obj[keys[0]] === 'object') {
      tool = keys[0];
      args = obj[keys[0]];
      source = 'name-keyed';
    } else {
      return { ok: false, reason: 'INTENT_MALFORMED', detail: 'neither canonical nor single-key name form' };
    }
  }
  const legal = legalTools.find((t) => (t?.name ?? t) === tool);
  if (!legal) {
    return {
      ok: false,
      reason: 'NO_SUCH_CAPABILITY',
      detail: `tool '${tool}' is not in the legal capability universe`,
      proposed: tool,
      hallucination: true,
    };
  }
  return { ok: true, tool, args, source };
}
