// Trusted operator binding between a Cipher goal and an approved plan revision.
// HTTP/model callers never write goal.plan_binding directly.

import { getGoal, bindPlanToGoal } from '../goals.mjs';
import { approvePlan, createRevision } from './store.mjs';

export function bindApprovedPlan({ goalId, id, expectedVersion, by = 'operator' } = {}) {
  const goal = getGoal(goalId);
  if (!goal) {
    const error = new Error(`goal not found: ${goalId}`);
    error.code = 'GOAL_NOT_FOUND';
    throw error;
  }
  const plan = approvePlan({ id, expectedVersion, goal, by });
  const boundGoal = bindPlanToGoal(goalId, plan);
  return { goal: boundGoal, plan };
}

export function createAndApprovePlan({ goal, steps, capabilities, by = 'operator' } = {}) {
  const draft = createRevision({ goal, steps, capabilities });
  return bindApprovedPlan({ goalId: goal.id, id: draft.id, expectedVersion: draft.version, by });
}
