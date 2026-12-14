/**
 * The mark: a turn's measured cost, and a fingerprint of it.
 *
 * A local model is fast, quiet and invisible. Ten seconds of waiting looks
 * exactly like a hung program, and the numbers that would tell the truth -
 * how long it took, how many tokens, at what rate, what was touched - were
 * collected by the runtime and then dropped on the floor. The mark puts them
 * back in a form that can be read at a glance and compared turn to turn.
 *
 * The fingerprint is a 32-bit FNV-1a digest of the turn's own MEASUREMENTS:
 * the model, the build, the per-call timings and token counts, the tools that
 * ran and the total. The same work always draws the same mark; different work
 * does not. The run id is shown but NOT hashed: the mark is about the work,
 * not about the occurrence.
 *
 * It is a fingerprint, not a signature and not a security claim. 32 bits is
 * enough to tell two turns apart at a glance and is far too little to
 * authenticate anything.
 *
 * This module is the single source of the mark's facts. The UI renders what
 * is computed here, and the session log carries it, so a mark survives a
 * reload and every surface tells the same story about the same turn.
 */

/** FNV-1a, 32 bit. Small, stable, and identical in every runtime. */
export function fnv1a(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : null);

/**
 * Build the mark's facts from a finished turn.
 *
 * Everything here is read from the turn's own measurements. Nothing is
 * estimated and nothing is invented: a turn whose engine never answered has
 * no rate, and says so.
 */
export function buildMarkFacts(reply) {
  const eng = reply?.engine || {};
  const data = reply?.data || {};
  const timings = data.timings || {};
  const calls = Array.isArray(timings.model_calls) ? timings.model_calls : [];
  const tools = Array.isArray(data.tool_calls) ? data.tool_calls : [];
  const usage = eng.usage || {};
  const engineTimings = eng.timings || {};
  const totalMs = num(timings.total_ms) || 0;

  // The fingerprint covers EVERY measurement the card displays. A sigil that
  // stayed the same while the rate changed would be a lie about the work.
  const fingerprint = fnv1a([
    eng.model || '',
    eng.build_id || '',
    `${usage.prompt_tokens ?? ''}:${usage.completion_tokens ?? ''}:${usage.total_tokens ?? ''}`,
    `${engineTimings.tokens_per_sec ?? ''}:${engineTimings.ttft_ms ?? ''}:${engineTimings.prompt_ms ?? ''}:${engineTimings.decode_ms ?? ''}`,
    calls.map((c) => `${c?.step}:${c?.ms}:${c?.prompt_tokens}:${c?.completion_tokens}`).join(';'),
    tools.map((t) => `${t?.tool}:${t?.ok ? 1 : 0}`).join(';'),
    totalMs,
  ].join('|')).toString(16).padStart(8, '0');

  const bits = [];
  const tps = num(engineTimings.tokens_per_sec);
  if (tps !== null && tps > 0) bits.push(`${tps.toFixed(1)} tok/s`);
  if (usage.prompt_tokens != null && usage.completion_tokens != null) {
    bits.push(`${usage.prompt_tokens}→${usage.completion_tokens} tok`);
  }
  const ttft = num(engineTimings.ttft_ms);
  if (ttft !== null && ttft > 0) bits.push(`ttft ${(ttft / 1000).toFixed(2)}s`);
  if (totalMs > 0) bits.push(`turn ${(totalMs / 1000).toFixed(1)}s`);
  if (tools.length) bits.push(`${tools.length} tool${tools.length === 1 ? '' : 's'}`);
  if (!bits.length) bits.push('no measurements');

  return {
    fingerprint,
    summary: bits.join(' · '),
    model: eng.model || null,
    build: eng.build_id || null,
    run: eng.run_id || null,
    usage: {
      prompt_tokens: usage.prompt_tokens ?? null,
      completion_tokens: usage.completion_tokens ?? null,
      total_tokens: usage.total_tokens ?? null,
    },
    engine_timings: {
      tokens_per_sec: tps,
      ttft_ms: ttft,
      prompt_ms: num(engineTimings.prompt_ms),
      decode_ms: num(engineTimings.decode_ms),
    },
    calls: calls.map((c) => ({
      step: num(c?.step) ?? 0,
      ms: num(c?.ms) ?? 0,
      prompt_tokens: c?.prompt_tokens ?? null,
      completion_tokens: c?.completion_tokens ?? null,
      available: c?.available ?? null,
      reason: c?.reason ?? null,
    })),
    tools: tools.map((t) => ({
      tool: t?.tool || null,
      ok: Boolean(t?.ok),
      error: t?.error || null,
      class: t?.authority?.class ?? null,
      receipt_id: t?.receipt_id || null,
    })),
    total_ms: totalMs,
  };
}
