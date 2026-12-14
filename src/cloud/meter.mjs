// THE COST METER - what a metered cloud call actually cost.
//
// THE DEFECT THIS EXISTS TO FIX: the one real metered call this platform
// ever made recorded cost NOT_REPORTED, and the seam recorded credits_spent
// 0 for every provider. A zero that was never measured is a lie in the
// receipt, so this meter has exactly three answers:
//
//   MEASURED      - the provider reported usage and a verified rate exists;
//   NOT_REPORTED  - the provider reported no usage, or no rate is verified;
//   PARTIAL       - some calls reported usage and some did not.
//
// A ceiling that cannot be evaluated REFUSES the next call. Guessing that
// an unreported call was free is how a ceiling becomes decoration.

// A NUMBER, AND ONLY A NUMBER. Number(null) is 0 and Number('') is 0, so a
// coercing helper turns "no ceiling" and "no usage reported" into a measured
// zero - the exact lie this meter exists to prevent.
function usable(value) {
  if (typeof value !== 'number') return null;
  return Number.isFinite(value) && value >= 0 ? value : null;
}

function boundedNumber(value) {
  const n = usable(value);
  return n === null ? null : n;
}

export function createMeter({ model = null, unit = null, ceiling = {}, rates = {} } = {}) {
  const limit = { tokens: boundedNumber(ceiling.tokens), cost: boundedNumber(ceiling.cost) };
  const rate = rates && typeof rates === 'object' ? rates[model] : null;
  const rateUsable = Boolean(rate)
    && usable(rate.input_per_1m) !== null
    && usable(rate.output_per_1m) !== null
    && typeof rate.unit === 'string'
    && rate.unit.length > 0;

  let calls = 0;
  let reported = 0;
  let unreported = 0;
  let prompt = 0;
  let completion = 0;
  let cached = 0;
  let cachedReported = 0;

  function tokenState() {
    if (calls === 0) return 'MEASURED';
    if (reported === 0) return 'NOT_REPORTED';
    return unreported === 0 ? 'MEASURED' : 'PARTIAL';
  }

  function costState() {
    if (!rateUsable) return { value: null, unit: unit || null, state: 'NOT_REPORTED', reason: 'RATE_NOT_VERIFIED' };
    if (tokenState() !== 'MEASURED') return { value: null, unit: rate.unit, state: 'NOT_REPORTED', reason: 'TOKENS_NOT_REPORTED' };
    const value = (prompt / 1e6) * Number(rate.input_per_1m) + (completion / 1e6) * Number(rate.output_per_1m);
    return { value, unit: rate.unit, state: 'MEASURED', reason: null };
  }

  function record(usage) {
    calls += 1;
    const source = usage && typeof usage === 'object' ? usage : null;
    const p = source ? usable(source.prompt_tokens) : null;
    const c = source ? usable(source.completion_tokens) : null;
    // CACHE READS ARE A READING OF THEIR OWN. An OpenAI-compatible surface
    // reports them under usage.prompt_tokens_details.cached_tokens; a provider
    // that reports nothing leaves them NOT_REPORTED, never zero. The cost below
    // prices every prompt token at the input rate, because the operator's rate
    // table carries no cache-read rate - so a cached run's cost is not reduced
    // by this meter and says so in the evidence file.
    const details = source && typeof source.prompt_tokens_details === 'object' && source.prompt_tokens_details ? source.prompt_tokens_details : null;
    const cachedRead = details ? usable(details.cached_tokens) : (source ? usable(source.cached_tokens) : null);
    if (cachedRead !== null) {
      cachedReported += 1;
      cached += cachedRead;
    }
    if (p === null && c === null) {
      unreported += 1;
      return state();
    }
    reported += 1;
    prompt += p === null ? 0 : p;
    completion += c === null ? 0 : c;
    return state();
  }

  function cachedState() {
    if (calls === 0) return 'MEASURED';
    if (cachedReported === 0) return 'NOT_REPORTED';
    return cachedReported === calls ? 'MEASURED' : 'PARTIAL';
  }

  function state() {
    return {
      model,
      unit,
      calls,
      tokens: { prompt, completion, total: prompt + completion, state: tokenState(), cached, cached_state: cachedState() },
      cost: costState(),
      ceiling: { tokens: limit.tokens, cost: limit.cost },
    };
  }

  function checkBeforeCall() {
    if (limit.tokens !== null) {
      if (tokenState() !== 'MEASURED') {
        return { ok: false, error: 'CEILING_NOT_EVALUABLE', detail: { bound: 'tokens', state: tokenState() } };
      }
      const total = prompt + completion;
      if (total > limit.tokens) {
        return { ok: false, error: 'CEILING_EXCEEDED', detail: { bound: 'tokens', limit: limit.tokens, measured: total } };
      }
    }
    if (limit.cost !== null) {
      const cost = costState();
      if (cost.state !== 'MEASURED') {
        return { ok: false, error: 'CEILING_NOT_EVALUABLE', detail: { bound: 'cost', state: cost.state, reason: cost.reason } };
      }
      if (cost.value > limit.cost) {
        return { ok: false, error: 'CEILING_EXCEEDED', detail: { bound: 'cost', limit: limit.cost, measured: cost.value } };
      }
    }
    return { ok: true };
  }

  return { record, state, checkBeforeCall };
}
