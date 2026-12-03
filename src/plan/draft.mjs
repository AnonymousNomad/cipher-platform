// Model-assisted PLAN DRAFTING. This module has no tool executor and never
// invokes the Resident loop. The model can propose a plan; it cannot run one.

import { providerChat } from '../engine/provider.mjs';
import { listCapabilities } from '../workstation/index.mjs';
import { createRevision } from './store.mjs';
import { sanitizeTraceValue } from '../execution-trace.mjs';

const MAX_DRAFT_CHARS = 100000;

function fail(code, message, detail = null) {
  const error = new Error(message || code);
  error.code = code;
  if (detail !== null) error.detail = detail;
  throw error;
}

export function parseDraft(text) {
  const raw = String(text || '').trim();
  if (!raw || raw.length > MAX_DRAFT_CHARS) fail('PLAN_DRAFT_INVALID', 'the draft is empty or too large');
  const fenced = raw.match(/^```(?:json)?\s*([\s\S]+?)\s*```$/i);
  const source = fenced ? fenced[1].trim() : raw;
  // Some small models close each nonfinal step twice: `}\n  }, {`.
  // Normalize only that exact steps-array boundary; all other JSON stays strict.
  const normalized = source
    .replace(/("rollback"\s*:\s*"[^"]*"\s*)\}\s*\},\s*(?=\{\s*"id"\s*:)/g, '$1},')
    .replace(/("rollback"\s*:\s*"[^"]*"\s*)\}\s*\}?,?\s*(?=\])/g, '$1}');
  let parsed;
  try {
    parsed = JSON.parse(normalized);
  } catch {
    fail('PLAN_DRAFT_INVALID', 'the model did not return exactly one JSON object');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || !Array.isArray(parsed.steps)) {
    fail('PLAN_DRAFT_INVALID', 'the draft must be one object with a steps array');
  }
  return parsed;
}

export async function draftGoalPlan({
  goal,
  instructions = '',
  chat = providerChat,
  capabilities = listCapabilities(),
  revisionOf = null,
} = {}) {
  if (typeof chat !== 'function') fail('PLAN_DRAFT_UNAVAILABLE', 'no plan-drafting chat provider is configured');
  const note = String(instructions || '').trim();
  if (note.length > 4000) fail('PLAN_DRAFT_INSTRUCTIONS_TOO_LONG', 'instructions are limited to 4000 characters');
  const capabilityView = (capabilities || []).map((capability) => ({
    name: capability.name,
    description: capability.desc || '',
  }));
  const system = [
    'You are Cipher planning a bounded local engineering goal.',
    'Return EXACTLY ONE JSON object and no prose, markdown, or explanation.',
    'The object has one property: steps, an array of 1 to 12 ordered steps.',
    'Each step has: id, objective, depends_on, tools, verify, risks, rollback.',
    'Use short stable ids S1, S2, and so on. Dependencies name earlier step ids.',
    'Each tool has name and args_summary only. Never include executable args or authority_class.',
    'Use only the supplied capability names. delegate_create also requires fs_read.',
    'Every step verify must be a non-empty array of strings using the goal acceptance or its decomposition.',
    'Valid criteria include file exists, file contains, file matches, capability ran, reply contains, test passes, build succeeds, and command passes.',
    'Example of the required shape (every field is mandatory):',
    '{"steps":[{"id":"S1","objective":"Write one file","depends_on":[],"tools":[{"name":"fs_write","args_summary":"one file only"}],"verify":["file exists: example.txt"],"risks":["wrong workspace"],"rollback":"leave prior bytes untouched"}]}',
    'Never omit verify, risks, or rollback. Never return a plan without a verify array on every step.',
    'Be concise: objective <=160 chars, args_summary <=80 chars, each risk <=80 chars, rollback <=120 chars.',
    'Do not repeat the goal or capability list. Do not add commentary or extra steps.',
    'risks is a non-empty string array. rollback is a concrete non-empty string.',
    'Do not execute anything. Do not claim a result. The operator must approve the plan.',
  ].join('\n');
  const user = JSON.stringify({
    goal: {
      id: goal?.id,
      objective: goal?.objective,
      acceptance: goal?.acceptance || [],
      workspace: goal?.workspace || null,
    },
    operator_instructions: note,
    capabilities: capabilityView,
  });
  const messages = [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ];
  const options = { maxTokens: 2048, timeoutMs: 150000, stream: false, thinking: false };
  let response;
  try {
    response = await chat({ messages, ...options });
  } catch (error) {
    fail('PLAN_DRAFT_UNAVAILABLE', `plan drafting could not reach the certified model: ${String(error?.message || error).slice(0, 200)}`);
  }
  if (response?.available === false) {
    fail('PLAN_DRAFT_UNAVAILABLE', `plan drafting is unavailable: ${response?.reason || 'model unavailable'}`);
  }
  const initialDraft = String(response?.reply || '');
  try {
    const draft = parseDraft(initialDraft);
    return createRevision({ goal, steps: draft.steps, capabilities, revisionOf });
  } catch (error) {
    if (!['PLAN_DRAFT_INVALID', 'INVALID_PLAN'].includes(error.code)) throw error;
    const correction = [
      ...messages,
      { role: 'assistant', content: initialDraft },
      {
        role: 'user',
        content: `The previous draft failed with ${error.code}: ${String(error.message || error)}. Return the corrected complete JSON object only, with no prose and no extra closing braces. Include every required field on every step.`,
      },
    ];
    let repaired;
    try {
      repaired = await chat({ messages: correction, ...options });
    } catch {
      error.detail = {
        validation_error: String(error.message || error),
        initial_draft: sanitizeTraceValue(initialDraft.slice(0, 12000)),
        draft: sanitizeTraceValue(initialDraft.slice(0, 12000)),
      };
      throw error;
    }
    if (repaired?.available === false) {
      error.detail = {
        validation_error: String(error.message || error),
        initial_draft: sanitizeTraceValue(initialDraft.slice(0, 12000)),
        draft: sanitizeTraceValue(initialDraft.slice(0, 12000)),
      };
      throw error;
    }
    try {
      const draft = parseDraft(repaired?.reply);
      return createRevision({ goal, steps: draft.steps, capabilities, revisionOf });
    } catch (repairError) {
      repairError.detail = {
        validation_error: String(repairError.message || repairError),
        finish_reason: repaired?.raw?.choices?.[0]?.finish_reason ?? repaired?.raw?.finish_reason ?? null,
        initial_draft: sanitizeTraceValue(initialDraft.slice(0, 12000)),
        draft: sanitizeTraceValue(String(repaired?.reply || '').slice(0, 12000)),
        repair_attempted: true,
      };
      throw repairError;
    }
  }
}
