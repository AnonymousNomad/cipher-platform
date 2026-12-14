// THE REAL CLOUD MODEL PROVIDER - a hosted model driving the harness seam.
//
// The seam's provider contract is small: next() returns either one tool
// request or a final answer. This module is the bridge between that contract
// and an OpenAI-compatible chat endpoint, and it is where the metered
// accounting happens.
//
// WHAT IT REFUSES:
//   * a call the ceiling will not allow - checked BEFORE the request;
//   * a transport refusal - the mission fails with the provider's own code;
//   * a tool call whose arguments are not JSON - never executed;
//   * the machine's context payload - only source ids and kinds travel.
//
// Every refusal stops the mission and names itself, because a provider that
// quietly returned "done" would turn a ceiling breach into a success.

import { cloudModelIdentity } from './identity.mjs';

export const CLOUD_MODEL_PROVIDER_SCHEMA = 'cipher-cloud-model-provider/1';

// A CAPABILITY THAT DECLARES ITS OWN ARGUMENTS IS OFFERED WITH THEM. A
// model that cannot see what a capability needs will call it wrong, so a tool
// entry may carry the description and the argument schema it owns; a tool that
// declares neither keeps the generic shape this module always produced.
function toolSchemas(tools) {
  return (Array.isArray(tools) ? tools : []).map((tool) => ({
    type: 'function',
    function: {
      name: tool.id,
      description: typeof tool.description === 'string' && tool.description.trim()
        ? tool.description
        : tool.capability_class + ' capability, ' + tool.execution + ' execution, egress ' + tool.egress,
      parameters: tool.parameters && typeof tool.parameters === 'object'
        ? tool.parameters
        : { type: 'object', properties: {}, additionalProperties: true },
    },
  }));
}

// THE MACHINE DOES NOT TRAVEL. A projection carries each source's payload,
// which on a local run can be this machine's workspace, git, processes and
// resources. A hosted model receives the SHAPE of the context and nothing
// else: which sources were granted, which were omitted, and what failed.
function contextSummary(projection) {
  if (!projection || typeof projection !== 'object') return { schema: null, sources: [], omitted: [] };
  return {
    schema: projection.schema || null,
    sources: (Array.isArray(projection.sources) ? projection.sources : []).map((source) => ({
      id: source.id,
      kind: source.kind,
      granted: Boolean(source.grant && source.grant.approved_by),
      error: source.error || null,
    })),
    omitted: Array.isArray(projection.omitted) ? projection.omitted : [],
  };
}

export function createCloudModelProvider({ slot, model, transport, meter, tools = [], now = () => new Date().toISOString() } = {}) {
  if (!slot || !slot.id) throw new Error('CLOUD_SLOT_REQUIRED');
  if (!model) throw new Error('CLOUD_MODEL_REQUIRED');
  if (!transport) throw new Error('CLOUD_TRANSPORT_REQUIRED');
  if (!meter) throw new Error('CLOUD_METER_REQUIRED');

  const schemas = toolSchemas(tools);
  const transcript = [];
  let pending = null;
  // HOW MANY TIMES A MODEL ACTUALLY ANSWERED. A mission refused by a rate limit
  // or a ceiling reached no model at all, and the receipt must say NOT_RUN
  // rather than record a model result that never happened.
  let answered = 0;
  const state = { refusal: null };

  const system = [
    'You are a cloud model driving the Cipher harness seam for one bounded mission.',
    'Call one tool per turn, or answer with final text when the mission is complete.',
    'Never claim an action or a result you did not perform.',
    'End with the evidence you actually observed.',
  ].join(' ');

  function spend() {
    const reading = meter.state();
    return {
      credits_spent: reading.cost.state === 'MEASURED' ? reading.cost.value : null,
      state: reading.cost.state,
      unit: reading.cost.unit,
      reason: reading.cost.reason || null,
      tokens: reading.tokens,
      calls: reading.calls,
    };
  }

  function refuse(error, detail = null, extra = {}) {
    state.refusal = { error, detail, at: now(), ...extra };
    return { done: true, text: null };
  }

  async function next({ projection, step, mission, last } = {}) {
    if (state.refusal) return { done: true, text: null };
    const verdict = meter.checkBeforeCall();
    if (!verdict.ok) return refuse(verdict.error, verdict.detail);

    // THE TOOL RESULT THE MODEL ASKED FOR. Without this the second round
    // would be blind and the final text ungrounded.
    if (pending && last) {
      transcript.push({
        role: 'assistant',
        content: pending.text || '',
        tool_calls: [{ id: pending.id, type: 'function', function: { name: pending.name, arguments: pending.args } }],
      });
      transcript.push({
        role: 'tool',
        tool_call_id: pending.id,
        name: pending.name,
        content: JSON.stringify(last.ok ? last.result : { error: last.error || 'TOOL_FAILED' }),
      });
      pending = null;
    }

    // CACHE-AWARE PREFIX. Prompt caching keys on the longest common prefix, so
    // what does not change between rounds goes FIRST and what does goes LAST.
    // Before this the step number and the context summary sat inside the first
    // user message, so every round re-sent a different second message and only
    // the system prompt could ever be cached.
    const stable = JSON.stringify({
      objective: mission && mission.goal ? mission.goal : null,
      acceptance_criteria: mission && Array.isArray(mission.acceptance) ? mission.acceptance : [],
    });
    const volatile = JSON.stringify({ step, context: contextSummary(projection) });

    const result = await transport.chat({
      model,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: stable },
        ...transcript,
        { role: 'user', content: volatile },
      ],
      tools: schemas,
    });
    if (!result.ok) {
      // THE TYPED ANSWER TRAVELS WITH THE REFUSAL. A rate limit, a usage limit
      // and an empty balance are different answers with different remedies, and
      // none of them is the model failing.
      return refuse(result.error, result.detail || null, {
        state: result.state ?? null,
        retryable: result.retryable ?? null,
        retry_after_s: result.retry_after_s ?? null,
        retry_at: result.retry_at ?? null,
        provider_code: result.provider_code ?? null,
        status: result.status ?? null,
      });
    }
    meter.record(result.usage);
    answered += 1;

    if (result.tool_calls && result.tool_calls.length) {
      const call = result.tool_calls[0];
      if (call.arguments_error) return refuse('TOOL_ARGUMENTS_NOT_JSON', call.name || null);
      if (!call.name) return refuse('TOOL_CALL_WITHOUT_NAME', null);
      pending = { id: call.id || 'call-' + step, name: call.name, args: JSON.stringify(call.arguments || {}), text: result.text };
      return { tool: call.name, args: call.arguments || {} };
    }
    return { done: true, text: result.text };
  }

  // THE IDENTITY THIS PROVIDER RUNS UNDER: provider + model + the endpoint the
  // transport resolved + the date. It is recorded on the receipt by the seam.
  const identity = cloudModelIdentity({
    provider: slot.id,
    model,
    endpoint: typeof transport.base_url === 'function' ? transport.base_url() : null,
    at: now(),
  });

  return {
    schema: CLOUD_MODEL_PROVIDER_SCHEMA,
    id: 'cloud:' + slot.id,
    get real_model() { return answered > 0; },
    get model_result() { return answered > 0 ? 'REAL_MODEL_RESULT' : 'NOT_A_MODEL_RESULT'; },
    egress: transport.egress(),
    executing_identity: () => model,
    identity: identity.ok ? identity.identity : null,
    spend,
    get refusal() { return state.refusal; },
    next,
  };
}
