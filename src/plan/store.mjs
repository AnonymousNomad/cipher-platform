// PLAN MODE - immutable plans, explicit approval, and no hidden execution.
//
// A plan is a proposal, never Authority. Revisions and decisions append to one
// JSONL ledger. The current revision is a projection; prior bytes are never
// rewritten. Execution code must call assertApprovedForGoal before doing work.

import crypto from 'node:crypto';
import { homePath } from '../home.mjs';
import { appendJsonl, readJsonl } from '../store.mjs';

export const PLAN_SCHEMA = 'cipher.plan/1';
const LEDGER = () => homePath('state', 'plans.jsonl');
const STEP_ID = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/;
const EXECUTION_STATES = new Set(['approved', 'running']);

function fail(code, message, detail = null) {
  const error = new Error(message || code);
  error.code = code;
  if (detail !== null) error.detail = detail;
  throw error;
}

function now() {
  return new Date().toISOString();
}

function clone(value) {
  return structuredClone(value);
}

export function objectiveHash(objective) {
  const normalized = String(objective || '').trim().replace(/\s+/g, ' ');
  if (!normalized) fail('OBJECTIVE_REQUIRED', 'a plan requires the goal objective');
  return crypto.createHash('sha256').update(normalized, 'utf8').digest('hex');
}

function immutableContent(plan) {
  return {
    schema: PLAN_SCHEMA,
    id: plan.id,
    version: plan.version,
    revision_of: plan.revision_of,
    goal_id: plan.goal_id,
    objective_sha256: plan.objective_sha256,
    objective: plan.objective,
    acceptance: plan.acceptance,
    steps: plan.steps,
  };
}

export function contentHash(plan) {
  return crypto.createHash('sha256').update(JSON.stringify(immutableContent(plan)), 'utf8').digest('hex');
}

function collapse(rows) {
  const revisions = new Map();
  for (const row of rows) {
    if (row?.schema !== PLAN_SCHEMA || typeof row.id !== 'string' || !Number.isInteger(row.version)) continue;
    revisions.set(`${row.id}@${row.version}`, row);
  }
  return [...revisions.values()];
}

function all() {
  return collapse(readJsonl(LEDGER(), 0));
}

function append(plan) {
  const record = { ...clone(plan), updated_at: now() };
  appendJsonl(LEDGER(), record);
  return record;
}

export function getPlan(id, version = null) {
  const candidates = all().filter((plan) => plan.id === id
    && (version === null || plan.version === Number(version)));
  candidates.sort((a, b) => b.version - a.version);
  return candidates[0] ? clone(candidates[0]) : null;
}

export function currentForGoal(goalId) {
  const candidates = all().filter((plan) => plan.goal_id === goalId);
  candidates.sort((a, b) => b.version - a.version || String(b.updated_at).localeCompare(String(a.updated_at)));
  return candidates[0] ? clone(candidates[0]) : null;
}

export function listPlans({ goalId = null, limit = 50 } = {}) {
  const latest = new Map();
  for (const plan of all()) {
    if (goalId && plan.goal_id !== goalId) continue;
    const prior = latest.get(plan.id);
    if (!prior || plan.version > prior.version) latest.set(plan.id, plan);
  }
  return [...latest.values()]
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
    .slice(0, Math.max(1, Math.min(200, Number(limit) || 50)))
    .map(clone);
}

function validateGoal(goal) {
  if (!goal || typeof goal.id !== 'string' || !goal.id.startsWith('g_')) {
    fail('PLAN_GOAL_REQUIRED', 'a plan must bind to a Cipher g_... goal');
  }
  const objective = String(goal.objective || '').trim();
  if (!objective) fail('OBJECTIVE_REQUIRED', 'a plan requires the goal objective');
  if (!Array.isArray(goal.acceptance)) fail('INVALID_GOAL_ACCEPTANCE', 'goal acceptance must be an array');
  return {
    id: goal.id,
    objective,
    objective_sha256: objectiveHash(objective),
    acceptance: goal.acceptance.map(String),
  };
}

function validateSteps(steps, capabilities) {
  if (!Array.isArray(steps) || steps.length < 1 || steps.length > 12) {
    fail('INVALID_PLAN', 'a plan requires between 1 and 12 steps');
  }
  const registry = new Map();
  for (const capability of capabilities || []) {
    if (capability && typeof capability.name === 'string' && Number.isInteger(capability.class)
      && capability.class >= 0 && capability.class <= 2) registry.set(capability.name, capability.class);
  }
  const ids = new Set();
  const normalized = steps.map((step, index) => {
    const id = String(step?.id || '');
    if (!STEP_ID.test(id) || ids.has(id)) fail('INVALID_PLAN', `missing or duplicate step id at index ${index}`);
    ids.add(id);
    if (!String(step?.objective || '').trim()) fail('INVALID_PLAN', `${id} requires an objective`);
    if (!Array.isArray(step?.depends_on)) fail('INVALID_PLAN', `${id} requires depends_on`);
    if (!Array.isArray(step?.verify) || !step.verify.length || step.verify.some((item) => !String(item).trim())) {
      fail('INVALID_PLAN', `${id} requires deterministic verification`);
    }
    if (!Array.isArray(step?.risks) || !step.risks.length || step.risks.some((item) => !String(item).trim())) {
      fail('INVALID_PLAN', `${id} requires at least one risk`);
    }
    if (!String(step?.rollback || '').trim()) fail('INVALID_PLAN', `${id} requires rollback`);
    if (!Array.isArray(step?.tools)) fail('INVALID_PLAN', `${id} tools must be an array`);
    const tools = step.tools.map((tool) => {
      const name = String(tool?.name || '');
      if (!registry.has(name)) fail('UNKNOWN_CAPABILITY', `${id} names unknown capability ${name || '(empty)'}`);
      if (Object.hasOwn(tool, 'args')) fail('PLAN_EXECUTABLE_ARGS_FORBIDDEN', `${id} must not store executable args`);
      return {
        name,
        authority_class: registry.get(name),
        args_summary: String(tool?.args_summary || 'summary only; no approved arguments').slice(0, 500),
      };
    });
    if (tools.some((tool) => tool.name === 'delegate_create') && !tools.some((tool) => tool.name === 'fs_read')) {
      fail('PLAN_MISSION_READ_REQUIRED', `${id} must include fs_read before delegate_create`);
    }
    return {
      id,
      objective: String(step.objective).trim(),
      depends_on: step.depends_on.map(String),
      tools,
      verify: step.verify.map(String),
      risks: step.risks.map(String),
      rollback: String(step.rollback).trim(),
    };
  });

  const visiting = new Set();
  const visited = new Set();
  const byId = new Map(normalized.map((step) => [step.id, step]));
  const visit = (id) => {
    if (visiting.has(id)) fail('PLAN_DEPENDENCY_CYCLE', `dependency cycle includes ${id}`);
    if (visited.has(id)) return;
    const step = byId.get(id);
    if (!step) fail('INVALID_PLAN', `unknown step dependency ${id}`);
    visiting.add(id);
    for (const dependency of step.depends_on) visit(dependency);
    visiting.delete(id);
    visited.add(id);
  };
  for (const step of normalized) visit(step.id);
  return normalized;
}

export function createRevision({ goal, steps, capabilities, revisionOf = null } = {}) {
  const bound = validateGoal(goal);
  const normalizedSteps = validateSteps(steps, capabilities);
  let id = `pl_${crypto.randomUUID()}`;
  let version = 1;
  let previous = null;
  if (revisionOf) {
    previous = getPlan(revisionOf.id);
    if (!previous || previous.version !== Number(revisionOf.version)) {
      fail('PLAN_VERSION_MISMATCH', 'only the current plan revision can be modified');
    }
    if (previous.goal_id !== bound.id || previous.objective_sha256 !== bound.objective_sha256
      || JSON.stringify(previous.acceptance) !== JSON.stringify(bound.acceptance)) {
      fail('PLAN_GOAL_MISMATCH', 'a revision cannot change the goal objective or acceptance');
    }
    id = previous.id;
    version = previous.version + 1;
  }
  const createdAt = now();
  const draft = {
    schema: PLAN_SCHEMA,
    id,
    version,
    revision_of: previous ? previous.version : null,
    status: 'awaiting_approval',
    goal_id: bound.id,
    objective_sha256: bound.objective_sha256,
    objective: bound.objective,
    acceptance: bound.acceptance,
    steps: normalizedSteps,
    approval: null,
    created_at: createdAt,
    updated_at: createdAt,
  };
  draft.content_sha256 = contentHash(draft);
  if (previous) append({ ...previous, status: 'superseded' });
  return append(draft);
}

export function approvePlan({ id, expectedVersion, goal, by = 'operator' } = {}) {
  if (by !== 'operator') fail('PLAN_OPERATOR_REQUIRED', 'only the operator can approve a plan');
  const bound = validateGoal(goal);
  const plan = getPlan(id);
  if (!plan) fail('PLAN_NOT_FOUND', `plan not found: ${id}`);
  if (plan.version !== Number(expectedVersion)) fail('PLAN_VERSION_MISMATCH', 'the plan revision changed');
  if (plan.status !== 'awaiting_approval') fail('PLAN_TRANSITION_INVALID', `${plan.status} cannot be approved`);
  if (plan.goal_id !== bound.id || plan.objective_sha256 !== bound.objective_sha256
    || JSON.stringify(plan.acceptance) !== JSON.stringify(bound.acceptance)) {
    fail('PLAN_GOAL_MISMATCH', 'the plan no longer matches the goal');
  }
  return append({
    ...plan,
    status: 'approved',
    approval: {
      state: 'approved',
      approved_version: plan.version,
      content_sha256: plan.content_sha256,
      decision_id: `pd_${crypto.randomUUID()}`,
      decided_by: 'operator',
      decided_at: now(),
    },
  });
}

export function rejectPlan({ id, expectedVersion, reason = '', by = 'operator' } = {}) {
  if (by !== 'operator') fail('PLAN_OPERATOR_REQUIRED', 'only the operator can reject a plan');
  const plan = getPlan(id);
  if (!plan) fail('PLAN_NOT_FOUND', `plan not found: ${id}`);
  if (plan.version !== Number(expectedVersion)) fail('PLAN_VERSION_MISMATCH', 'the plan revision changed');
  if (plan.status !== 'awaiting_approval') fail('PLAN_TRANSITION_INVALID', `${plan.status} cannot be rejected`);
  return append({
    ...plan,
    status: 'rejected',
    approval: {
      state: 'rejected',
      approved_version: null,
      content_sha256: plan.content_sha256,
      decision_id: `pd_${crypto.randomUUID()}`,
      decided_by: 'operator',
      decided_at: now(),
      reason: String(reason || '').slice(0, 1000),
    },
  });
}

const TRANSITIONS = {
  approved: new Set(['running', 'superseded']),
  running: new Set(['blocked', 'done', 'superseded']),
  blocked: new Set(['running', 'superseded']),
};

export function recordPlanStatus({ id, version, status } = {}) {
  const plan = getPlan(id, version);
  if (!plan) fail('PLAN_NOT_FOUND', `plan not found: ${id}@${version}`);
  if (!TRANSITIONS[plan.status]?.has(status)) {
    fail('PLAN_TRANSITION_INVALID', `${plan.status} cannot transition to ${status}`);
  }
  return append({ ...plan, status });
}

export function assertApprovedForGoal(goal) {
  const binding = goal?.plan_binding;
  if (!binding) fail('PLAN_APPROVAL_REQUIRED', 'the goal has no approved plan binding');
  const bound = validateGoal(goal);
  const plan = currentForGoal(bound.id);
  const matches = plan
    && plan.id === binding.plan_id
    && plan.version === Number(binding.plan_version)
    && plan.content_sha256 === binding.content_sha256
    && plan.objective_sha256 === binding.objective_sha256
    && plan.objective_sha256 === bound.objective_sha256
    && plan.approval?.state === 'approved'
    && plan.approval.approved_version === plan.version
    && plan.approval.content_sha256 === plan.content_sha256
    && EXECUTION_STATES.has(plan.status);
  if (!matches) {
    const error = new Error('the current plan revision is not approved for this goal');
    error.code = 'PLAN_APPROVAL_REQUIRED';
    error.detail = {
      goal_id: bound.id,
      plan_id: binding.plan_id ?? null,
      bound_version: binding.plan_version ?? null,
      current_version: plan?.version ?? null,
      current_status: plan?.status ?? null,
    };
    throw error;
  }
  return plan;
}
