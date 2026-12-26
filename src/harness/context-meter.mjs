// H3 — THE CONTEXT METER.
//
// One honest reading of where a turn's prompt sits against the window the
// platform actually runs at: used tokens (the turn's own estimate), the usable
// prompt budget, what remains, the checkpoint and the fit verdict. Built from
// the turn's window policy (window-policy.mjs) and its prompt estimate - never
// from a guess. Unknown numbers stay null and the verdict says UNKNOWN.
export const CONTEXT_METER_SCHEMA = 'cipher-context-meter/1';

export function contextMeter({ window = {}, usedTokens = null, compacted = false, trimmedItems = 0 } = {}) {
  const w = window || {};
  const usable = Number(w.usableTokens);
  const maximum = Number(w.maximumTokens);
  const reserve = Number(w.outputReserveTokens);
  const checkpoint = Number(w.checkpointAtTokens);
  const rot = Number(w.rotThresholdTokens);
  const rawUsed = usedTokens === null || usedTokens === undefined ? NaN : Number(usedTokens);
  const used = Number.isFinite(rawUsed) ? Math.max(0, Math.round(rawUsed)) : null;
  if (!Number.isFinite(usable) || usable <= 0) {
    return {
      schema: CONTEXT_METER_SCHEMA,
      available: false,
      reason: 'WINDOW_POLICY_NOT_READ',
      used_tokens: used,
      usable_tokens: null,
      remaining_tokens: null,
      percent_used: null,
      fit: 'UNKNOWN',
    };
  }
  const remaining = used === null ? null : usable - used;
  const percent = used === null ? null : Math.round((used / usable) * 1000) / 10;
  let fit = 'UNKNOWN';
  if (compacted === true) fit = 'COMPACTED';
  else if (Number(trimmedItems) > 0) fit = 'TRIMMED';
  else if (used !== null) fit = used > usable ? 'OVER' : (Number.isFinite(checkpoint) && used >= checkpoint ? 'AT_CHECKPOINT' : 'FITS');
  return {
    schema: CONTEXT_METER_SCHEMA,
    available: true,
    used_tokens: used,
    usable_tokens: usable,
    maximum_tokens: Number.isFinite(maximum) ? maximum : null,
    output_reserve_tokens: Number.isFinite(reserve) ? reserve : null,
    checkpoint_at_tokens: Number.isFinite(checkpoint) ? checkpoint : null,
    rot_threshold_tokens: Number.isFinite(rot) ? rot : null,
    remaining_tokens: remaining,
    over_tokens: remaining !== null && remaining < 0 ? -remaining : 0,
    percent_used: percent,
    fit,
  };
}
