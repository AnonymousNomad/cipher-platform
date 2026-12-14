// THE EFFECTIVE TURN WINDOW.
//
// The goal asks for "a context-window default that is not the maximum, with
// the rot threshold stated". The two units already exist and are verified:
// src/harness/turn-budget.mjs owns the policy (default, rot threshold) and
// src/harness/compaction.mjs owns the output reserve and the checkpoint point.
// This module composes them into the ONE policy the resident turn path uses,
// so the numbers in the receipt come from the units and not from a constant
// written twice.
//
// THE MEASUREMENT THIS POLICY IS GROUNDED IN.
//
// Phase 2 measured a short message at 1,988 prompt tokens and the next turn at
// 2,262, and proposed a default window of 4,096 from that. A LIVE turn on
// 2026-12-10 measured deeper: 3,095 estimated prompt tokens on the first turn
// and 3,200 on the second, because the current platform carries its identity,
// memory and task projection on every turn. At 4,096 the usable prompt budget
// was 3,072 - BELOW the live depth - so the destructive fit path fired on an
// ORDINARY turn and dropped two items. The 4,096 proposal is therefore
// MEASURED TOO TIGHT for this platform, and it is not the default here.
//
// THE DEFAULT IS DERIVED, NOT CHOSEN: the platform runs at three quarters of
// the engine's own window. At an 8,192 engine that is 6,144, which leaves 1,536
// reserved for the answer, 4,608 for the prompt, a checkpoint at 4,377 and a
// stated rot threshold of 4,915. The measured live depth of 3,200 sits below
// the checkpoint, so an ordinary conversation is neither compacted nor trimmed,
// and the headroom grows with the conversation instead of being cut off.
//
// THE ORDERING IS DELIBERATE: checkpoint (95% of usable) < rot (80% of the
// window). The platform compacts BEFORE the context rots, so the stated rot
// threshold is a warning that compaction has been necessary, not a point the
// platform lets the conversation reach.

import { contextWindowPolicy, DEFAULT_ROT_FRACTION } from './turn-budget.mjs';
import { compactionBudget } from './compaction.mjs';

export const WINDOW_POLICY_SCHEMA = 'cipher-harness-window-policy/1';

/** The share of the engine's window the platform runs at by default. */
export const DEFAULT_WINDOW_FRACTION = 0.75;

/**
 * The effective policy for one turn.
 *
 * A requested default at or above the engine's maximum is CLAMPED, never
 * honoured: a default equal to the maximum is not a default, it is an absence
 * of one, and the unit refuses that case outright.
 */
export function effectiveWindowPolicy({
  maximumTokens,
  defaultTokens = null,
  rotFraction = DEFAULT_ROT_FRACTION,
} = {}) {
  const max = Math.floor(Number(maximumTokens) || 0);
  if (!Number.isFinite(max) || max <= 1) throw new Error('WINDOW_MAXIMUM_REQUIRED');
  const requested = Math.floor(Number(defaultTokens) || 0);
  const derived = Math.floor(max * DEFAULT_WINDOW_FRACTION);
  const wanted = requested > 0 ? requested : derived;
  const clamped = Math.min(wanted, max - 1);
  const policy = contextWindowPolicy({
    maximumTokens: max,
    defaultTokens: clamped,
    rotFraction,
  });
  const budget = compactionBudget({ windowTokens: policy.defaultTokens });
  return {
    schema: WINDOW_POLICY_SCHEMA,
    maximumTokens: policy.maximumTokens,
    defaultTokens: policy.defaultTokens,
    requestedTokens: wanted,
    derivedFromMaximum: requested <= 0,
    clamped: clamped !== wanted,
    rotFraction: policy.rotFraction,
    // STATED, not discovered by accident.
    rotThresholdTokens: policy.rotThresholdTokens,
    headroomTokens: policy.headroomTokens,
    // A quarter of the window is for the answer.
    outputReserveTokens: budget.outputReserveTokens,
    // What the prompt may hold.
    usableTokens: budget.usableTokens,
    // 95% of what remains after the reserve.
    checkpointAtTokens: budget.checkpointAtTokens,
    // Compaction happens BEFORE the rot point, never after it.
    compactionTriggerTokens: budget.checkpointAtTokens,
  };
}
