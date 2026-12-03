// R3n — governed escalation policy for the Resident.
//
// The operator's requirement (2026-10-31): "Establish a governed escalation
// mechanism so complex requests can reach a capable model without pretending
// a small resident can complete everything."
//
// The honest constraint on THIS workstation: the GPU has 6 GB and the RAM has
// 15.9 GB of which the desktop takes ~13 GB. A second 4B-class model cannot
// sit resident next to the primary one, so "escalation" cannot mean a second
// model loaded in parallel. It means a GOVERNED HAND-OFF to a route that
// already exists in the Resident's own tool surface:
//
//   TIER 0  the resident model (production serves Gemma-4 E4B on the certified
//           R7 Covert Engine; the R3o-era Qwen3.5-4B lock is superseded)
//   TIER 1  a governed CHILD SESSION / delegated mission - a fresh context, a
//           narrowed task, and its own Authority + Admission checks
//   TIER 2  an approved local specialist tool (for example a coding CLI the
//           operator has already configured and licensed)
//   TIER 3  a stronger MODEL - available only as a route that passes its own
//           Resource Admission on this machine. As of 2026-10-31 no such route
//           existed here: the 8-9B class does not fit 6 GB of VRAM beside the
//           resident. The clause that used to stand here - "the Covert Engine
//           cannot host architecture qwen35" - stopped being true when the
//           engine was adapted; the live R7 listener advertises qwen35 and
//           gemma4 (read 2026-12-03). The VRAM measurement is unchanged.
//
// The policy exists so the resident NEVER has to invent capability it does not
// have: every tier has a trigger, a governance path and an honest failure.

export const ESCALATION_POLICY_VERSION = 'cipher-escalation/1';

// The trigger is a property of the REQUEST, not of the operator's mood, and it
// is evaluated by the runtime, not asserted by the model.
export const ESCALATION_TRIGGERS = [
  {
    id: 'SUSTAINED_MULTI_STEP',
    when: 'the task needs many dependent steps that cannot fit one turn',
    tier: 1,
    mechanism: 'delegate_create -> child session -> delegate_wait -> verify',
  },
  {
    id: 'RESIDENT_INCAPABLE',
    when: 'the requested outcome is outside the capabilities the Resident holds',
    tier: 2,
    mechanism: 'an approved specialist capability named in the legal universe',
  },
  {
    id: 'CAPABILITY_ABOVE_RESIDENT_MODEL',
    when: 'the task needs a stronger model than the resident tier on this host',
    tier: 3,
    mechanism: 'a model route that passes its own Resource Admission',
  },
  {
    id: 'OPERATOR_REQUEST',
    when: 'the operator explicitly asks to escalate',
    tier: 1,
    mechanism: 'the same governed hand-off, with the operator as the trigger',
  },
];

// Laws that hold at every tier.
export const ESCALATION_LAWS = [
  'Escalation passes through the same assignment gate, Authority and Resource Admission as any other action. It is not a side door.',
  'A delegated child may not widen the parent\'s authority. The child inherits the parent\'s grants and nothing more.',
  'A tier that cannot be entered on this machine is reported as unavailable, never simulated.',
  'The Resident never reports a delegated or escalated task as done until the result has been VERIFIED against the operator\'s acceptance.',
  'The Resident never pretends a task is complete because a smaller tier could not do it. An honest "this needs a stronger tier than this host has" is a valid answer.',
];

// What the escalation path looks like on THIS machine, with the measured
// reasons. `available: false` is a truthful state, not a gap in the code.
export function escalationTiers({ hardware = null, routes = [] } = {}) {
  const routeIds = new Set((routes || []).map((r) => r.route_id));
  // Tier 0 is whichever resident route this profile actually carries. The
  // production resident is Gemma-4 E4B (R5, 2026-11-16); the Qwen3.5 route is
  // retained as a hand-selectable candidate and still counts as a resident
  // route on a machine that carries it instead.
  const resident = routeIds.has('gemma4-e4b-primary') ? 'Gemma-4 E4B'
    : routeIds.has('qwen35-4b-primary') ? 'Qwen3.5 4B'
      : null;
  return [
    {
      tier: 0,
      id: 'resident-model',
      label: resident ? `${resident} (resident)` : 'resident model (no resident route present)',
      available: !!resident,
      mechanism: 'the resident model answers directly',
    },
    {
      tier: 1,
      id: 'delegated-child',
      label: 'Governed child session / delegated mission',
      available: true,
      mechanism: 'delegate_create -> delegate_wait -> verify',
      governed_by: 'assignment gate -> Authority -> Resource Admission',
    },
    {
      tier: 2,
      id: 'specialist-tool',
      label: 'Approved specialist capability (local tool the operator licensed)',
      available: true,
      mechanism: 'a capability named in the legal universe',
      governed_by: 'assignment gate -> Authority -> Resource Admission',
    },
    {
      tier: 3,
      id: 'stronger-model',
      label: 'Stronger resident model (8-9B class)',
      available: false,
      mechanism: 'a model route that passes its own Resource Admission',
      unavailable_reason:
        'MEASURED: this host has 6,144 MiB of VRAM. With the resident model loaded the free VRAM measured 3,581 MiB, and releasing the certified LFM3 engine would add only about 1,300 MiB - about 4,880 MiB - while Qwen3.5-9B Q4_K_M alone is 5,744 MiB of weights before its ~320 MiB KV cache and compute buffers. A 9B therefore cannot run BESIDE the resident, which is what an escalation tier means. It could REPLACE the resident (not escalate alongside it) if the desktop released its VRAM, at reduced speed from partial CPU offload; that arm is NOT_COMPLETED because the artifact download was throttled.',
    },
  ];
}

// The Resident's own instructions about escalation. The Resident is told when
// to escalate and, above all, that it may not fake the outcome.
export function escalationInstruction() {
  return [
    '### ESCALATION (binding)',
    // MEASURED (R3o, live Qwen3.5-4B, frozen v5 suite): EVERY case that needed
    // exactly ONE tool call passed, and EVERY case that needed TWO OR MORE
    // failed - deterministically, 0 of 5 repeated runs making a tool call. The
    // model read "read these two files and tell me both values" as "sustained
    // multi-step work", took the delegation branch, found no delegate_create in
    // its task-scoped list, and refused the operator's request in prose.
    //
    // Delegation is for sustained work in a WORKSPACE: a project build, a
    // multi-file implementation, a long task that will not fit in this turn.
    // Reading a few files in order to answer the operator's question is not
    // that, and it is done here, now, with the read capability.
    'Delegate sustained work in a workspace - a project build, a multi-file implementation - with delegate_create.',
    'Answering a question by reading a few files is not sustained work: read them with the read capability, then answer.',
    'If the request is outside the capabilities you hold, say so plainly and name the capability or the tier that would be needed.',
    'If the request needs a stronger model than this resident has, say that too. "This needs a tier this workstation does not have" is a correct answer.',
    'Never report a delegated, escalated or partial task as complete. Report it as done only when the result is verified.',
  ].join('\n');
}
