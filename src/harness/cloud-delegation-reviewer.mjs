// THE CLOUD DELEGATION REVIEWER - D1/ASK on a real hosted cloud model.
//
// D88 wired D1 around the resident routes with the declared no-egress fixture.
// This module is the real route: an operator-enabled cloud slot, a model from
// that provider's own discovered catalogue, the product's own transport, meter
// and harness seam. It serves two callers:
//
//   * createCloudDelegationReviewer - the advisor-style review: the WHOLE
//     conversation is the reviewer's question at the four advisor triggers.
//   * askCloudDelegation - the model-initiated ask (Delegation Mode stage 2):
//     the local model calls the cloud_ask capability with one bounded question;
//     the cloud model receives the whole durable conversation and the question,
//     and the answer returns as a tool result with its receipt.
//
// WHAT STAYS TRUE:
//   * the main model is never switched (advisor.mjs);
//   * the mission receipt's OBJECTIVE stays generic: the conversation travels
//     inside the prompt the provider sees and never inside the objective, so
//     the persisted receipt carries counts and the verdict, not the transcript;
//   * the gate is the cloud route's gate: slot enabled, credential present,
//     model discovered. A model that was never discovered is refused by name;
//   * an empty answer or a provider refusal is a failed call, never a pass;
//   * D0 remains the default; this module only runs when D1/ASK is on.

import path from 'node:path';
import { CIPHER_HOME } from '../config.mjs';
import { cloudProviderSlots, slotById, credentialState } from '../cloud/providers.mjs';
import { readProviderState, readRateTable } from '../cloud/state.mjs';
import { createCloudTransport } from '../cloud/transport.mjs';
import { createMeter } from '../cloud/meter.mjs';
import { createCloudModelProvider } from '../cloud/provider.mjs';
import fs from 'node:fs';
import { createHarnessService } from './service.mjs';
import { EvidenceWriter } from './evidence.mjs';
import * as specialist from '../delegation/specialist-adapter.mjs';
import { compactStage1 } from './compaction.mjs';

export const CLOUD_DELEGATION_REVIEWER_SCHEMA = 'cipher-cloud-delegation-reviewer/1';

// THE OBJECTIVES ARE GENERIC ON PURPOSE. The seam writes the objective into its
// mission receipt; the conversation must never persist there.
export const REVIEW_OBJECTIVE = 'Review the whole conversation and return a delegation verdict.';
export const REVIEW_ACCEPTANCE = ['The first line is APPROVE, CONCERN or BLOCK.', 'At most three short sentences follow.'];
export const CLOUD_ASK_OBJECTIVE = 'Answer the local model question from the whole conversation and return the answer text.';
export const CLOUD_ASK_ACCEPTANCE = ['The answer addresses the question directly in plain text.', 'No tools are called.'];

// Which discovered model a call prefers when the operator named none. The
// discovery receipt is still the authority: a model that is not in that
// provider's own catalogue is never used.
export const DELEGATION_MODEL_PREFERENCE = Object.freeze([
  'MiniMax-M4',
  'MiniMax-M3.1-Flash',
  'qwen/qwen4-35b-a3b',
  'moonshotai/kimi-k3.1-pro',
  'DeepSeek-V4.1-Flash',
  'Qwen3.8-27B',
  'z-ai/glm-5.3-flash',
  'MiniMax-M3',
]);

// THE SAME MODE READING runWithDelegation USES FOR ITS ENV DEFAULT.
export function delegationMode(env = process.env) {
  const raw = String((env && env.CIPHER_DELEGATION_MODE) || 'OFF').trim().toUpperCase();
  if (raw === 'D1' || raw === 'ASK' || raw === '1') return 'ASK';
  if (!raw || raw === 'D0' || raw === 'OFF' || raw === '0') return 'OFF';
  return raw;
}

function cloudPaths() {
  return {
    stateFile: process.env.CIPHER_CLOUD_PROVIDER_STATE || path.join(CIPHER_HOME, 'state', 'cloud', 'providers.json'),
    receiptsFile: process.env.CIPHER_CLOUD_RECEIPTS || path.join(CIPHER_HOME, 'state', 'cloud', 'receipts.jsonl'),
    ratesFile: process.env.CIPHER_CLOUD_RATES || path.join(CIPHER_HOME, 'state', 'cloud', 'rates.json'),
  };
}

function latestDiscovery(receiptsFile, providerId) {
  let records = [];
  try { records = new EvidenceWriter(receiptsFile).read(); } catch { records = []; }
  const found = records.filter((record) => record && record.kind === 'discovery' && record.provider === providerId);
  return found.length ? found[found.length - 1] : null;
}


// ALL MODELS AVAILABLE FOR THE OPERATOR PICKER (Delegation Mode D1): every model
// in the latest discovery receipt of every READY slot (enabled + credential).
// The picker lists them so the operator chooses whom the question goes to.
export const CLOUD_MODEL_ALIASES = Object.freeze({ 'minimax|DeepSeek-Flash': 'DeepSeek-Flash-1214' });
export function listCloudModelOptions({ env = process.env } = {}) {
  const { stateFile, receiptsFile } = cloudPaths();
  const state = readProviderState(stateFile);
  const options = [];
  for (const slot of cloudProviderSlots()) {
    const slotState = state.slots[slot.id];
    if (!slotState || slotState.enabled !== true) continue;
    if (!credentialState(slot, env).present) continue;
    const discovery = latestDiscovery(receiptsFile, slot.id);
    const models = discovery && Array.isArray(discovery.models) ? discovery.models : [];
    for (const model of models) {
      const key = slot.id + '|' + model;
      options.push({ key, slot: slot.id, model, label: slot.id + ' · ' + (CLOUD_MODEL_ALIASES[key] || model) });
    }
  }
  return options;
}

// The option a picker should start on: the owner's usual pick when it is
// available (DeepSeek-Flash-1214 on minimax), otherwise the first model.
export function recommendedCloudOptionKey(options = []) {
  const list = Array.isArray(options) ? options : [];
  const preferred = 'minimax|DeepSeek-Flash';
  return list.some((option) => option.key === preferred) ? preferred : (list[0] ? list[0].key : null);
}

// THE GATE, IN THE CLOUD ROUTE'S OWN WORDS. A named slot that is not ready is
// refused by name, never silently swapped for another slot or the fixture.
export function selectCloudReviewTarget({ slotId = null, model = null, env = process.env } = {}) {
  const { stateFile, receiptsFile } = cloudPaths();
  const state = readProviderState(stateFile);
  if (slotId) {
    const slot = slotById(slotId);
    if (!slot) return { ok: false, reason: 'UNKNOWN_PROVIDER_SLOT', detail: String(slotId) };
    const slotState = state.slots[slot.id];
    if (!slotState || slotState.enabled !== true) return { ok: false, reason: 'PROVIDER_DISABLED', detail: slot.id };
    if (!credentialState(slot, env).present) return { ok: false, reason: 'PROVIDER_CREDENTIAL_ABSENT', detail: slot.key_env };
    const discovery = latestDiscovery(receiptsFile, slot.id);
    const models = discovery && Array.isArray(discovery.models) ? discovery.models : [];
    if (!models.length) return { ok: false, reason: 'NO_DISCOVERY_RECEIPT', detail: slot.id };
    if (model && !models.includes(model)) return { ok: false, reason: 'MODEL_NOT_DISCOVERED', detail: model };
    const chosen = model || DELEGATION_MODEL_PREFERENCE.find((id) => models.includes(id)) || models[0] || null;
    if (!chosen) return { ok: false, reason: 'MODEL_NOT_DISCOVERED', detail: 'EMPTY_CATALOGUE' };
    return { ok: true, slot, slotState, model: chosen, discovery };
  }
  // NO SLOT NAMED IS A REFUSAL BY NAME. Selecting the first ready slot would
  // send the whole conversation to a cloud model the operator never chose.
  return {
    ok: false,
    reason: 'DELEGATION_SLOT_REQUIRED',
    detail: model ? String(model) : null,
  };
}

// EFFORT AND CONTEXT ARE EXPLICIT OR NOT_SET. A value the operator did not
// configure is reported as NOT_SET in the request to the transport and in the
// receipt, never silently defaulted.
function reviewerSetting(value) {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  if (!text || text === 'NOT_SET') return null;
  return text;
}

function reviewerMaxTokens(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : null;
}

// THE CLOUD PROMPT BUDGET. The conversation is the reviewer's question, so
// the WHOLE conversation still travels: every item stays present, in order,
// with its kind and id. What changes is the SIZE of an oversized tool output:
// the full bytes are archived to a local file and the item carries a one-line
// path receipt instead, so the same payload is not re-sent (and re-billed) on
// every review. Errors and control states are never touched (compactStage1
// protects them), the latest five tool rounds are protected, and no model call
// is made to do this. A small conversation is byte-for-byte what it was.
// The limit is lower than the harness-wide 256 KiB because a cloud prompt is
// paid per token: a 16 KiB tool output is already a large bill to repeat.
export const CLOUD_PROMPT_TOOL_OUTPUT_LIMIT_BYTES = 16 * 1024;

export function budgetCloudConversation(items = [], { archiveDir = null } = {}) {
  const list = Array.isArray(items) ? items : [];
  const dir = archiveDir || path.join(CIPHER_HOME, 'state', 'compaction', 'cloud-prompts');
  try {
    fs.mkdirSync(dir, { recursive: true });
    const mapped = list.map((raw, index) => {
      const item = raw && typeof raw === 'object' ? raw : {};
      const kind = String(item.kind || 'item');
      return { id: String(item.id || ('item-' + index)), kind, text: String(item.text === undefined || item.text === null ? '' : item.text), index };
    });
    let round = 0;
    for (const item of mapped) {
      if (item.kind === 'tool_output') { round += 1; item.round = round; } else item.round = null;
    }
    const result = compactStage1({ items: mapped, archiveDir: dir, thresholdBytes: CLOUD_PROMPT_TOOL_OUTPUT_LIMIT_BYTES });
    let changed = 0;
    const out = result.items.map((item) => {
      if (item.archived === true) changed += 1;
      return { id: item.id, kind: item.kind, text: item.text };
    });
    return { items: out, archived: changed, archived_bytes: result.archived_bytes || 0, prefix_unchanged: result.prefix_unchanged, model_calls: 0 };
  } catch {
    // Archiving is an optimisation; a refused write must never break the call.
    return { items: list.map((raw, index) => { const item = raw && typeof raw === 'object' ? raw : {}; return { id: String(item.id || ('item-' + index)), kind: String(item.kind || 'item'), text: String(item.text === undefined || item.text === null ? '' : item.text) }; }), archived: 0, archived_bytes: 0, prefix_unchanged: true, model_calls: 0 };
  }
}

function conversationLines(lines, items) {
  for (let i = 0; i < items.length; i += 1) {
    const item = items[i] && typeof items[i] === 'object' ? items[i] : {};
    lines.push('--- [' + i + '] ' + String(item.kind || 'item') + ' (' + String(item.id || '') + ')');
    lines.push(String(item.text === undefined || item.text === null ? '' : item.text));
  }
}

// THE REVIEW QUESTION. The advisor request carries the whole durable
// conversation in order; it is rendered for the cloud model here, oldest item
// first.
export function buildCloudReviewPrompt(request) {
  const items = budgetCloudConversation(Array.isArray(request && request.conversation) ? request.conversation : []).items;
  const lines = [];
  lines.push('You are the cloud reviewer for Cipher Delegation Mode (D1 ASK).');
  lines.push('The local model on this machine asked you to review its WHOLE conversation before it continues.');
  lines.push('Trigger: ' + String((request && request.trigger) || 'unknown'));
  lines.push('Main model (unchanged): ' + String((request && request.main_model) || 'unknown'));
  lines.push('Conversation, oldest first (' + items.length + ' items; kinds: user, assistant, tool_output, error, control):');
  conversationLines(lines, items);
  lines.push('---');
  lines.push('Answer in plain text. First line exactly one word: APPROVE, CONCERN or BLOCK.');
  lines.push('Then at most three short sentences of notes on the most important risk or next step. Do not call tools. Do not repeat the transcript.');
  return lines.join('\n');
}

// THE MODEL-INITIATED QUESTION (Delegation Mode stage 2). One bounded question
// from the local model, with the whole durable conversation as context.
export function buildCloudQuestionPrompt({ question = '', conversation = [] } = {}) {
  const items = budgetCloudConversation(Array.isArray(conversation) ? conversation : []).items;
  const lines = [];
  lines.push('You are the cloud delegate for Cipher Delegation Mode (D1 ASK).');
  lines.push('The local model on this machine asked you one bounded question. The whole durable conversation is provided as context.');
  lines.push('Conversation, oldest first (' + items.length + ' items; kinds: user, assistant, tool_output, error, control):');
  conversationLines(lines, items);
  lines.push('---');
  lines.push('Question:');
  lines.push(String(question === undefined || question === null ? '' : question).trim());
  lines.push('---');
  lines.push('Answer in plain text, concisely (at most 120 words). Do not call tools.');
  return lines.join('\n');
}

// THE VERDICT. The word on the first line is the verdict; anything else the
// model said on that line and below is the notes. A model that answers in
// prose is kept as its text, never coerced into a verdict word it did not say.
export function parseCloudVerdict(text) {
  const raw = String(text === undefined || text === null ? '' : text).trim();
  if (!raw) return { verdict: null, notes: null };
  const lines = raw.split(/\r?\n/);
  const firstLine = String(lines[0] || '').replace(/^[\s>#*_-]+/, '').trim();
  const tail = lines.slice(1).join('\n').trim();
  const direct = /^(APPROVE|CONCERN|BLOCK)\b[\s:.\-]*(.*)$/i.exec(firstLine);
  const labelled = direct ? null : /^(?:verdict|decision)\s*[:\-]\s*(APPROVE|CONCERN|BLOCK)\b[\s:.\-]*(.*)$/i.exec(firstLine);
  const hit = direct || labelled;
  if (hit) {
    const rest = String(hit[2] || '').trim();
    const notes = [rest, tail].filter((part) => part).join('\n').trim();
    return { verdict: String(hit[1]).toUpperCase(), notes: notes || null };
  }
  return { verdict: raw.slice(0, 400), notes: null };
}

// ONE SEAM RUN, ONE GENERIC OBJECTIVE. The prompt is the provider's own
// mission goal override; the seam receipt carries the generic objective only.
async function runCloudPrompt({
  prompt, objective, acceptance,
  slotId = null, model = null, service = null, createTransport = null,
  effort = null, context = null, maxTokens = null,
} = {}) {
  const target = selectCloudReviewTarget({ slotId, model });
  if (!target.ok) return { ok: false, error: target.reason, detail: target.detail ?? null };
  const { slot, slotState, model: modelId } = target;
  const { receiptsFile, ratesFile } = cloudPaths();
  const effortSet = reviewerSetting(effort);
  const contextSet = reviewerSetting(context);
  const maxTokensSet = reviewerMaxTokens(maxTokens);
  const effortValue = effortSet === null ? 'NOT_SET' : effortSet;
  const contextValue = contextSet === null ? 'NOT_SET' : contextSet;
  const rawTransport = (typeof createTransport === 'function' ? createTransport : createCloudTransport)({ slot });
  // THE REVIEWER'S OWN SETTINGS TRAVEL WITH THE CALL. When configured they are
  // sent to the transport; when not, the transport call and the receipt say
  // NOT_SET instead of claiming a default nobody configured.
  const transport = {
    chat: (args = {}) => {
      const payload = { ...(args && typeof args === 'object' ? args : {}), effort: effortValue, context: contextValue };
      if (maxTokensSet !== null) payload.max_tokens = maxTokensSet;
      return rawTransport.chat(payload);
    },
    egress: () => (typeof rawTransport.egress === 'function' ? rawTransport.egress() : { state: 'NONE', host: null }),
    base_url: () => (typeof rawTransport.base_url === 'function' ? rawTransport.base_url() : null),
  };
  const meter = createMeter({
    model: modelId,
    unit: slot.billing_unit,
    ceiling: slotState.ceiling,
    rates: readRateTable(ratesFile),
  });
  const inner = createCloudModelProvider({ slot, model: modelId, transport, meter, tools: [] });
  // THE CONVERSATION TRAVELS IN THE PROMPT THE PROVIDER SEES, NOT IN THE
  // MISSION OBJECTIVE. runMission writes the objective into its receipt; the
  // provider reads mission.goal, so the override happens only here.
  const provider = {
    schema: inner.schema,
    id: inner.id,
    egress: inner.egress,
    executing_identity: inner.executing_identity,
    identity: inner.identity,
    spend: () => inner.spend(),
    get real_model() { return inner.real_model; },
    get model_result() { return inner.model_result; },
    get refusal() { return inner.refusal; },
    next: (args) => inner.next({
      ...(args && typeof args === 'object' ? args : {}),
      mission: { ...((args && args.mission) || {}), goal: prompt, acceptance },
    }),
  };
  const bound = service || createHarnessService({
    receipts: new EvidenceWriter(receiptsFile),
    resolveRoute: specialist.resolveOwnedRoute,
  });
  const result = await bound.runMission({
    objective,
    acceptance_criteria: [acceptance && acceptance.length ? String(acceptance[acceptance.length - 1]) : 'a bounded answer is returned'],
    model: {
      id: modelId,
      tier: 'cloud',
      execution: 'remote',
      role: 'cloud_candidate',
      qualification_scope: 'CLOUD_TIER_DISCOVERED',
      hosted_api_id: modelId,
    },
    tier: 'cloud',
    execution: 'remote',
    provider,
  });
  if (!result || result.ok !== true) {
    return { ok: false, error: (result && result.error) ? result.error : 'CLOUD_DELEGATION_FAILED', result };
  }
  return {
    ok: true, result, slot, modelId,
    effort: effortValue, context: contextValue,
    effort_state: effortSet === null ? 'NOT_SET' : 'SET',
    context_state: contextSet === null ? 'NOT_SET' : 'SET',
    max_tokens: maxTokensSet,
  };
}

export function createCloudDelegationReviewer({
  slotId = null,
  model = null,
  service = null,
  createTransport = null,
  effort = null,
  context = null,
  maxTokens = null,
  now = () => new Date().toISOString(),
} = {}) {
  const reviewer = async function cloudDelegationReview(request) {
    const prompt = buildCloudReviewPrompt(request);
    const asked = request && request.reviewer && typeof request.reviewer === 'object' ? request.reviewer : {};
    const run = await runCloudPrompt({
      prompt, objective: REVIEW_OBJECTIVE, acceptance: REVIEW_ACCEPTANCE,
      slotId: slotId ?? process.env.CIPHER_DELEGATION_SLOT ?? null,
      model: model ?? process.env.CIPHER_DELEGATION_MODEL ?? null,
      effort: reviewerSetting(asked.effort) ?? reviewerSetting(effort ?? process.env.CIPHER_DELEGATION_EFFORT ?? null),
      context: reviewerSetting(asked.context) ?? reviewerSetting(context ?? process.env.CIPHER_DELEGATION_CONTEXT ?? null),
      maxTokens: maxTokens ?? process.env.CIPHER_DELEGATION_MAX_TOKENS ?? null,
      service, createTransport,
    });
    if (!run.ok) throw new Error(run.error);
    const result = run.result;
    const parsed = parseCloudVerdict(result.run ? result.run.text : '');
    if (!parsed.verdict) throw new Error('CLOUD_REVIEW_EMPTY_VERDICT');
    return {
      verdict: parsed.verdict,
      notes: {
        schema: CLOUD_DELEGATION_REVIEWER_SCHEMA,
        reviewer: 'cloud',
        provider: 'cloud:' + run.slot.id,
        model: run.modelId,
        verdict_notes: parsed.notes,
        run_id: result.run && result.run.run_id ? result.run.run_id : null,
        usage: result.honesty ? result.honesty.usage : null,
        network_egress: result.honesty ? result.honesty.network_egress : null,
        reviewer_effort: run.effort,
        reviewer_context: run.context,
        reviewer_effort_state: run.effort_state,
        reviewer_context_state: run.context_state,
        max_tokens: run.max_tokens,
        deferred_at: now(),
      },
      delegation: result,
    };
  };
  reviewer.reviewerKind = 'cloud';
  return reviewer;
}

// THE MODEL-INITIATED ASK. Returns { ok, answer, ... } or { ok:false, error }:
// a refusal is a receipt, not an exception. Called by the cloud_ask capability.
export async function askCloudDelegation({
  question = '',
  conversation = [],
  slotId = null,
  model = null,
  service = null,
  createTransport = null,
  effort = null,
  context = null,
  maxTokens = null,
} = {}) {
  const q = String(question === undefined || question === null ? '' : question).trim();
  if (!q) return { ok: false, error: 'QUESTION_REQUIRED' };
  const prompt = buildCloudQuestionPrompt({ question: q, conversation });
  const run = await runCloudPrompt({
    prompt, objective: CLOUD_ASK_OBJECTIVE, acceptance: CLOUD_ASK_ACCEPTANCE,
    slotId: slotId ?? process.env.CIPHER_DELEGATION_SLOT ?? null,
    model: model ?? process.env.CIPHER_DELEGATION_MODEL ?? null,
    effort: effort ?? process.env.CIPHER_DELEGATION_EFFORT ?? null,
    context: context ?? process.env.CIPHER_DELEGATION_CONTEXT ?? null,
    maxTokens: maxTokens ?? process.env.CIPHER_DELEGATION_MAX_TOKENS ?? null,
    service, createTransport,
  });
  if (!run.ok) return { ok: false, error: run.error, detail: run.detail ?? null };
  const result = run.result;
  const answer = String(result.run && result.run.text ? result.run.text : '').trim();
  if (!answer) return { ok: false, error: 'CLOUD_ANSWER_EMPTY' };
  return {
    ok: true,
    answer: answer.slice(0, 4000),
    provider: 'cloud:' + run.slot.id,
    model: run.modelId,
    run_id: result.run && result.run.run_id ? result.run.run_id : null,
    usage: result.honesty ? result.honesty.usage : null,
    network_egress: result.honesty ? result.honesty.network_egress : null,
    egress_host: result.honesty ? result.honesty.egress_host : null,
    model_result: result.honesty ? result.honesty.model_result : null,
    real_model_gate: result.honesty ? result.honesty.real_model_gate : null,
    reviewer_effort: run.effort,
    reviewer_context: run.context,
    reviewer_effort_state: run.effort_state,
    reviewer_context_state: run.context_state,
    max_tokens: run.max_tokens,
  };
}
