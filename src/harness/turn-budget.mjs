// THE TURN BUDGET: how much context a turn may hold, and how much it may emit.
//
// Two laws, both of which exist because the alternative is a number that looks
// fine and is not:
//
//   1. THE DEFAULT WINDOW IS NOT THE MAXIMUM. Running at the engine's ceiling
//      leaves nothing for the answer and pays the full prefill on every turn -
//      measured on this machine at 4.5-6.8 ms per prompt token. The default
//      sits below the maximum, and the point at which context starts to rot is
//      STATED rather than discovered by accident.
//
//   2. THINKING COUNTS AGAINST THE OUTPUT CEILING. A turn that spends its whole
//      allowance reasoning has nothing left to say. The receipt reports the
//      reasoning volume instead of hiding it behind a collapsed pill.

export const TURN_BUDGET_SCHEMA = 'cipher-harness-turn-budget/1';
export const DEFAULT_ROT_FRACTION = 0.8;

/**
 * The window policy. The default MUST be below the maximum: a default equal to
 * the maximum is not a default, it is an absence of one.
 */
export function contextWindowPolicy({
  maximumTokens,
  defaultTokens,
  rotFraction = DEFAULT_ROT_FRACTION,
} = {}) {
  const max = Number(maximumTokens);
  const def = Number(defaultTokens);
  const rot = Number(rotFraction);
  if (!Number.isFinite(max) || max <= 0) throw new Error('WINDOW_MAXIMUM_REQUIRED');
  if (!Number.isFinite(def) || def <= 0) throw new Error('WINDOW_DEFAULT_REQUIRED');
  if (def >= max) throw new Error('WINDOW_DEFAULT_MUST_BE_BELOW_MAXIMUM');
  if (!Number.isFinite(rot) || rot <= 0 || rot >= 1) throw new Error('ROT_FRACTION_INVALID');
  return {
    schema: TURN_BUDGET_SCHEMA,
    maximumTokens: max,
    defaultTokens: def,
    rotFraction: rot,
    rotThresholdTokens: Math.floor(def * rot),
    headroomTokens: max - def,
  };
}

/** Has this conversation reached the point where it must be compacted? */
export function shouldCompact({ usedTokens, policy } = {}) {
  const used = Number(usedTokens);
  if (!Number.isFinite(used) || !policy) return false;
  return used >= policy.rotThresholdTokens;
}

/**
 * Account one turn against its output ceiling. Thinking is charged first: the
 * answer is what is left.
 */
export function accountTurn({ thinkingTokens = 0, outputTokens = 0, ceilingTokens } = {}) {
  const ceiling = Number(ceilingTokens);
  if (!Number.isFinite(ceiling) || ceiling <= 0) throw new Error('CEILING_REQUIRED');
  const thinking = Math.max(0, Math.floor(Number(thinkingTokens) || 0));
  const output = Math.max(0, Math.floor(Number(outputTokens) || 0));
  const used = thinking + output;
  return {
    schema: TURN_BUDGET_SCHEMA,
    // THE RECEIPT SHOWS REASONING VOLUME. It is never folded away.
    thinking_tokens: thinking,
    output_tokens: output,
    used_tokens: used,
    ceiling_tokens: ceiling,
    headroom_tokens: ceiling - used,
    over_ceiling: used > ceiling,
    reason: used > ceiling ? 'OUTPUT_CEILING_EXCEEDED' : null,
  };
}

/** What is left for the answer once reasoning has been charged. */
export function outputAllowance({ ceilingTokens, thinkingTokens = 0 } = {}) {
  const ceiling = Number(ceilingTokens);
  if (!Number.isFinite(ceiling) || ceiling <= 0) throw new Error('CEILING_REQUIRED');
  const thinking = Math.max(0, Math.floor(Number(thinkingTokens) || 0));
  const remaining = Math.max(0, ceiling - thinking);
  return {
    schema: TURN_BUDGET_SCHEMA,
    ceiling_tokens: ceiling,
    thinking_tokens: thinking,
    allowance_tokens: remaining,
    exhausted: remaining === 0,
    reason: remaining === 0 ? 'THINKING_CONSUMED_THE_CEILING' : null,
  };
}
