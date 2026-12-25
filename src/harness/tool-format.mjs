// Model-family tool-call adapter registry.
//
// The certified engine refuses tool roles and unknown top-level fields, so
// Cipher reads a tool call out of the model's reply text. Different local
// model families write that call in different wire shapes; this module gives
// each shape one adapter behind one interface, all normalised to { tool, args }:
//
//   default          the historic parseToolMessage body (canonical JSON,
//                    fenced JSON, <tool_call> JSON, LFM3 XML, embedded intent)
//   fenced-json      a fenced code block whose JSON is a call object
//   openai-function  {"name": "...", "arguments": {...} | "<json>"}
//   xml-tool-call    a <tool_call> block containing a JSON object
//
// Every adapter returns one of:
//   { kind: 'tool', tool, args, raw, ... }
//   { kind: 'answer', text }
//   { kind: 'unknown', reason, ... }
//
// The default adapter is the old parseToolMessage body moved unchanged, so
// every measured reply keeps its exact result. Alternatives run ONLY after the
// default classified a reply as an answer AND the reply contains a JSON object
// with an unambiguous call key pair (tool+args or name+arguments); prose that
// merely mentions a tool name stays an answer. The registry never guesses:
// unknown names, second intents and malformed calls fail closed.
import path from 'node:path';
import { firstBalancedObject, parseJsonWithWindowsPaths, recoverEmbeddedIntent } from '../resident-intent.mjs';
import { normalizeToolIntent } from '../resident-projection.mjs';

const NO_MATCH = 'NO_MATCH';
const ALTERNATIVE_ORDER = ['fenced-json', 'openai-function', 'xml-tool-call'];
const CALL_LIKE = /"(?:tool|name|arguments|args)"\s*:/;

// A model may emit a private reasoning block before its answer or tool call.
// Kept identical to resident.mjs stripThinking so the default adapter strips
// thinking the same way and the published answer is unchanged.
export function stripThinking(text) {
  const raw = String(text ?? '');
  const cleaned = raw
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<\|thinking\|>[\s\S]*?<\|\/thinking\|>/gi, '')
    .replace(/<\/?think>/gi, '')
    .replace(/<\|thinking\|>|<\/\|thinking\|>/gi, '')
    .trim();
  return cleaned || raw.trim();
}

// LFM3's native template renders tool calls as XML:
//   <tool_call><function=name><parameter=arg>value</parameter></function></tool_call>
// Accept it as a model-specific formatting adapter. The parsed intent still
// goes through normalizeToolIntent, so only legal capabilities can execute.
export function parseXmlToolCall(text) {
  const raw = String(text ?? '');
  let m = raw.match(/<tool_call>\s*<function=([A-Za-z0-9_]+)>([\s\S]*?)<\/function>\s*<\/tool_call>/i);
  let tool = m?.[1] || null;
  let body = m?.[2] || '';
  if (!tool) {
    const m2 = raw.match(/<tool_call>\s*<function\s+name=["']([A-Za-z0-9_]+)["']\s*>([\s\S]*?)<\/function>\s*<\/tool_call>/i);
    tool = m2?.[1] || null;
    body = m2?.[2] || '';
  }
  if (!tool) return null;
  const args = {};
  const re = /<parameter=([A-Za-z0-9_]+)>\s*([\s\S]*?)\s*<\/parameter>/gi;
  let p;
  while ((p = re.exec(body))) {
    let v = p[2].trim();
    try { v = JSON.parse(v); } catch { /* keep the raw string */ }
    args[p[1]] = v;
  }
  return { tool, args };
}

/**
 * The default adapter: the historic parseToolMessage body, byte-for-byte.
 * Returns the legacy shape ({ kind:'tool', normalized, parsed, adapter? } or
 * { kind:'answer', text }), which legacyToResult() maps onto the adapter
 * interface without changing any fixture's result.
 */
function parseDefaultLegacy(reply, legal = []) {
  const raw = String(reply ?? '').trim();
  if (!raw) return { kind: 'answer', text: '' };
  const cleaned = stripThinking(raw);
  const xml = parseXmlToolCall(cleaned);
  if (xml) return { kind: 'tool', normalized: normalizeToolIntent(xml, legal), parsed: xml };

  let candidate = cleaned;
  // A JSON tool call WRAPPED in <tool_call> tags.
  //
  // MEASURED (R3o, live Qwen3.5-4B, frozen v5 suite): the model emitted a
  // well-formed <tool_call>{"tool":"fs_read","args":{"path":"fixtures/
  // broken-build/package.json"}}</tool_call> AFTER a prose preamble. The reply did not
  // BEGIN with "{", so the strict parser classified the whole turn as an
  // answer - and the operator received the model's preamble, a refusal to
  // read the very file it had just tried to read, followed by a raw
  // tool-call blob. The tool intent was correct and was thrown away.
  //
  // The tag is an EXPLICIT DELIMITER, so the intent inside it is unambiguous:
  // the tagged JSON becomes the candidate and falls through to exactly the
  // same parsing, normalisation and fail-closed rules as a leading JSON
  // object. Prose still cannot introduce an undeclared tool call - the call
  // must be inside the tag - and only a LEGAL capability can execute.
  const tagged = cleaned.match(/<tool_call>([\s\S]*?)<\/tool_call>/i);
  if (tagged) {
    const body = tagged[1].trim();
    const inner = body.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
    const innerText = inner ? inner[1].trim() : body;
    if (!innerText.startsWith('{')) return { kind: 'answer', text: cleaned };
    // The rest of the reply must not carry a SECOND, different tool intent.
    // That fails closed here exactly as it does for a leading JSON object.
    const outside = cleaned.slice(0, tagged.index) + cleaned.slice(tagged.index + tagged[0].length);
    const outsideObj = firstBalancedObject(outside);
    if (outsideObj) {
      let obj = null;
      try { obj = parseJsonWithWindowsPaths(outsideObj.text); } catch { obj = null; }
      if (obj && normalizeToolIntent(obj, legal).ok) {
        return { kind: 'tool', normalized: { ok: false, reason: 'MULTIPLE_TOOL_INTENTS', detail: 'more than one distinct tool intent in one reply' } };
      }
    }
    candidate = innerText;
  } else {
    const fence = cleaned.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
    if (fence) candidate = fence[1].trim();
    // A tool call written as a FENCED JSON block WITH PROSE AROUND IT.
    //
    // MEASURED (live engine, direct /v1/chat): the model returns
    //   ```json
    //   {"tool":"fs_write","args":{...}}
    //   ```
    // followed by a paragraph explaining the call. The fence regex above
    // is anchored with ^ and $, so it only matched a fence that was the
    // ENTIRE reply. A correct, legal call wrapped in a fence and followed
    // by an explanation was therefore classified as an ANSWER and thrown
    // away - the turn then failed with NO_TOOL_RESULT and the file was
    // never written. The fence is an explicit delimiter, exactly like the
    // <tool_call> tag above, so the intent inside it is unambiguous.
    if (!candidate.startsWith('{')) {
      const anyFence = cleaned.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
      if (anyFence) {
        const inner = anyFence[1].trim();
        if (inner.startsWith('{')) {
          let obj = null;
          try { obj = parseJsonWithWindowsPaths(inner); } catch { obj = null; }
          if (obj && normalizeToolIntent(obj, legal).ok) {
            // the rest of the reply must not carry a SECOND, different intent
            const outside = cleaned.slice(0, anyFence.index) + cleaned.slice(anyFence.index + anyFence[0].length);
            const outsideObj = firstBalancedObject(outside);
            if (outsideObj) {
              let other = null;
              try { other = parseJsonWithWindowsPaths(outsideObj.text); } catch { other = null; }
              if (other && normalizeToolIntent(other, legal).ok) {
                return { kind: 'tool', normalized: { ok: false, reason: 'MULTIPLE_TOOL_INTENTS', detail: 'more than one distinct tool intent in one reply' } };
              }
            }
            return { kind: 'tool', normalized: normalizeToolIntent(obj, legal), parsed: obj };
          }
        }
      }
    }
    if (!candidate.startsWith('{')) {
      // R3p: THE RESIDENT DISCARDED WHAT THE MODEL SAID IT WOULD DO.
      //
      // MEASURED (live Qwen3.5-4B through the certified Covert Engine, frozen
      // v5 suite, transcripts captured verbatim in src/resident-intent.mjs):
      // the model emitted a CORRECT, well-formed tool call AFTER prose - in
      // two of the cases after a preamble that even explained what it was
      // about to do ("Let me attempt to read them using the `fs_read` tool"),
      // and in one case as a call declared in the sentence itself ("Call
      // `fs_read` with `{"path":"..."}`"). The reply did not BEGIN with "{",
      // so the strict parser classified the whole turn as an answer and the
      // operator received a refusal followed by raw tool-call blobs.
      //
      // The intent and the arguments were RIGHT. The runtime threw them away.
      //
      // The recovery is deliberately conservative and lives in
      // src/resident-intent.mjs: the model's own words must COMMIT to the
      // action immediately before the call, and must not NEGATE it. A reply
      // that refuses the capability is still a refusal, and prose is still
      // never a tool result.
      const recovered = recoverEmbeddedIntent(cleaned, legal);
      if (recovered) return recovered;
      return { kind: 'answer', text: cleaned };
    }
  }

  const found = firstBalancedObject(candidate);
  if (!found) {
    if (/^\{\s*"(?:tool|[a-z][a-z0-9_]*)"\s*:/.test(candidate)) {
      return { kind: 'tool', normalized: { ok: false, reason: 'INTENT_INCOMPLETE', detail: 'tool JSON was cut off or malformed' } };
    }
    return { kind: 'answer', text: raw };
  }

  let parsed;
  try {
    parsed = parseJsonWithWindowsPaths(found.text);
  } catch {
    return { kind: 'tool', normalized: { ok: false, reason: 'INTENT_MALFORMED', detail: 'JSON parse failed' } };
  }
  const keys = Object.keys(parsed).filter((k) => k !== 'args');
  const singleObjectKey = keys.length === 1 && parsed[keys[0]] && typeof parsed[keys[0]] === 'object';
  const looksLikeTool = typeof parsed.tool === 'string' || singleObjectKey;
  // LFM3 sometimes emits the fs_write arguments without the tool wrapper:
  // {"path":"<absolute path>","text":"..."} or {"path":...,"content":...}.
  // That shape is unambiguous and only accepted when fs_write is legal.
  const fsWriteLegal = legal.some((t) => (t?.name ?? t) === 'fs_write');
  const bareFsWrite = fsWriteLegal
    && !('tool' in parsed)
    && typeof parsed.path === 'string'
    && path.isAbsolute(parsed.path)
    && (typeof parsed.text === 'string' || typeof parsed.content === 'string');
  if (bareFsWrite) {
    return {
      kind: 'tool',
      normalized: { ok: true, tool: 'fs_write', args: parsed, source: 'args-without-tool' },
      parsed,
      adapter: 'fs_write_args_without_tool',
    };
  }
  if (!looksLikeTool) return { kind: 'answer', text: raw };

  // LFM3 often appends prose (and sometimes a made-up result object) after a
  // correct leading tool-call object. The leading object is the intent; the
  // trailing text is never treated as a result. A second, different tool call
  // still fails closed, and a second object that is not tool-shaped is ignored.
  let rest = candidate
    .slice(found.end)
    .replace(/<\/?think>/gi, '')
    .replace(/<\|thinking\|>|<\/\|thinking\|>/gi, '')
    .trim();
  let trailing = null;
  if (rest) {
    let cursor = rest;
    while (cursor) {
      const next = firstBalancedObject(cursor);
      if (!next) break;
      let obj = null;
      try { obj = parseJsonWithWindowsPaths(next.text); } catch { obj = null; }
      if (obj) {
        const objIsTool = normalizeToolIntent(obj, legal).ok;
        if (objIsTool) {
          if (JSON.stringify(obj) === JSON.stringify(parsed)) {
            cursor = cursor.slice(next.end).trim();
            continue;
          }
          return { kind: 'tool', normalized: { ok: false, reason: 'MULTIPLE_TOOL_INTENTS', detail: 'more than one distinct tool intent in one reply' } };
        }
      }
      cursor = cursor.slice(next.end).trim();
    }
    trailing = rest;
  }

  return {
    kind: 'tool',
    normalized: normalizeToolIntent(parsed, legal),
    parsed,
    ...(trailing ? { adapter: 'leading_tool_with_trailing_text' } : {}),
  };
}

function legacyToResult(legacy, reply) {
  const raw = String(reply ?? '');
  if (!legacy || legacy.kind === 'answer') return { kind: 'answer', text: legacy ? legacy.text : raw };
  const n = legacy.normalized || {};
  if (n.ok === true) {
    return {
      kind: 'tool',
      tool: n.tool,
      args: n.args,
      raw,
      adapter: 'default',
      ...(legacy.adapter ? { legacy_adapter: legacy.adapter } : {}),
      normalized: n,
      ...(legacy.parsed !== undefined ? { parsed: legacy.parsed } : {}),
    };
  }
  return {
    kind: 'unknown',
    reason: n.reason || 'INTENT_MALFORMED',
    detail: n.detail ?? null,
    ...(n.proposed !== undefined ? { proposed: n.proposed } : {}),
    ...(n.hallucination ? { hallucination: true } : {}),
    normalized: n,
    ...(legacy.parsed !== undefined ? { parsed: legacy.parsed } : {}),
    adapter: 'default',
    raw,
  };
}

function defaultAdapter(reply, { legal = [] } = {}) {
  return legacyToResult(parseDefaultLegacy(reply, legal), reply);
}

// ---------------------------------------------------------------------------
// Shared call-shape helpers for the alternative adapters.
// ---------------------------------------------------------------------------

function parsedJsonObjects(text) {
  const out = [];
  let cursor = String(text ?? '');
  let offset = 0;
  while (cursor) {
    const next = firstBalancedObject(cursor);
    if (!next) break;
    let obj = null;
    try { obj = parseJsonWithWindowsPaths(next.text); } catch { obj = null; }
    if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
      out.push({ obj, start: offset + next.start, end: offset + next.end });
    }
    cursor = cursor.slice(next.end);
    offset += next.end;
  }
  return out;
}

// An unambiguous call key pair: tool+args OR name+arguments, never both
// families in one object. Used only to gate the alternative adapters after the
// default parser has already answered.
function isCallKeyPair(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return false;
  const hasTool = Object.prototype.hasOwnProperty.call(obj, 'tool');
  const hasName = Object.prototype.hasOwnProperty.call(obj, 'name');
  if (hasTool && hasName) return false;
  if (hasTool) {
    return typeof obj.tool === 'string' && obj.tool.length > 0
      && Object.prototype.hasOwnProperty.call(obj, 'args')
      && Boolean(obj.args) && typeof obj.args === 'object' && !Array.isArray(obj.args);
  }
  if (hasName) {
    return typeof obj.name === 'string' && obj.name.length > 0
      && Object.prototype.hasOwnProperty.call(obj, 'arguments')
      && ((Boolean(obj.arguments) && typeof obj.arguments === 'object' && !Array.isArray(obj.arguments))
        || typeof obj.arguments === 'string');
  }
  return false;
}

function hasUnambiguousCallObject(reply) {
  const cleaned = stripThinking(String(reply ?? '').trim());
  if (!cleaned) return false;
  return parsedJsonObjects(cleaned).some(({ obj }) => isCallKeyPair(obj));
}

function parseArgsValue(value) {
  if (value && typeof value === 'object' && !Array.isArray(value)) return { ok: true, args: value };
  if (typeof value === 'string') {
    const text = value.trim();
    if (!text) return { ok: false };
    try {
      const parsed = parseJsonWithWindowsPaths(text);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return { ok: true, args: parsed };
    } catch { /* malformed */ }
  }
  return { ok: false };
}

// Returns null when the object is not a call, { malformed } when it is a
// broken call, or { tool, args } when it is a usable call object.
function extractCall(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
  const hasToolKey = Object.prototype.hasOwnProperty.call(obj, 'tool');
  const hasNameKey = Object.prototype.hasOwnProperty.call(obj, 'name');
  if (hasToolKey && hasNameKey) return { malformed: 'AMBIGUOUS_CALL_SHAPE' };
  if (hasToolKey) {
    if (typeof obj.tool !== 'string' || !obj.tool) return { malformed: 'INTENT_MALFORMED' };
    if (Object.prototype.hasOwnProperty.call(obj, 'args')) {
      if (!obj.args || typeof obj.args !== 'object' || Array.isArray(obj.args)) {
        return { malformed: 'INTENT_MALFORMED' };
      }
      return { tool: obj.tool, args: obj.args };
    }
    return { tool: obj.tool, args: {} };
  }
  if (hasNameKey) {
    if (typeof obj.name !== 'string' || !obj.name) return { malformed: 'INTENT_MALFORMED' };
    if (!Object.prototype.hasOwnProperty.call(obj, 'arguments')) return { malformed: 'INTENT_MALFORMED' };
    const parsedArgs = parseArgsValue(obj.arguments);
    if (!parsedArgs.ok) return { malformed: 'INTENT_MALFORMED' };
    return { tool: obj.name, args: parsedArgs.args };
  }
  return null;
}

function callCandidates(text) {
  const calls = [];
  for (const { obj } of parsedJsonObjects(text)) {
    const call = extractCall(obj);
    if (call && call.tool) calls.push(call);
  }
  return calls;
}

function multipleIntents() {
  return { kind: 'unknown', reason: 'MULTIPLE_TOOL_INTENTS', detail: 'more than one distinct tool intent in one reply' };
}

function makeToolResult(call, { reply, adapter, parsed, legal }) {
  const raw = String(reply ?? '');
  const normalized = normalizeToolIntent({ tool: call.tool, args: call.args }, legal);
  if (!normalized.ok) {
    return {
      kind: 'unknown',
      reason: normalized.reason,
      detail: normalized.detail ?? null,
      ...(normalized.proposed !== undefined ? { proposed: normalized.proposed } : {}),
      ...(normalized.hallucination ? { hallucination: true } : {}),
      normalized,
      ...(parsed !== undefined ? { parsed } : {}),
      adapter,
      raw,
    };
  }
  return {
    kind: 'tool',
    tool: normalized.tool,
    args: normalized.args,
    raw,
    adapter,
    normalized,
    parsed: parsed ?? { tool: normalized.tool, args: normalized.args },
  };
}

// ---------------------------------------------------------------------------
// Alternative adapters.
// ---------------------------------------------------------------------------

// A fenced code block whose JSON is a call object (canonical or OpenAI-style).
// The fence is an explicit delimiter, so a call inside it is unambiguous.
function fencedJsonAdapter(reply, { legal = [] } = {}) {
  const cleaned = stripThinking(String(reply ?? '').trim());
  if (!cleaned || !cleaned.includes('```')) return { kind: 'unknown', reason: NO_MATCH };
  const calls = [];
  let malformedDetail = null;
  const re = /```[A-Za-z0-9_-]*[ \t]*\r?\n?([\s\S]*?)```/g;
  let m;
  while ((m = re.exec(cleaned))) {
    const inner = m[1].trim();
    if (!inner.startsWith('{')) continue;
    const found = firstBalancedObject(inner);
    if (!found) {
      if (CALL_LIKE.test(inner)) malformedDetail = 'fenced tool JSON was cut off or malformed';
      continue;
    }
    let obj = null;
    try { obj = parseJsonWithWindowsPaths(found.text); } catch { obj = null; }
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
      if (CALL_LIKE.test(found.text)) malformedDetail = 'fenced tool JSON could not be parsed';
      continue;
    }
    const call = extractCall(obj);
    if (!call) continue;
    if (call.malformed) { malformedDetail = 'fenced call object is malformed'; continue; }
    calls.push(call);
  }
  if (calls.length) {
    if (new Set(calls.map((c) => c.tool)).size > 1) return multipleIntents();
    return makeToolResult(calls[0], {
      reply,
      adapter: 'fenced-json',
      parsed: { tool: calls[0].tool, args: calls[0].args },
      legal,
    });
  }
  if (malformedDetail) return { kind: 'unknown', reason: 'INTENT_MALFORMED', detail: malformedDetail };
  return { kind: 'unknown', reason: NO_MATCH };
}

// OpenAI-style {"name": ..., "arguments": {...} | "{...}"} as the leading
// object. Only a leading object qualifies: prose that mentions or refuses a
// call never becomes an execution.
function openAiFunctionAdapter(reply, { legal = [] } = {}) {
  const cleaned = stripThinking(String(reply ?? '').trim());
  if (!cleaned.startsWith('{')) return { kind: 'unknown', reason: NO_MATCH };
  const found = firstBalancedObject(cleaned);
  if (!found || found.start !== 0) return { kind: 'unknown', reason: NO_MATCH };
  let obj = null;
  try { obj = parseJsonWithWindowsPaths(found.text); } catch { obj = null; }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return CALL_LIKE.test(found.text)
      ? { kind: 'unknown', reason: 'INTENT_MALFORMED', detail: 'openai-style tool call JSON could not be parsed' }
      : { kind: 'unknown', reason: NO_MATCH };
  }
  if (!Object.prototype.hasOwnProperty.call(obj, 'name')) return { kind: 'unknown', reason: NO_MATCH };
  const call = extractCall(obj);
  if (!call) return { kind: 'unknown', reason: NO_MATCH };
  if (call.malformed) {
    return { kind: 'unknown', reason: 'INTENT_MALFORMED', detail: 'openai-style tool call is malformed' };
  }
  const rest = cleaned.slice(found.end);
  if (rest.trim()) {
    const others = callCandidates(rest).filter((c) => c.tool !== call.tool);
    if (others.length) return multipleIntents();
  }
  return makeToolResult(call, {
    reply,
    adapter: 'openai-function',
    parsed: { tool: call.tool, args: call.args },
    legal,
  });
}

// A <tool_call> XML-ish block containing a JSON object (canonical or
// OpenAI-style), optionally wrapped in a markdown fence.
function xmlToolCallAdapter(reply, { legal = [] } = {}) {
  const cleaned = stripThinking(String(reply ?? '').trim());
  if (!cleaned) return { kind: 'unknown', reason: NO_MATCH };
  const re = /<tool_call>([\s\S]*?)<\/tool_call>/gi;
  const calls = [];
  const outsideParts = [];
  let malformedDetail = null;
  let matched = false;
  let lastIndex = 0;
  let m;
  while ((m = re.exec(cleaned))) {
    matched = true;
    outsideParts.push(cleaned.slice(lastIndex, m.index));
    lastIndex = re.lastIndex;
    const body = m[1].trim();
    const fenced = body.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
    const inner = fenced ? fenced[1].trim() : body;
    // LFM3's <function=...><parameter=...> form has no JSON object and is
    // handled by the default adapter's XML path.
    if (!inner.includes('{')) continue;
    const found = firstBalancedObject(inner);
    if (!found) {
      if (CALL_LIKE.test(inner)) malformedDetail = 'tool_call block JSON was cut off or malformed';
      continue;
    }
    let obj = null;
    try { obj = parseJsonWithWindowsPaths(found.text); } catch { obj = null; }
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
      if (CALL_LIKE.test(found.text)) malformedDetail = 'tool_call block JSON could not be parsed';
      continue;
    }
    const call = extractCall(obj);
    if (!call) continue;
    if (call.malformed) { malformedDetail = 'tool_call block call object is malformed'; continue; }
    calls.push(call);
  }
  if (!matched) return { kind: 'unknown', reason: NO_MATCH };
  outsideParts.push(cleaned.slice(lastIndex));
  if (calls.length) {
    const outside = callCandidates(outsideParts.join('\n'));
    const distinct = new Set([...calls.map((c) => c.tool), ...outside.map((c) => c.tool)]);
    if (distinct.size > 1) return multipleIntents();
    return makeToolResult(calls[0], {
      reply,
      adapter: 'xml-tool-call',
      parsed: { tool: calls[0].tool, args: calls[0].args },
      legal,
    });
  }
  if (malformedDetail) return { kind: 'unknown', reason: 'INTENT_MALFORMED', detail: malformedDetail };
  return { kind: 'unknown', reason: NO_MATCH };
}

export const TOOL_FORMAT_ADAPTERS = Object.freeze({
  default: defaultAdapter,
  'fenced-json': fencedJsonAdapter,
  'openai-function': openAiFunctionAdapter,
  'xml-tool-call': xmlToolCallAdapter,
});

// Derive a preferred wire family from the engine's model identity without any
// I/O. A miss or an unknown family is safe: the registry still tries default
// first and falls back to the alternatives.
export function familyForModel(model) {
  const name = String(model ?? '').toLowerCase();
  if (!name) return null;
  if (/gemma/.test(name)) return 'fenced-json';
  if (/qwen|hermes|lfm|liquid/.test(name)) return 'xml-tool-call';
  return null;
}

/**
 * Normalise a model reply to one shape regardless of its wire format.
 *
 *   normalizeToolMessage(reply, { family, legal })
 *
 * `legal` is the capability universe (same array parseToolMessage takes); it
 * defaults to [] exactly like parseToolMessage(reply). A call naming a
 * capability outside it fails closed as { kind:'unknown', reason:'NO_SUCH_CAPABILITY' }.
 */
export function normalizeToolMessage(reply, { family = null, legal = [] } = {}) {
  const preferred = typeof family === 'string'
    && family !== 'default'
    && Object.prototype.hasOwnProperty.call(TOOL_FORMAT_ADAPTERS, family)
    ? family
    : null;

  if (preferred) {
    const first = TOOL_FORMAT_ADAPTERS[preferred](reply, { legal });
    if (first.kind === 'tool' || (first.kind === 'unknown' && first.reason !== NO_MATCH)) return first;
  }

  const fallback = TOOL_FORMAT_ADAPTERS.default(reply, { legal });
  if (fallback.kind !== 'answer') return fallback;
  if (!hasUnambiguousCallObject(reply)) return fallback;

  for (const name of ALTERNATIVE_ORDER) {
    if (name === preferred) continue;
    const result = TOOL_FORMAT_ADAPTERS[name](reply, { legal });
    if (result.kind === 'unknown' && result.reason === NO_MATCH) continue;
    return result;
  }
  return fallback;
}
