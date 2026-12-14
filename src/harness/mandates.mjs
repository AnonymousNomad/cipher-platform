// THE REVIEW AND CHALLENGE MANDATES - work for the model that called them.
//
// WHY THIS FILE EXISTS
// --------------------
// The operator's DSH collaboration suite carried two capabilities worth
// keeping: a structured evidence-led self-review and an adversarial idea
// challenge. Both are PROTOCOLS, not computations. Neither one runs a second
// model, and the moment a product lets that be believed it has manufactured
// an independent review that never happened.
//
// So the port is deliberately narrow:
//   * a mandate is structure handed back to the CALLING model to execute;
//   * the capability is read-class, local and egress none - it cannot mutate
//     the machine, reach the network or spend;
//   * the argument contract is declared ONCE here and used twice, so the
//     schema a model reads and the validation the seam enforces cannot drift;
//   * the wording is ours. Nothing is vendored from DSH.
//
// WHAT THIS IS NOT: an independent review. A cross-model review is a
// separate, cost-aware act behind the live gate, and this capability never
// starts one.

export const MANDATE_SCHEMA = 'cipher-mandate/1';

// THE ONE ACCEPTED IMPACT SET. The schema enum and the enforcement read this
// same array, so a model can never be offered a value the seam refuses.
export const IMPACT_VALUES = ['low', 'medium', 'high'];

// THE ONE BOUND ON THE SUBJECT AND THE IDEA. A mandate is carried inside a
// run's evidence, so an unbounded string would be an unbounded record.
export const MAX_MANDATE_CHARS = 3000;

export const REVIEW_MANDATE_DESCRIPTION = [
  'Return a structured evidence-led review mandate for YOU, the model that called this capability, to execute now.',
  'It does not run a second model and it is never an independent review.',
  'Use it for consequential or uncertain work, not for trivial replies.',
  'Report conclusions and the evidence behind them; never expose private reasoning.',
].join(' ');

export const CHALLENGE_MANDATE_DESCRIPTION = [
  'Return a structured adversarial challenge mandate for YOU, the model that called this capability, to execute now.',
  'It steelmans the idea first, then pressure-tests it.',
  'It does not run a second model and it is never an independent review.',
  'Use it when an idea carries hidden assumptions or the operator asked for an honest challenge.',
].join(' ');

export const REVIEW_MANDATE_PARAMETERS = {
  type: 'object',
  properties: {
    subject: { type: 'string', minLength: 1, maxLength: MAX_MANDATE_CHARS, description: 'The answer, approach, plan or decision under review.' },
    goal: { type: 'string', maxLength: 800, description: 'What the work is meant to achieve.' },
    evidence: { type: 'string', maxLength: 1600, description: 'The evidence actually in hand.' },
    constraints: { type: 'string', maxLength: 1000, description: 'Boundaries the review must respect.' },
    impact: { type: 'string', enum: IMPACT_VALUES, description: 'How consequential the subject is. Absent means medium.' },
  },
  required: ['subject'],
  additionalProperties: false,
};

export const CHALLENGE_MANDATE_PARAMETERS = {
  type: 'object',
  properties: {
    idea: { type: 'string', minLength: 1, maxLength: MAX_MANDATE_CHARS, description: 'The idea, architecture, feature or strategy to challenge.' },
    intended_outcome: { type: 'string', maxLength: 800, description: 'What the idea is meant to produce.' },
    constraints: { type: 'string', maxLength: 1200, description: 'Boundaries the challenge must respect.' },
    concern: { type: 'string', maxLength: 800, description: 'What the operator is already worried about.' },
  },
  required: ['idea'],
  additionalProperties: false,
};

// THE SEAM ENTRIES. The description and the argument schema travel with the
// capability, so a model is told what the capability needs before it calls.
export const REVIEW_MANDATE_TOOL = {
  id: 'review_mandate',
  capability_class: 'read',
  execution: 'local',
  binding: { kind: 'internal', name: 'review_mandate' },
  egress: 'none',
  description: REVIEW_MANDATE_DESCRIPTION,
  parameters: REVIEW_MANDATE_PARAMETERS,
};

export const CHALLENGE_MANDATE_TOOL = {
  id: 'challenge_mandate',
  capability_class: 'read',
  execution: 'local',
  binding: { kind: 'internal', name: 'challenge_mandate' },
  egress: 'none',
  description: CHALLENGE_MANDATE_DESCRIPTION,
  parameters: CHALLENGE_MANDATE_PARAMETERS,
};

// THE LIMITS EVERY MANDATE CARRIES. These are not decoration: a model that
// reads only the mandate must not be able to report a review that never
// happened, and must not be asked to expose private reasoning.
const MANDATE_LIMITS = [
  'NO SECOND MODEL RAN. This mandate is work for the model that called the capability.',
  'It is not an independent review and must never be reported as one.',
  'Report conclusions and the evidence behind them; never expose private reasoning.',
  'Do not invent tests, sources, capabilities, results or measurements.',
  'A cross-model review is a separate, cost-aware act behind the live gate. This capability does not start one.',
];

const REVIEW_STEPS = [
  'RESTATE the objective and the acceptance condition, one sentence each.',
  'SEPARATE what is verified, what is measured, what is only written, and what is unknown. Never upgrade an evidence label.',
  'NAME the strongest case for the current approach and the strongest credible case against it.',
  'CHECK dependencies, boundary conditions, failure modes and unintended consequences.',
  'NAME the observation that would falsify the current conclusion.',
  'PROPOSE the cheapest useful verification and say what it would settle.',
  'STATE confidence with reasons. An unexplained percentage is not a confidence.',
  'RECOMMEND proceed, pilot, revise, defer or reject, with the gate that decides it.',
];

const CHALLENGE_STEPS = [
  'STEELMAN: state the strongest version of the idea and why it could work.',
  'ASSUMPTIONS: name what must be true for it to hold.',
  'FAILURE: give the three most plausible ways it fails, ranked by impact and likelihood.',
  'BOUNDARIES: check ownership, permissions, privacy, cost, operational burden and recovery where they apply.',
  'ALTERNATIVES: compare one simpler option and one materially different option.',
  'DISCRIMINATING TEST: propose the smallest experiment that could invalidate the idea early.',
  'VERDICT: say what to keep, change, defer or abandon.',
];

// A NON-STRING IS NOT A SUBJECT. Number('') is 0 and Number(null) is 0, so a
// coercing read would turn a missing subject into a real one.
function readText(args, key) {
  const value = args && typeof args === 'object' ? args[key] : undefined;
  return typeof value === 'string' ? value.trim() : '';
}

function requiredText(args, key) {
  const value = readText(args, key);
  if (!value) return { ok: false, error: key.toUpperCase() + '_REQUIRED' };
  if (value.length > MAX_MANDATE_CHARS) return { ok: false, error: key.toUpperCase() + '_TOO_LONG' };
  return { ok: true, value };
}

function readImpact(args) {
  const value = args && typeof args === 'object' ? args.impact : undefined;
  if (value === undefined || value === null) return { ok: true, value: 'medium' };
  if (typeof value !== 'string' || !IMPACT_VALUES.includes(value)) return { ok: false, error: 'IMPACT_INVALID' };
  return { ok: true, value };
}

// AN OPTIONAL FIELD THAT CANNOT BE CARRIED IS NAMED, NEVER SILENTLY
// DROPPED. The record says what was left out, so a reader can tell the
// difference between an absent argument and a malformed one.
function carryOptional(args, key, result) {
  if (!args || typeof args !== 'object' || !Object.prototype.hasOwnProperty.call(args, key)) return;
  const value = args[key];
  if (typeof value !== 'string' || !value.trim()) {
    result.omitted_fields.push(key);
    return;
  }
  result[key] = value.trim();
}

export function buildReviewMandate(args = {}) {
  const subject = requiredText(args, 'subject');
  if (!subject.ok) return subject;
  const impact = readImpact(args);
  if (!impact.ok) return impact;
  const result = {
    schema: MANDATE_SCHEMA,
    kind: 'review_mandate',
    executed_by: 'ACTIVE_MODEL',
    second_model_ran: false,
    independent_review: false,
    subject: subject.value,
    impact: impact.value,
    steps: REVIEW_STEPS.slice(),
    limits: MANDATE_LIMITS.slice(),
    omitted_fields: [],
  };
  for (const key of ['goal', 'evidence', 'constraints']) carryOptional(args, key, result);
  return { ok: true, result };
}

export function buildChallengeMandate(args = {}) {
  const idea = requiredText(args, 'idea');
  if (!idea.ok) return idea;
  const result = {
    schema: MANDATE_SCHEMA,
    kind: 'challenge_mandate',
    executed_by: 'ACTIVE_MODEL',
    second_model_ran: false,
    independent_review: false,
    idea: idea.value,
    steps: CHALLENGE_STEPS.slice(),
    limits: MANDATE_LIMITS.slice(),
    omitted_fields: [],
  };
  for (const key of ['intended_outcome', 'constraints', 'concern']) carryOptional(args, key, result);
  return { ok: true, result };
}
